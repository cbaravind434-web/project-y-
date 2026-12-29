from contextlib import asynccontextmanager, contextmanager
from datetime import date, datetime, time, timedelta, timezone
import json
import os
from pathlib import Path
import sqlite3
from typing import Annotated, Literal
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from pydantic import BaseModel, Field, StringConstraints

from .postgres import PostgresConnection, open_pool

DATABASE_PATH = Path(__file__).with_name("appointments.sqlite3")
APPOINTMENT_DURATION_MINUTES = 30
APPOINTMENT_DURATION = timedelta(minutes=APPOINTMENT_DURATION_MINUTES)
APPOINTMENT_TIMES = ("09:00", "10:30", "11:45", "13:30", "15:00", "16:15")
# Appointment dates and times are wall-clock values in the clinic's timezone.
CLINIC_TIMEZONE = ZoneInfo(os.getenv("WELLNEST_CLINIC_TIMEZONE", "Asia/Kolkata"))
postgres_pool = None


def clinic_now():
    """Current clinic wall-clock time, independent of the server's own timezone."""
    return datetime.now(CLINIC_TIMEZONE).replace(tzinfo=None, second=0, microsecond=0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    global postgres_pool
    dsn = os.getenv("WELLNEST_DATABASE_URL")
    if not dsn:
        initialize_database()
        yield
        return

    with open_pool(dsn) as pool:
        with pool.connection() as connection:
            for table in ("portal_doctor_profiles", "appointments", "appointment_owners",
                          "appointment_doctors", "appointment_consultations"):
                connection.execute(f"SELECT 1 FROM public.{table} LIMIT 0")
            connection.execute("SELECT patient_name FROM public.appointment_owners LIMIT 0")
        postgres_pool = pool
        try:
            yield
        finally:
            postgres_pool = None


app = FastAPI(lifespan=lifespan)


class AppointmentRequest(BaseModel):
    doctor: str = Field(min_length=1, max_length=120)
    doctor_id: int | None = Field(default=None, gt=0)
    date: date
    time: time
    visit_type: Literal["In person", "Video call"]


class Consultation(BaseModel):
    diagnosis: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    symptoms: str = Field(default="", max_length=4000)
    treatment: str = Field(default="", max_length=4000)
    prescriptions: str = Field(default="", max_length=4000)
    follow_up: str = Field(default="", max_length=4000)
    # Overall health after the checkup. Only the assigned doctor sets it, once the visit has started.
    health_status: Literal["good", "needs_attention", "critical"] | None = None
    # Per-organ findings from the same checkup. Organs left out were not checked.
    organs: dict[Literal["brain", "heart", "lungs", "liver", "stomach", "intestines", "kidneys"], Literal["good", "concern"]] = Field(default_factory=dict)


class PortalAccount(BaseModel):
    owner: str
    role: str
    doctor: str | None = None
    demo: bool = False
    email: str = ""
    doctor_id: int | None = None
    name: str = ""


RequiredText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]


class DoctorProfileRequest(BaseModel):
    full_name: RequiredText
    specialty: RequiredText
    qualifications: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    registration_number: RequiredText
    registration_authority: RequiredText
    experience_years: int = Field(ge=0, le=80)
    clinic: RequiredText
    location: RequiredText
    consultation_fee: int = Field(ge=0, le=100000)
    bio: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    version: int = Field(default=0, ge=0)


class DoctorReviewRequest(BaseModel):
    status: Literal["approved", "rejected"]
    note: Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)] = ""
    version: int = Field(gt=0)


