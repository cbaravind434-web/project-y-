# Project Y

Project Y is a clinic portal prototype branded as Wellnest in the app. It supports appointment booking and patient, doctor, and administrator dashboards. It uses React and Vite for the frontend, Supabase Auth for account access, and FastAPI with SQLite for appointment storage.

## Features

| Portal | What you can do |
| --- | --- |
| Patient | View a profile and upcoming appointments, log a daily water check-in, and book an in-person or video visit. The booking flow includes specialist search, date and time selection, and a confirmation with a booking reference. |
| Doctor | View appointments by date for the doctor assigned to the account. |
| Admin | View the doctor directory and portal access information. |

## Run locally

Use Node.js 22.12 or later and Python 3.11 or later. Run the following from the repository root in PowerShell.

**Terminal 1 — API**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install fastapi uvicorn
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000
```

**Terminal 2 — frontend**

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open <http://localhost:5173> and select the demo option on the sign-in screen. Use the **Demo role** menu to switch between Patient, Doctor, and Admin. Demo access is available in the Vite development server and requires no Supabase configuration. The API is needed to book and load appointments, including in demo mode.

## Optional Supabase setup

For email and password sign-in and patient registration, enable email authentication in your Supabase project. Create `frontend/.env.local` and restart Vite.

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

If email confirmation is enabled, allow the frontend URL in Supabase Auth's redirect settings. New accounts default to the patient portal. Doctor and admin accounts use Supabase `app_metadata.role` values of `doctor` and `admin`. A doctor account also needs `app_metadata.doctor_name` to match a name in the frontend doctor directory.

## Appointment API

The Vite development server proxies `/api` to `http://127.0.0.1:8000` and removes the prefix. FastAPI's interactive documentation is available at <http://127.0.0.1:8000/docs>.

| Endpoint | Behavior |
| --- | --- |
| `GET /health` | Returns the API health status. |
| `GET /appointments` | Lists appointments dated today or later, ordered by date and time. |
| `POST /appointments` | Creates a booking from `doctor`, `date` (YYYY-MM-DD), `time` (HH:MM), and `visit_type` (`In person` or `Video call`). Returns `201` on success, `409` for an occupied slot with the same doctor, or `422` for invalid input or a past date. |

The API creates `backend/appointments.sqlite3` on first access to an appointment endpoint. Its appointment data is shared across sessions. Supabase controls frontend portal access, and the appointment endpoints currently allow unauthenticated requests. Use fictional patient and appointment data with this prototype. Video bookings save the visit type and do not generate a meeting link.

## Frontend checks

Run these from `frontend/`.

```powershell
npm.cmd run lint
npm.cmd run build
```

The build writes to `frontend/dist/`. A deployed frontend needs explicit routing for `/api` requests to FastAPI.
