import asyncio
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import json
from datetime import date, datetime, time, timedelta
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Barrier
import unittest
from unittest.mock import patch
from urllib.parse import urlencode

from fastapi import HTTPException, Response

from backend import main


class DatabaseTestCase(unittest.TestCase):
    def setUp(self):
        environment = patch.dict(main.os.environ, {"WELLNEST_DATABASE_URL": ""})
        environment.start()
        self.addCleanup(environment.stop)
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        database_path = Path(temporary.name) / "appointments.sqlite3"
        patcher = patch.object(main, "DATABASE_PATH", database_path)
        patcher.start()
        self.addCleanup(patcher.stop)
        # Pin the clinic clock to early today so same-day slots stay in the future.
        clock = patch.object(main, "clinic_now", return_value=datetime.combine(date.today(), time(0, 1)))
        self.clock = clock.start()
        self.addCleanup(clock.stop)
        main.initialize_database()
        self.patient = main.PortalAccount(owner="demo:patient-one", role="patient", demo=True, name="Demo patient")
        self.doctor = main.PortalAccount(
            owner=self.patient.owner, role="doctor", doctor="Dr. Maya Chen", demo=True,
        )

    def book(self, account=None, **changes):
        values = {
            "doctor": "Dr. Maya Chen", "date": date.today(),
            "time": "09:00", "visit_type": "In person", **changes,
        }
        return main.create_appointment(main.AppointmentRequest(**values), account)