def account_from_user(user):
    """Only trusted admin metadata and database approvals grant privileged access."""
    owner = f"user:{user['id']}"
    metadata = user.get("app_metadata") or {}
    with database() as connection:
        profile = connection.execute("SELECT * FROM portal_doctor_profiles WHERE owner = ?", (owner,)).fetchone()
    if metadata.get("role") == "admin":
        role = "admin"
    elif profile:
        role = "doctor" if profile["status"] == "approved" else "doctor_applicant"
    elif metadata.get("role") == "doctor" or (user.get("user_metadata") or {}).get("account_type") == "doctor":
        role = "doctor_applicant"
    else:
        role = "patient"
    signup_name = (user.get("user_metadata") or {}).get("full_name")
    return PortalAccount(
        owner=owner, role=role, email=user.get("email") or "",
        name=signup_name.strip()[:120] if isinstance(signup_name, str) else "",
        doctor=json.loads(profile["details"])["full_name"] if role == "doctor" else None,
        doctor_id=profile["id"] if role == "doctor" else None,
    )


def portal_account(
    authorization: Annotated[str | None, Header()] = None,
    x_demo_session: Annotated[str | None, Header()] = None,
    x_demo_doctor: Annotated[str | None, Header()] = None,
) -> PortalAccount | None:
    if authorization is not None:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token:
            raise HTTPException(401, "Sign in to access your appointments.")
        url = os.getenv("SUPABASE_URL")
        key = os.getenv("SUPABASE_PUBLISHABLE_KEY")
        if not url or not key:
            raise HTTPException(503, "Appointment sign-in is not configured on the API.")
        request = Request(
            f"{url.rstrip('/')}/auth/v1/user",
            headers={"apikey": key, "Authorization": f"Bearer {token}"},
        )
        try:
            with urlopen(request, timeout=5) as response:
                user = json.load(response)
        except HTTPError as error:
            if error.code in (401, 403):
                raise HTTPException(401, "Sign in again to access your appointments.") from error
            raise HTTPException(503, "Could not verify your account.") from error
        except (URLError, TimeoutError, ValueError) as error:
            raise HTTPException(503, "Could not verify your account.") from error
        return account_from_user(user)
    if x_demo_session:
        try:
            session = UUID(x_demo_session)
            if session.version != 4:
                raise ValueError
        except ValueError as error:
            raise HTTPException(401, "Invalid demo session.") from error
        return PortalAccount(
            owner=f"demo:{session}",
            role="doctor" if x_demo_doctor else "patient",
            doctor=x_demo_doctor,
            demo=True,
            name="" if x_demo_doctor else "Demo patient",
        )
    return None


def require_portal_account(account: Annotated[PortalAccount | None, Depends(portal_account)]):
    if account is None:
        raise HTTPException(401, "Sign in to access your appointments.")
    return account


def appointment_scope(account):
    if account.role == "patient":
        return "ownership.owner = ?", (account.owner,)
    if account.role == "doctor" and account.doctor:
        if account.demo:
            return "appointments.doctor = ? AND ownership.owner = ?", (account.doctor, account.owner)
        return """EXISTS (
            SELECT 1 FROM appointment_doctors AS assignment
            JOIN portal_doctor_profiles AS profile ON profile.id = assignment.doctor_id
            WHERE assignment.appointment_id = appointments.id
              AND profile.owner = ? AND profile.status = 'approved'
        )""", (account.owner,)
    raise HTTPException(403, "This account cannot access these appointments.")


@contextmanager
def database():
    if postgres_pool is not None:
        with postgres_pool.connection() as connection:
            yield connection
        return
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    try:
        connection.execute("PRAGMA foreign_keys = ON")
        with connection:
            yield connection
    finally:
        connection.close()


