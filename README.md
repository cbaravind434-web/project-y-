# Project Y

Project Y is a clinic portal prototype branded as Wellnest in the app. It supports appointment booking and patient, doctor, and administrator dashboards. It uses React and Vite for the frontend, Supabase Auth for account access, and FastAPI with SQLite for local storage or Supabase Postgres for shared storage.

## Features

| Portal | What you can do |
| --- | --- |
| Patient | View a profile and upcoming appointments, log a daily water check-in, and book an in-person or video visit. Search doctors by name or specialty and filter by clinic city, area, or state. The booking flow includes date and time selection and a confirmation with a booking reference. |
| Doctor | Register, submit a professional profile for admin approval, then view assigned appointments with each patient's name and share consultation details with patients. |
| Admin | Review doctor applications, approve doctors, or request corrections with a reason. View pending, approved, and rejected applications. |

Appointment dates and times use the clinic's timezone, which defaults to India Standard Time. Times that have already passed today are not offered and cannot be booked. To use another clinic timezone, set `WELLNEST_CLINIC_TIMEZONE` in the API terminal and `VITE_CLINIC_TIMEZONE` in `frontend/.env.local` to the same IANA name, for example `Europe/London`. Patients whose device uses a different timezone see a note that times are in clinic time.

After booking, patients can download a calendar reminder from the confirmation screen. The event includes the doctor, location, visit length, and booking reference. Open the downloaded file and save the event in a calendar app to receive alerts 24 hours and 1 hour before the visit. Alert delivery depends on the calendar app and its notification settings.

After a checkup, the assigned doctor can record the patient's overall health status (Good, Needs attention, or Needs urgent care) and an organ check in the consultation form. The organ check marks the brain, heart, lungs, liver, stomach, intestines, and kidneys as Healthy or Needs attention, and leaves unchecked organs blank. The API accepts both only once the visit's start time has passed. Patients see their latest results on Home and My health as a flat anatomical body diagram with arteries and veins: healthy organs keep their natural colours, organs that need attention turn yellow, unchecked organs are grey, and a list beside the diagram gives the same results in words. Doctors see a live preview of the diagram while filling in the form and a short summary on their schedule. Animations (flowing blood, a beating heart, breathing lungs, and a glow on organs that need attention) stop when the device asks for reduced motion.

Patients can open **Consultation details** under an appointment in their profile after the assigned doctor selects **Save and share**. For a local demo, make a new booking in the patient demo, then open `/doctor/login` in the same browser and enter the doctor demo. Demo appointments are scoped to that browser.

## Run locally

Use Node.js 22.12 or later and Python 3.11 or later. Run the following from the repository root in PowerShell.

**Terminal 1 — API**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

**Terminal 2 — frontend**

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

The portals have separate entry points:

| Portal | Local sign-in URL |
| --- | --- |
| Patient | <http://localhost:5173/> |
| Doctor | <http://localhost:5173/doctor/login> |
| Admin | <http://localhost:5173/admin/login> |

The patient page has no doctor/admin sign-in links, account-type selector, or demo role switcher. Give staff their entry URL directly. Patient registration creates patient accounts; doctor registration is only offered on the doctor page. Admin registration is not available. Signed-in accounts are checked against the API's effective role before any portal or setup screen is shown. An account opened at the wrong entry point sees an access-restricted screen.

Each sign-in page has its own local demo in the Vite development server. Demo access requires no Supabase configuration; the API is needed to book and load appointments. Demo roles stay fixed to their entry point.

## Optional Supabase setup

For email and password sign-in and patient registration, enable email authentication in your Supabase project. Create `frontend/.env.local` and restart Vite.

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

If email confirmation is enabled, allow both the patient URL and `/doctor/login` URL in Supabase Auth's redirect settings, including the corresponding URLs on your deployed domain. Confirmation returns users to the portal where they registered. Doctor signup records the requested account type, but only approval in the API database grants doctor access. Admin accounts use the trusted Supabase `app_metadata.role` value `admin`. Configure the first admin through your trusted Supabase project administration, never through user-editable metadata.

If your project does not yet have `public.patient_profiles`, run [the patient profile SQL](supabase/patient_profiles.sql) in the Supabase SQL Editor. When a patient with a signup name first signs in, Wellnest creates their profile row if needed. Later visits read the saved name. To verify setup, sign in with a test patient account and check for its row in Table Editor.

Set these in the terminal running FastAPI so it can verify signed-in accounts against the same Supabase project.

```powershell
$env:SUPABASE_URL = "https://your-project.supabase.co"
$env:SUPABASE_PUBLISHABLE_KEY = "your-publishable-key"
```

## Connect FastAPI to Supabase Postgres

Use the same Supabase project for Auth, patient profiles, and FastAPI's database.

