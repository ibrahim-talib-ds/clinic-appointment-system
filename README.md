# Clinic Appointment Scheduling System

A database-first clinic scheduling application using PostgreSQL, FastAPI, and React + TypeScript.

## Goals
- Model patients, doctors, departments, availability, appointments, and audit history.
- Enforce relational integrity in PostgreSQL.
- Prevent overlapping active appointments for a doctor at database level.
- Expose a documented REST API and responsive clinic dashboard.
- Provide reproducible setup, tests, and technical documentation.

## Stack
- PostgreSQL 17 with constraints, indexes, GiST exclusion constraint, and audit trigger.
- Python 3.12+, FastAPI, SQLAlchemy 2, Pydantic, Alembic.
- React, TypeScript, Vite.
- Docker Compose.

## Main workflows
- Register a patient from the Patients section.
- Book an appointment by selecting a patient, doctor, date, and available slot.
- Availability is generated from `doctor_availability` in the `Asia/Dushanbe` time zone.
- PostgreSQL prevents overlapping scheduled/confirmed appointments for the same doctor with a GiST exclusion constraint.
- Confirm or cancel appointments; each creation and status change is written to `appointment_history`.

## API endpoints
- `GET /health` — service health check.
- `GET /api/v1/doctors` — active doctors.
- `GET|POST /api/v1/patients` — list and register patients.
- `GET /api/v1/appointments` — appointment register.
- `GET /api/v1/appointments/available-slots?doctor_id=1&appointment_date=YYYY-MM-DD` — available slots.
- `POST /api/v1/appointments` — create a booking.
- `PATCH /api/v1/appointments/{id}/status` — update appointment status.
- `GET /api/v1/appointments/{id}/history` — audit history.

## Quick start
1. Copy .env.example to .env and set a strong JWT_SECRET_KEY.
2. Start PostgreSQL: docker compose up -d db.
3. Backend: cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8011.
4. Frontend: cd frontend && npm install && npm run dev.
5. Open http://localhost:5173 and API docs at http://localhost:8011/docs.

PostgreSQL uses host port 55432 to avoid conflict with a local service. Docker initializes SQL scripts on the first database-volume creation. To reset the development database, docker compose down -v then docker compose up -d db. This deletes the development database volume.

All demo patient data must be synthetic. Do not commit .env, secrets, or real patient information. This is an educational/portfolio application, not a certified clinical system.