def initialize_database():
    with database() as connection:
        connection.execute("""
            CREATE TABLE IF NOT EXISTS appointments (
                id INTEGER PRIMARY KEY,
                doctor TEXT NOT NULL,
                clinic TEXT NOT NULL,
                date TEXT NOT NULL,
                time TEXT NOT NULL,
                visit_type TEXT NOT NULL,
                UNIQUE (doctor, date, time)
            )
        """)
        connection.execute("""
            CREATE TABLE IF NOT EXISTS appointment_owners (
                appointment_id INTEGER PRIMARY KEY REFERENCES appointments(id) ON DELETE CASCADE,
                owner TEXT NOT NULL,
                patient_name TEXT NOT NULL DEFAULT ''
            )
        """)
        owner_columns = {row["name"] for row in connection.execute("PRAGMA table_info(appointment_owners)")}
        if "patient_name" not in owner_columns:
            connection.execute("ALTER TABLE appointment_owners ADD COLUMN patient_name TEXT NOT NULL DEFAULT ''")
        connection.execute("""
            CREATE TABLE IF NOT EXISTS appointment_consultations (
                appointment_id INTEGER PRIMARY KEY REFERENCES appointments(id) ON DELETE CASCADE,
                details TEXT NOT NULL
            )
        """)
        connection.execute("""
            CREATE INDEX IF NOT EXISTS appointments_date_time
            ON appointments (date, time)
        """)
        connection.execute("""
            CREATE INDEX IF NOT EXISTS appointment_owners_owner
            ON appointment_owners (owner)
        """)
        connection.execute("""
            CREATE TABLE IF NOT EXISTS doctor_profiles (
                id INTEGER PRIMARY KEY,
                owner TEXT NOT NULL UNIQUE,
                email TEXT NOT NULL,
                details TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
                version INTEGER NOT NULL DEFAULT 1,
                submitted_at TEXT NOT NULL,
                reviewed_at TEXT,
                reviewed_by TEXT,
                review_note TEXT NOT NULL DEFAULT ''
            )
        """)
        connection.execute("""
            CREATE INDEX IF NOT EXISTS doctor_profiles_status ON doctor_profiles (status, submitted_at)
        """)
        connection.execute("""
            CREATE VIEW IF NOT EXISTS portal_doctor_profiles AS SELECT * FROM doctor_profiles
        """)
        connection.execute("""
            CREATE TABLE IF NOT EXISTS appointment_doctors (
                appointment_id INTEGER PRIMARY KEY REFERENCES appointments(id) ON DELETE CASCADE,
                doctor_id INTEGER NOT NULL REFERENCES doctor_profiles(id)
            )
        """)
        connection.execute("""
            CREATE INDEX IF NOT EXISTS appointment_doctors_doctor ON appointment_doctors (doctor_id)
        """)


def profile_details(row):
    return {
        **json.loads(row["details"]), "id": row["id"], "email": row["email"],
        "status": row["status"], "version": row["version"], "submitted_at": row["submitted_at"],
        "reviewed_at": row["reviewed_at"], "review_note": row["review_note"],
    }


def require_signed_in(account: Annotated[PortalAccount, Depends(require_portal_account)]):
    if account.demo:
        raise HTTPException(403, "Sign in with an account to use doctor registration and review.")
    return account


def require_admin(account: Annotated[PortalAccount, Depends(require_signed_in)]):
    if account.role != "admin":
        raise HTTPException(403, "Only an administrator can review doctor applications.")
    return account


@app.get("/me")
def get_account(response: Response, account: Annotated[PortalAccount, Depends(require_signed_in)]):
    response.headers["Cache-Control"] = "no-store"
    with database() as connection:
        profile = connection.execute("SELECT * FROM portal_doctor_profiles WHERE owner = ?", (account.owner,)).fetchone()
    return {"role": account.role, "doctor_profile": profile_details(profile) if profile else None}


