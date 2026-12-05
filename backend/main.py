from contextlib import contextmanager
from datetime import date, time
from pathlib import Path
import sqlite3
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

app = FastAPI()
DATABASE_PATH = Path(__file__).with_name("appointments.sqlite3")


class AppointmentRequest(BaseModel):
    doctor: str = Field(min_length=1, max_length=120)
    date: date
    time: time
    visit_type: Literal["In person", "Video call"]


@contextmanager
def database():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    try:
        with connection:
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
            yield connection
    finally:
        connection.close()


@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.get("/appointments")
def get_appointments():
    with database() as connection:
        rows = connection.execute(
            "SELECT * FROM appointments WHERE date >= ? ORDER BY date, time, id",
            (date.today().isoformat(),),
        )
        return [dict(row) for row in rows]


@app.post("/appointments", status_code=201)
def create_appointment(appointment: AppointmentRequest):
    if appointment.date < date.today():
        raise HTTPException(status_code=422, detail="Choose today or a future date.")
    clinic = (
        "Secure video visit"
        if appointment.visit_type == "Video call"
        else "Willow Creek Medical Center"
    )
    try:
        with database() as connection:
            cursor = connection.execute(
                """
                INSERT INTO appointments (doctor, clinic, date, time, visit_type)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    appointment.doctor,
                    clinic,
                    appointment.date.isoformat(),
                    appointment.time.isoformat(timespec="minutes"),
                    appointment.visit_type,
                ),
            )
            return dict(connection.execute(
                "SELECT * FROM appointments WHERE id = ?", (cursor.lastrowid,)
            ).fetchone())
    except sqlite3.IntegrityError as error:
        if error.sqlite_errorcode != sqlite3.SQLITE_CONSTRAINT_UNIQUE:
            raise
        raise HTTPException(
            status_code=409, detail="This doctor is already booked at that time."
        ) from error