1. In **SQL Editor**, run the [patient profile SQL](supabase/patient_profiles.sql) and [doctor profile SQL](supabase/doctor_profiles.sql) if those tables are missing. Then run the [appointment and consultation SQL](supabase/appointments.sql) once. If your project already ran an older copy of the appointment SQL, run the [patient name upgrade](supabase/appointment_patient_names.sql) once. FastAPI stops at startup until that column exists.
2. In **Connect**, copy the Postgres **Session pooler** connection string. Substitute the database password and set `WELLNEST_DATABASE_URL` in the **backend terminal only**, alongside `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Use the backend host's secret settings for deployments. FastAPI uses TLS by default and keeps a small pool of database connections.
3. If you have bookings or applications in SQLite that you want to keep, stop the old API before copying its database. Run the command below before starting FastAPI on Supabase. The destination doctor and appointment tables must be empty. The import preserves IDs, owners, doctor assignments, and consultations in one transaction. Keep the original SQLite file as a backup. Doctor and reviewer IDs must belong to Auth users in the same Supabase project.
4. Start FastAPI from that terminal. Without `WELLNEST_DATABASE_URL`, the backend uses SQLite. With it set, a failed connection or missing table stops startup so requests can't accidentally write to SQLite.
5. With test accounts, submit a doctor application, approve it as an admin, book that doctor as a patient, and share a consultation from the doctor dashboard. Check that the rows appear in Supabase and the patient can see the consultation.

```powershell
# Optional one-time import before switching the API to Supabase
.\.venv\Scripts\python.exe -m backend.migrate_to_supabase --source backend/appointments.sqlite3
```

## Doctor registration and approval

1. Open `/doctor/login`, choose **Create an account**, and register with a name, email, and password. Confirm the email if required, then sign in on the doctor page.
2. Complete the doctor setup page: specialty, qualifications, medical registration number and authority, experience, clinic/location, consultation fee in Indian rupees (₹), and optional biography.
3. Select **Submit for approval**. The doctor sees **Awaiting admin approval** and cannot access appointments or consultation records.
4. Sign in with an admin account at `/admin/login`. Under **Doctor applications**, review the submitted information and select **Approve doctor** or **Request changes**. Requesting changes requires a reason.
5. The doctor selects **Refresh approval status** or signs in again. Approval opens the doctor dashboard and lists the doctor in the patient booking directory. Rejected applicants see the review note and can edit and resubmit their profile.

Doctor registration and review require signed-in accounts. Demo accounts cannot approve real doctors. Approved profiles cannot be edited through the application form. Concurrent or outdated reviews return a conflict so admins must refresh before reviewing changed information.

New signed-in bookings use stable doctor IDs, allowing doctors with identical names to have separate appointments. Existing name-only bookings are preserved but are not automatically assigned to newly registered doctors. Existing accounts with `app_metadata.role=doctor` must also submit a profile and receive approval; the old `doctor_name` metadata does not grant access.

## Appointment API

The Vite development server proxies `/api` to `http://127.0.0.1:8000` and removes the prefix. FastAPI's interactive documentation is available at <http://127.0.0.1:8000/docs>.

| Endpoint | Behavior |
| --- | --- |
| `GET /health` | Returns the API health status. |
| `GET /me` | Returns the authenticated account's effective role and its own doctor application, if present. |
| `PUT /doctor-profile` | Submits or resubmits the signed-in user's professional profile for review. Updates must include the current `version`; new applications use `0`. |
| `GET /admin/doctor-applications` | Lists doctor applications and review information. Admin only. |
| `PUT /admin/doctor-applications/{profile_id}/review` | Approves or rejects a pending application using `status`, `note`, and the current `version`. Admin only; self-review is prohibited. |
| `GET /doctors` | Lists approved public profiles, excluding email addresses, registration numbers, and review information. |
| `GET /appointments` | Lists unowned bookings dated today or later, ordered by date and time. |
| `GET /appointments/availability` | Returns open times in `HH:MM` and the visit duration in minutes for a `date` and a `doctor_id` (signed-in patients) or `doctor` name (demo). Existing appointments of either visit type use the same schedule. |
| `POST /appointments` | Creates a booking from `doctor`, `date` (YYYY-MM-DD), `time` (HH:MM), and `visit_type` (`In person` or `Video call`). Signed-in patients must also supply an approved `doctor_id`; the API derives the doctor's name and clinic from that profile. Returns `201` on success, `409` for an unavailable doctor/slot, or `422` for invalid input or a past date. |
| `GET /my-appointments` | Lists a patient's own appointments or a doctor's assigned appointments with shared consultation details. |
| `PUT /appointments/{appointment_id}/consultation` | Saves and shares consultation details. Only the assigned doctor can write them. |

In local mode, the API initializes `backend/appointments.sqlite3` and its query indexes at startup, preserving existing bookings and adding new columns to older files. Each signed-in booking stores the patient's signup name so the assigned doctor can see who is coming; bookings made before this change show no name. Bookings made through the portal are linked to a patient account or demo browser session. Bookings created before ownership was added or via an anonymous API request have no patient to share consultation details with. Use fictional patient and appointment data with this prototype. Video bookings save the visit type and do not generate a meeting link.

## Frontend checks

Run these from `frontend/`.

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The build writes to `frontend/dist/`. A deployed frontend needs explicit routing for `/api` requests to FastAPI, plus an `index.html` fallback for `/doctor/login` and `/admin/login` so direct visits and refreshes work.

## Backend checks

Run from the repository root after installing the API dependencies:

```powershell
.\.venv\Scripts\python.exe -m unittest backend.test_main -v
```

These tests use temporary databases to verify booking validation, ownership, consultation permissions, transaction rollback, startup initialization, and the complete application/approval/booking flow. HTTP-level tests mock Supabase verification and cover unauthorized reviews, demo isolation, stale revisions, rejected applications, same-name doctors, and metadata bypass attempts. They do not contact a live Supabase project.