@app.put("/doctor-profile")
def submit_doctor_profile(
    profile: DoctorProfileRequest,
    response: Response,
    account: Annotated[PortalAccount, Depends(require_signed_in)],
):
    response.headers["Cache-Control"] = "no-store"
    if account.role == "admin":
        raise HTTPException(403, "Administrator accounts cannot submit doctor applications.")
    with database() as connection:
        submitted_at = datetime.now(timezone.utc).isoformat()
        if isinstance(connection, PostgresConnection):
            cursor = connection.submit_profile(account, profile, submitted_at)
        else:
            cursor = connection.execute("""
                INSERT INTO doctor_profiles (owner, email, details, status, submitted_at)
                VALUES (?, ?, ?, 'pending', ?)
                ON CONFLICT(owner) DO UPDATE SET
                    email = excluded.email, details = excluded.details, status = 'pending',
                    submitted_at = excluded.submitted_at, version = doctor_profiles.version + 1,
                    reviewed_at = NULL, reviewed_by = NULL, review_note = ''
                WHERE doctor_profiles.status != 'approved' AND doctor_profiles.version = ?
            """, (account.owner, account.email, profile.model_dump_json(exclude={"version"}),
                  submitted_at, profile.version))
        if not cursor.rowcount:
            raise HTTPException(409, "This profile changed or is already approved. Refresh before continuing.")
        row = connection.execute("SELECT * FROM portal_doctor_profiles WHERE owner = ?", (account.owner,)).fetchone()
        # New applications must start at version zero; updates must match the current version.
        if row["version"] == 1 and profile.version != 0:
            raise HTTPException(409, "The application no longer exists. Refresh before continuing.")
        return profile_details(row)


@app.get("/admin/doctor-applications")
def list_doctor_applications(response: Response, account: Annotated[PortalAccount, Depends(require_admin)]):
    response.headers["Cache-Control"] = "no-store"
    with database() as connection:
        return [profile_details(row) for row in connection.execute(
            "SELECT * FROM portal_doctor_profiles ORDER BY (status = 'pending') DESC, submitted_at, id"
        )]


@app.put("/admin/doctor-applications/{profile_id}/review")
def review_doctor_application(
    profile_id: int,
    review: DoctorReviewRequest,
    response: Response,
    account: Annotated[PortalAccount, Depends(require_admin)],
):
    response.headers["Cache-Control"] = "no-store"
    if review.status == "rejected" and not review.note:
        raise HTTPException(422, "Explain what the doctor needs to correct before resubmitting.")
    with database() as connection:
        postgres = isinstance(connection, PostgresConnection)
        owner_column = "user_id" if postgres else "owner"
        reviewer = account.owner.removeprefix("user:") if postgres else account.owner
        cursor = connection.execute(f"""
            UPDATE doctor_profiles SET status = ?, review_note = ?, reviewed_at = ?,
                reviewed_by = ?, version = version + 1
            WHERE id = ? AND status = 'pending' AND version = ? AND {owner_column} != ?
        """, (review.status, review.note, datetime.now(timezone.utc).isoformat(), reviewer,
              profile_id, review.version, reviewer))
        if not cursor.rowcount:
            raise HTTPException(409, "This application changed or cannot be reviewed. Refresh the queue.")
        return profile_details(connection.execute("SELECT * FROM portal_doctor_profiles WHERE id = ?", (profile_id,)).fetchone())


@app.get("/doctors")
def list_doctors(response: Response):
    response.headers["Cache-Control"] = "no-store"
    public_fields = ("full_name", "specialty", "qualifications", "experience_years", "clinic", "location", "consultation_fee", "bio")
    with database() as connection:
        return [
            {"id": row["id"], **{key: value for key, value in json.loads(row["details"]).items() if key in public_fields}}
            for row in connection.execute("SELECT id, details FROM portal_doctor_profiles WHERE status = 'approved' ORDER BY id")
        ]


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/appointments")
def get_appointments():
    with database() as connection:
        rows = connection.execute(
            """
            SELECT * FROM appointments
            WHERE date >= ? AND id NOT IN (SELECT appointment_id FROM appointment_owners)
            ORDER BY date, time, id
            """,
            (clinic_now().date().isoformat(),),
        )
        return [dict(row) for row in rows]