class AppointmentTests(DatabaseTestCase):
    def test_startup_preserves_existing_bookings(self):
        booking = self.book()

        async def restart():
            async with main.lifespan(main.app):
                self.assertEqual(main.get_appointments(), [booking])

        asyncio.run(restart())

    def test_startup_upgrades_existing_schema_without_changing_data(self):
        booking = self.book(self.patient)
        with main.database() as connection:
            connection.execute("DROP INDEX appointments_date_time")
            connection.execute("DROP INDEX appointment_owners_owner")
        main.initialize_database()
        visits = main.get_my_appointments(Response(), self.patient)
        self.assertEqual(visits[0]["id"], booking["id"])
        with main.database() as connection:
            indexes = {row["name"] for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'index'"
            )}
        self.assertIn("appointments_date_time", indexes)
        self.assertIn("appointment_owners_owner", indexes)

    def test_owned_bookings_stay_private_and_consultations_can_be_updated(self):
        booking = self.book(self.patient)
        self.assertEqual(main.get_appointments(), [])
        other_patient = self.patient.model_copy(update={"owner": "demo:patient-two"})
        self.assertEqual(main.get_my_appointments(Response(), other_patient), [])
        for diagnosis in ("Initial assessment", "Updated assessment"):
            details = main.Consultation(diagnosis=diagnosis)
            main.save_consultation(booking["id"], details, Response(), self.doctor)
            response = Response()
            visits = main.get_my_appointments(response, self.patient)
            self.assertEqual(visits[0]["consultation"]["diagnosis"], diagnosis)
            self.assertEqual(response.headers["Cache-Control"], "no-store")

    def test_health_status_can_only_be_set_once_the_checkup_has_started(self):
        booking = self.book(self.patient, time="10:30")
        assessed = main.Consultation(diagnosis="Routine checkup", health_status="good")
        with self.assertRaises(HTTPException) as error:
            main.save_consultation(booking["id"], assessed, Response(), self.doctor)
        self.assertEqual(error.exception.status_code, 422)
        self.assertIsNone(main.get_my_appointments(Response(), self.patient)[0]["consultation"])

        main.save_consultation(booking["id"], main.Consultation(diagnosis="Pre-visit notes"), Response(), self.doctor)
        self.clock.return_value = datetime.combine(date.today(), time(10, 30))
        main.save_consultation(booking["id"], assessed, Response(), self.doctor)
        consultation = main.get_my_appointments(Response(), self.patient)[0]["consultation"]
        self.assertEqual((consultation["diagnosis"], consultation["health_status"]), ("Routine checkup", "good"))

        with self.assertRaises(ValueError):
            main.Consultation(diagnosis="Checkup", health_status="excellent")

    def test_organ_checks_follow_the_same_checkup_rule(self):
        booking = self.book(self.patient, time="10:30")
        organs = {"heart": "good", "liver": "concern"}
        with self.assertRaises(HTTPException) as error:
            main.save_consultation(booking["id"], main.Consultation(diagnosis="Checkup", organs=organs), Response(), self.doctor)
        self.assertEqual(error.exception.status_code, 422)

        self.clock.return_value = datetime.combine(date.today(), time(10, 30))
        main.save_consultation(booking["id"], main.Consultation(diagnosis="Checkup", organs=organs), Response(), self.doctor)
        consultation = main.get_my_appointments(Response(), self.patient)[0]["consultation"]
        self.assertEqual(consultation["organs"], organs)

        for bad in ({"spleen": "good"}, {"heart": "bad"}):
            with self.subTest(organs=bad), self.assertRaises(ValueError):
                main.Consultation(diagnosis="Checkup", organs=bad)

    def test_other_doctors_and_patients_cannot_write_consultations(self):
        booking = self.book(self.patient)
        wrong_doctor = self.doctor.model_copy(update={"doctor": "Dr. Aisha Patel"})
        other_session = self.doctor.model_copy(update={"owner": "demo:patient-two"})
        for account, status in ((self.patient, 403), (wrong_doctor, 404), (other_session, 404)):
            for health_status in (None, "good"):
                with self.subTest(account=account, health_status=health_status), self.assertRaises(HTTPException) as error:
                    main.save_consultation(
                        booking["id"], main.Consultation(diagnosis="Assessment", health_status=health_status), Response(), account,
                    )
                self.assertEqual(error.exception.status_code, status)

    def test_conflicts_and_invalid_booking_requests_leave_data_unchanged(self):
        self.book(self.patient)
        cases = [
            (self.patient, {}, 409),
            (self.doctor, {"time": "10:30"}, 403),
            (self.patient, {"date": date.today() - timedelta(days=1)}, 422),
        ]
        for account, changes, status in cases:
            with self.subTest(status=status), self.assertRaises(HTTPException) as error:
                self.book(account, **changes)
            self.assertEqual(error.exception.status_code, status)
        self.assertEqual(len(main.get_my_appointments(Response(), self.patient)), 1)

    def test_past_times_today_are_hidden_and_cannot_be_booked(self):
        self.clock.return_value = datetime.combine(date.today(), time(11, 0))
        times = main.get_appointment_availability(Response(), date.today(), doctor="Dr. Maya Chen", account=self.patient)["times"]
        self.assertEqual(times, [start for start in main.APPOINTMENT_TIMES if start > "11:00"])
        for start in ("09:00", "10:30"):
            with self.subTest(start=start), self.assertRaises(HTTPException) as error:
                self.book(self.patient, time=start)
            self.assertEqual(error.exception.status_code, 422)
        self.assertEqual(self.book(self.patient, time="11:45")["time"], "11:45")
        tomorrow = date.today() + timedelta(days=1)
        self.assertEqual(self.book(self.patient, date=tomorrow)["time"], "09:00")

    def test_doctor_schedule_includes_the_patient_name(self):
        booking = self.book(self.patient)
        visits = main.get_my_appointments(Response(), self.doctor)
        self.assertEqual([(visit["id"], visit["patient_name"]) for visit in visits], [(booking["id"], "Demo patient")])

    def test_startup_adds_patient_names_to_older_databases(self):
        with main.database() as connection:
            connection.execute("DROP TABLE appointment_owners")
            connection.execute("CREATE TABLE appointment_owners (appointment_id INTEGER PRIMARY KEY, owner TEXT NOT NULL)")
            row = connection.execute(
                "INSERT INTO appointments (doctor, clinic, date, time, visit_type) VALUES (?, ?, ?, ?, ?) RETURNING id",
                ("Dr. Maya Chen", "Clinic", date.today().isoformat(), "09:00", "In person"),
            ).fetchone()
            connection.execute("INSERT INTO appointment_owners VALUES (?, ?)", (row["id"], self.patient.owner))
        main.initialize_database()
        self.assertEqual(main.get_my_appointments(Response(), self.patient)[0]["patient_name"], "")

    def test_concurrent_overlapping_bookings_leave_one_reservation(self):
        other_patient = self.patient.model_copy(update={"owner": "demo:patient-two"})
        booking_date = date.today() + timedelta(days=1)
        start = Barrier(2, timeout=5)

        def reserve(account, time, visit_type):
            start.wait()
            try:
                self.book(account, date=booking_date, time=time, visit_type=visit_type)
                return 201
            except HTTPException as error:
                return error.status_code

        with ThreadPoolExecutor(max_workers=2) as workers:
            first = workers.submit(reserve, self.patient, "09:00", "In person")
            second = workers.submit(reserve, other_patient, "09:15", "Video call")
            self.assertCountEqual((first.result(), second.result()), (201, 409))

        with main.database() as connection:
            self.assertEqual(connection.execute("SELECT count(*) FROM appointments").fetchone()[0], 1)
            self.assertEqual(connection.execute("SELECT count(*) FROM appointment_owners").fetchone()[0], 1)

    def test_overlap_check_crosses_midnight_and_allows_back_to_back_visits(self):
        first_day = date.today() + timedelta(days=1)
        next_day = first_day + timedelta(days=1)
        self.book(self.patient, date=first_day, time="23:45")
        with self.assertRaises(HTTPException) as error:
            self.book(self.patient, date=next_day, time="00:00")
        self.assertEqual(error.exception.status_code, 409)
        self.book(self.patient, date=next_day, time="00:15")

    def test_connections_enforce_foreign_keys_and_roll_back_failed_transactions(self):
        with self.assertRaises(sqlite3.IntegrityError), main.database() as connection:
            connection.execute(
                "INSERT INTO appointments (doctor, clinic, date, time, visit_type) "
                "VALUES ('Doctor', 'Clinic', '2099-01-01', '09:00', 'In person')"
            )
            connection.execute(
                "INSERT INTO appointment_owners (appointment_id, owner) VALUES (-1, 'invalid')"
            )
        self.assertEqual(main.get_appointments(), [])


