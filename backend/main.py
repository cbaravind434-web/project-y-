from fastapi import FastAPI

app = FastAPI()


@app.get("/health")
def health_check():
    return {"status": "ok"}



@app.get("/appointments")
def get_appointments():
    return [
        {"id": 1, "doctor": "Dr. Maya", "clinic": "Demo Clinic", "date": "2026-12-10"},
        {"id": 2, "doctor": "Dr. Arun", "clinic": "Demo Hospital", "date": "2026-12-12"},
    ]