def booking_doctor_key(booking_date, doctor_id, doctor, account):
    if account and account.role != "patient":
        raise HTTPException(403, "Only patient accounts can book appointments.")
    if booking_date < clinic_now().date():
        raise HTTPException(status_code=422, detail="Choose today or a future date.")
    if account and not account.demo and doctor_id is None:
        raise HTTPException(422, "Choose an approved doctor from the directory.")
    if doctor_id is not None:
        if not account or account.demo:
            raise HTTPException(403, "Sign in as a patient to book an approved doctor.")
        return f"doctor:{doctor_id}"
    if not doctor or doctor.startswith("doctor:"):
        raise HTTPException(422, "Choose a doctor from the directory.")
    return doctor


def bookable_doctor_details(connection, doctor_id):
    row = connection.execute(
        "SELECT details FROM portal_doctor_profiles WHERE id = ? AND status = 'approved'",
        (doctor_id,),
    ).fetchone()
    if row is None:
        raise HTTPException(409, "This doctor is not available for booking. Refresh the directory.")
    return json.loads(row["details"])


def booked_starts(connection, doctor_key, booking_date):
    previous_day = booking_date if booking_date == date.min else booking_date - timedelta(days=1)
    next_day = booking_date if booking_date == date.max else booking_date + timedelta(days=1)
    rows = connection.execute("""
        SELECT date, time FROM appointments
        WHERE doctor = ? AND date BETWEEN ? AND ?
        """, (doctor_key, previous_day.isoformat(), next_day.isoformat()))
    # A visit can carry over from the previous day or into the next one.
    return [datetime.fromisoformat(f"{row['date']}T{row['time'][:5]}") for row in rows]


def slot_start(booking_date, start_time):
    return datetime.fromisoformat(f"{booking_date.isoformat()}T{start_time[:5]}")


def slot_is_open(booking_date, start_time, reserved_starts):
    start = slot_start(booking_date, start_time)
    return all(abs(start - reserved) >= APPOINTMENT_DURATION for reserved in reserved_starts)


@app.get("/appointments/availability")
def get_appointment_availability(
    response: Response,
    booking_date: Annotated[date, Query(alias="date")],
    doctor_id: Annotated[int | None, Query(gt=0)] = None,
    doctor: Annotated[str | None, Query(min_length=1, max_length=120)] = None,
    account: Annotated[PortalAccount | None, Depends(portal_account)] = None,
):
    doctor_key = booking_doctor_key(booking_date, doctor_id, doctor, account)
    response.headers["Cache-Control"] = "no-store"
    with database() as connection:
        if doctor_id is not None:
            bookable_doctor_details(connection, doctor_id)
        reserved_starts = booked_starts(connection, doctor_key, booking_date)
    now = clinic_now()
    return {
        "times": [
            start for start in APPOINTMENT_TIMES
            if slot_start(booking_date, start) > now and slot_is_open(booking_date, start, reserved_starts)
        ],
        "duration_minutes": APPOINTMENT_DURATION_MINUTES,
    }