class DoctorApprovalTests(DatabaseTestCase):
    profile = {
        "full_name": "Dr. Taylor Example", "specialty": "Family medicine",
        "qualifications": "MBBS", "registration_number": "TEST-123",
        "registration_authority": "Example council", "experience_years": 5,
        "clinic": "Example clinic", "location": "Example city",
        "consultation_fee": 70, "bio": "Primary care.", "version": 0,
    }
    applicant = {"id": "applicant", "email": "doctor@example.test", "user_metadata": {"account_type": "doctor"}}
    admin = {"id": "admin", "email": "admin@example.test", "app_metadata": {"role": "admin"}}
    patient_user = {"id": "patient", "email": "patient@example.test", "user_metadata": {"full_name": " Sam Example "}}

    def request(self, method, path, user=None, body=None, headers=None):
        """Exercise real ASGI routing/dependencies with only Supabase verification mocked."""
        path, _, query = path.partition("?")
        request_headers = {"content-type": "application/json", **(headers or {})}
        if user is not None:
            request_headers["authorization"] = "Bearer test-token"
        messages = []

        async def run():
            async def receive():
                return {"type": "http.request", "body": json.dumps(body).encode() if body is not None else b"", "more_body": False}

            async def send(message):
                messages.append(message)

            await main.app({
                "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
                "method": method, "path": path, "raw_path": path.encode(), "root_path": "",
                "query_string": query.encode(), "scheme": "http", "server": ("testserver", 80),
                "client": ("127.0.0.1", 1),
                "headers": [(key.encode(), value.encode()) for key, value in request_headers.items()],
            }, receive, send)

        with patch.dict(main.os.environ, {"SUPABASE_URL": "https://auth.example.test", "SUPABASE_PUBLISHABLE_KEY": "test"}), \
                patch.object(main, "urlopen", side_effect=lambda *args, **kwargs: BytesIO(json.dumps(user).encode())):
            asyncio.run(run())
        status = next(message["status"] for message in messages if message["type"] == "http.response.start")
        content = b"".join(message.get("body", b"") for message in messages if message["type"] == "http.response.body")
        return status, json.loads(content)

    def submit(self, user=None, **changes):
        status, data = self.request("PUT", "/doctor-profile", user or self.applicant, {**self.profile, **changes})
        self.assertEqual(status, 200, data)
        return data

    def review(self, profile, **changes):
        return self.request("PUT", f"/admin/doctor-applications/{profile['id']}/review", self.admin, {
            "status": "approved", "version": profile["version"], **changes,
        })

    def test_complete_application_approval_booking_and_consultation_flow(self):
        status, account = self.request("GET", "/me", self.applicant)
        self.assertEqual(status, 200)
        self.assertEqual(account, {"role": "doctor_applicant", "doctor_profile": None})
        pending = self.submit()
        self.assertEqual(pending["status"], "pending")
        self.assertEqual(self.request("GET", "/doctors"), (200, []))
        self.assertEqual(self.request("GET", "/my-appointments", self.applicant)[0], 403)
        status, applications = self.request("GET", "/admin/doctor-applications", self.admin)
        self.assertEqual(status, 200)
        self.assertEqual(applications[0]["id"], pending["id"])
        status, approved = self.review(pending)
        self.assertEqual(status, 200, approved)
        self.assertEqual(self.request("GET", "/me", self.applicant)[1]["role"], "doctor")
        status, directory = self.request("GET", "/doctors")
        self.assertEqual(status, 200)
        self.assertEqual(directory[0]["id"], pending["id"])
        self.assertNotIn("email", directory[0])
        self.assertNotIn("registration_number", directory[0])
        booking_request = {
            "doctor": "untrusted name", "doctor_id": approved["id"], "date": date.today().isoformat(),
            "time": "10:30", "visit_type": "In person",
        }
        status, booking = self.request("POST", "/appointments", self.patient_user, booking_request)
        self.assertEqual(status, 201, booking)
        self.assertEqual(booking["doctor"], self.profile["full_name"])
        self.assertEqual(booking["clinic"], "Example clinic, Example city")
        self.assertEqual(self.request("POST", "/appointments", self.patient_user, booking_request)[0], 409)
        status, schedule = self.request("GET", "/my-appointments", self.applicant)
        self.assertEqual(status, 200)
        self.assertEqual(schedule[0]["doctor_id"], approved["id"])
        self.assertEqual(schedule[0]["doctor"], self.profile["full_name"])
        self.assertEqual(schedule[0]["patient_name"], "Sam Example")
        status, _ = self.request("PUT", f"/appointments/{booking['id']}/consultation", self.applicant, {"diagnosis": "Example assessment"})
        self.assertEqual(status, 200)
        self.assertEqual(self.request("GET", "/my-appointments", self.patient_user)[1][0]["consultation"]["diagnosis"], "Example assessment")
        self.assertEqual(self.request("GET", "/appointments"), (200, []))

    def test_rejection_resubmission_and_stale_review_protection(self):
        pending = self.submit()
        self.assertEqual(self.review(pending, status="rejected")[0], 422)
        status, rejected = self.review(pending, status="rejected", note="Please correct your registration number.")
        self.assertEqual(status, 200)
        self.assertEqual(self.request("GET", "/me", self.applicant)[1]["doctor_profile"]["review_note"], rejected["review_note"])
        resubmitted = self.submit(version=rejected["version"], registration_number="CORRECTED-123")
        self.assertEqual(resubmitted["status"], "pending")
        self.assertEqual(resubmitted["review_note"], "")
        self.assertEqual(self.review(pending)[0], 409)
        self.assertEqual(self.review(resubmitted)[0], 200)
        self.assertEqual(self.review(resubmitted)[0], 409)
        status, _ = self.request("PUT", "/doctor-profile", self.applicant, {**self.profile, "version": resubmitted["version"] + 1, "full_name": "Changed after approval"})
        self.assertEqual(status, 409)

    def test_no_anonymous_demo_or_self_approval(self):
        pending = self.submit()
        review_path = f"/admin/doctor-applications/{pending['id']}/review"
        decision = {"status": "approved", "version": pending["version"]}
        self.assertEqual(self.request("PUT", review_path, body=decision)[0], 401)
        for user in (self.applicant, self.patient_user, {**self.applicant, "user_metadata": {"role": "admin", "status": "approved"}}):
            self.assertEqual(self.request("PUT", review_path, user, decision)[0], 403)
            self.assertEqual(self.request("GET", "/admin/doctor-applications", user)[0], 403)
        demo_headers = {"x-demo-session": "d548b2de-d6ef-4115-a247-510b2d6f23e7", "x-demo-doctor": "Admin", "x-demo-role": "admin"}
        self.assertEqual(self.request("PUT", review_path, body=decision, headers=demo_headers)[0], 403)
        self.assertEqual(self.request("PUT", "/doctor-profile", body=self.profile, headers=demo_headers)[0], 403)
        self.assertEqual(self.request("PUT", "/doctor-profile", self.admin, self.profile)[0], 403)
        promoted_applicant = {**self.applicant, "app_metadata": {"role": "admin"}}
        self.assertEqual(self.request("PUT", review_path, promoted_applicant, decision)[0], 409)

    def test_unapproved_doctors_cannot_book_or_access_patient_data(self):
        pending = self.submit()
        booking = {"doctor": self.profile["full_name"], "doctor_id": pending["id"], "date": date.today().isoformat(), "time": "09:00", "visit_type": "Video call"}
        self.assertEqual(self.request("POST", "/appointments", self.patient_user, booking)[0], 409)
        self.assertEqual(self.request("POST", "/appointments", self.applicant, booking)[0], 403)
        self.assertEqual(self.request("PUT", "/appointments/1/consultation", self.applicant, {"diagnosis": "Example"})[0], 403)
        self.assertEqual(self.request("POST", "/appointments", body=booking)[0], 403)
        self.assertEqual(self.request("POST", "/appointments", self.patient_user, {**booking, "doctor_id": None})[0], 422)
        self.assertEqual(self.request("POST", "/appointments", body={**booking, "doctor_id": None, "doctor": f"doctor:{pending['id']}"})[0], 422)

    def test_same_name_doctors_have_separate_slots_and_records(self):
        first = self.submit()
        second_user = {**self.applicant, "id": "second-doctor"}
        second = self.submit(second_user)
        self.assertEqual(self.review(first)[0], 200)
        self.assertEqual(self.review(second)[0], 200)
        for profile in (first, second):
            self.assertEqual(self.request("POST", "/appointments", self.patient_user, {
                "doctor": self.profile["full_name"], "doctor_id": profile["id"],
                "date": date.today().isoformat(), "time": "09:00", "visit_type": "In person",
            })[0], 201)
        first_schedule = self.request("GET", "/my-appointments", self.applicant)[1]
        second_schedule = self.request("GET", "/my-appointments", second_user)[1]
        self.assertEqual(len(first_schedule), 1)
        self.assertEqual(len(second_schedule), 1)
        self.assertNotEqual(first_schedule[0]["id"], second_schedule[0]["id"])
        self.assertEqual(self.request("PUT", f"/appointments/{first_schedule[0]['id']}/consultation", second_user, {"diagnosis": "Wrong doctor"})[0], 404)

    def test_availability_reflects_bookings_for_the_selected_doctor_and_date(self):
        first = self.submit()
        second = self.submit({"id": "second-doctor"})
        booking_date = date.today() + timedelta(days=1)

        def availability(day=booking_date, **doctor):
            query = urlencode({"date": day, **doctor})
            return self.request("GET", f"/appointments/availability?{query}", self.patient_user)

        self.assertEqual(availability(doctor_id=first["id"])[0], 409)
        self.assertEqual(self.review(first)[0], 200)
        self.assertEqual(self.review(second)[0], 200)
        initial = {"times": list(main.APPOINTMENT_TIMES), "duration_minutes": 30}
        self.assertEqual(availability(doctor_id=first["id"]), (200, initial))
        request = {
            "doctor": self.profile["full_name"], "doctor_id": first["id"],
            "date": booking_date.isoformat(), "time": "09:15", "visit_type": "Video call",
        }
        self.assertEqual(self.request("POST", "/appointments", self.patient_user, request)[0], 201)
        expected = {**initial, "times": initial["times"][1:]}
        self.assertEqual(availability(doctor_id=first["id"]), (200, expected))
        self.assertEqual(availability(doctor_id=second["id"]), (200, initial))
        self.assertEqual(availability(booking_date + timedelta(days=1), doctor_id=first["id"]), (200, initial))
        self.assertEqual(self.request("POST", "/appointments", self.patient_user, {**request, "time": "09:00"})[0], 409)

        demo_query = urlencode({"date": booking_date, "doctor": "Dr. Maya Chen"})
        demo_path = f"/appointments/availability?{demo_query}"
        self.assertEqual(self.request("GET", demo_path), (200, initial))
        self.book(self.patient, date=booking_date)
        self.assertEqual(self.request("GET", demo_path), (200, expected))

    def test_metadata_cannot_bypass_approval_or_claim_legacy_appointments(self):
        forged = {**self.applicant, "app_metadata": {"role": "doctor", "doctor_name": "Dr. Maya Chen"}}
        self.assertEqual(self.request("GET", "/me", forged)[1]["role"], "doctor_applicant")
        self.assertEqual(self.request("GET", "/my-appointments", forged)[0], 403)
        pending = self.submit(full_name="Dr. Maya Chen")
        self.assertEqual(self.review(pending)[0], 200)
        self.book(self.patient)
        self.assertEqual(self.request("GET", "/my-appointments", forged), (200, []))

    def test_profile_validation_and_stale_submissions(self):
        for changes in ({"specialty": "   "}, {"experience_years": -1}, {"consultation_fee": -1}, {"registration_number": ""}):
            self.assertEqual(self.request("PUT", "/doctor-profile", self.applicant, {**self.profile, **changes})[0], 422)
        self.assertEqual(self.request("PUT", "/doctor-profile", self.applicant, {**self.profile, "version": 8})[0], 409)
        self.assertIsNone(self.request("GET", "/me", self.applicant)[1]["doctor_profile"])
        pending = self.submit()
        self.assertEqual(self.request("PUT", "/doctor-profile", self.applicant, self.profile)[0], 409)
        updated = self.submit(version=pending["version"], bio="Updated before review")
        self.assertEqual(updated["version"], pending["version"] + 1)
        self.assertEqual(self.review(pending)[0], 409)


if __name__ == "__main__":
    unittest.main()