@app.post("/appointments", status_code=201)
def create_appointment(
    appointment: AppointmentRequest,
    account: Annotated[PortalAccount | None, Depends(portal_account)] = None,
):
    doctor_key = booking_doctor_key(appointment.date, appointment.doctor_id, appointment.doctor, account)
    doctor_name = appointment.doctor
    start_time = appointment.time.isoformat(timespec="minutes")
    if slot_start(appointment.date, start_time) <= clinic_now():
        raise HTTPException(422, "This time has already passed. Choose a later time.")
    clinic = (
        "Secure video visit"
        if appointment.visit_type == "Video call"
        else "Willow Creek Medical Center"
    )
    with database() as connection:
        # Serialize the overlap check and insert with other bookings.
        if isinstance(connection, PostgresConnection):
            connection.lock_booking(doctor_key)
        else:
            connection.execute("BEGIN IMMEDIATE")
        if appointment.doctor_id:
            details = bookable_doctor_details(connection, appointment.doctor_id)
            doctor_name = details["full_name"]
            if appointment.visit_type == "In person":
                clinic = f"{details['clinic']}, {details['location']}"
        reserved_starts = booked_starts(connection, doctor_key, appointment.date)
        if not slot_is_open(appointment.date, start_time, reserved_starts):
            raise HTTPException(409, "This doctor is already booked at that time.")
        row = connection.execute(
            """
            INSERT INTO appointments (doctor, clinic, date, time, visit_type)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (doctor, date, time) DO NOTHING
            RETURNING *
            """,
            (doctor_key, clinic, appointment.date.isoformat(), start_time, appointment.visit_type),
        ).fetchone()
        if row is None:
            raise HTTPException(409, "This doctor is already booked at that time.")
        if account:
            connection.execute(
                "INSERT INTO appointment_owners (appointment_id, owner, patient_name) VALUES (?, ?, ?)",
                (row["id"], account.owner, account.name),
            )
        booking = dict(row)
        booking["doctor"] = doctor_name
        if appointment.doctor_id:
            connection.execute(
                "INSERT INTO appointment_doctors (appointment_id, doctor_id) VALUES (?, ?)",
                (row["id"], appointment.doctor_id),
            )
            booking["doctor_id"] = appointment.doctor_id
        return booking


@app.get("/my-appointments")
def get_my_appointments(
    response: Response,
    account: Annotated[PortalAccount, Depends(require_portal_account)],
):
    response.headers["Cache-Control"] = "no-store"
    scope, parameters = appointment_scope(account)
    with database() as connection:
        rows = connection.execute(
            f"""
            SELECT appointments.*, ownership.patient_name, consultations.details,
                profile.details AS doctor_details, assignment.doctor_id
            FROM appointments
            JOIN appointment_owners AS ownership ON ownership.appointment_id = appointments.id
            LEFT JOIN appointment_consultations AS consultations ON consultations.appointment_id = appointments.id
            LEFT JOIN appointment_doctors AS assignment ON assignment.appointment_id = appointments.id
            LEFT JOIN portal_doctor_profiles AS profile ON profile.id = assignment.doctor_id
            WHERE {scope}
            ORDER BY appointments.date, appointments.time, appointments.id
            """,
            parameters,
        )
        appointments = []
        for row in rows:
            appointment = dict(row)
            details = appointment.pop("details")
            doctor_details = appointment.pop("doctor_details")
            if doctor_details:
                appointment["doctor"] = json.loads(doctor_details)["full_name"]
            appointment["consultation"] = json.loads(details) if details else None
            appointments.append(appointment)
        return appointments


@app.put("/appointments/{appointment_id}/consultation")
def save_consultation(
    appointment_id: int,
    consultation: Consultation,
    response: Response,
    account: Annotated[PortalAccount, Depends(require_portal_account)],
):
    response.headers["Cache-Control"] = "no-store"
    if account.role != "doctor":
        raise HTTPException(403, "Only the assigned doctor can save consultation details.")
    scope, parameters = appointment_scope(account)
    with database() as connection:
        cursor = connection.execute(
            f"""
            INSERT INTO appointment_consultations (appointment_id, details)
            SELECT appointments.id, ?
            FROM appointments
            JOIN appointment_owners AS ownership ON ownership.appointment_id = appointments.id
            WHERE appointments.id = ? AND {scope}
            ON CONFLICT(appointment_id) DO UPDATE SET details = excluded.details
            """,
            (consultation.model_dump_json(), appointment_id, *parameters),
        )
        if not cursor.rowcount:
            raise HTTPException(404, "Appointment not found.")
        if consultation.health_status or consultation.organs:
            # Checked after the scoped write so other doctors learn nothing; raising rolls it back.
            visit = connection.execute("SELECT date, time FROM appointments WHERE id = ?", (appointment_id,)).fetchone()
            if slot_start(date.fromisoformat(visit["date"]), visit["time"]) > clinic_now():
                raise HTTPException(422, "Record health findings after the checkup has started.")
    return consultation
