# CarePoint Clinic Appointment Management System

CarePoint is a full-stack clinic appointment and operations application built for a university database project and professional portfolio demonstration.

## Technology

- **Frontend:** React 19, TypeScript, Vite
- **Backend:** Python 3.12+, FastAPI, SQLAlchemy 2, Pydantic
- **Database:** PostgreSQL 17
- **Authentication:** JWT bearer tokens and scrypt password hashing
- **Infrastructure:** Docker Compose, Docker, and Nginx production serving

## Main user roles

- **Administrator:** manages users, doctors, departments, schedules, and clinic reporting.
- **Receptionist:** registers patients, books and reschedules appointments, and manages the daily queue.
- **Doctor:** reviews their own schedule and patient appointments, and records visit outcomes.
- **Patient:** creates an account, searches doctors, books visits, and manages their own appointments and profile.

## Main features

- Public clinic website, doctor directory, and online booking.
- Separate patient and clinic operations workspaces.
- Patient registration, search, and profile updates.
- Doctor roster, department assignments, and weekly availability.
- Appointment booking, confirmation, cancellation, rescheduling, and history.
- Database-level protection against overlapping active appointments.
- Clinic timezone handling using Asia/Dushanbe.
- Role-scoped reports and appointment CSV export.
- Administrator account activation/deactivation with last-admin protection.
- In-app appointment notifications with unread counts and automatic refresh.
- Seven-day operational analytics and filtered CSV exports.
- Appointment creator and status-change actor tracking.
- Responsive interface and API documentation.

## Database design

The normalized schema contains departments, patients, doctors, doctor-department assignments, users, doctor availability, appointments, appointment history, and user notifications.

PostgreSQL enforces foreign keys, uniqueness, check constraints, indexes, and a GiST exclusion constraint. Active appointments for the same doctor cannot overlap. Half-open time ranges allow one visit to end exactly when the next begins.

## API overview

All application routes are under `/api/v1`.

| Area | Main endpoints |
|---|---|
| Authentication | `POST /auth/login`, `GET/PATCH /auth/me`, `POST /auth/register`, `POST /auth/change-password` |
| User accounts | `GET/POST /users`, `PATCH /users/{id}` (administrator) |
| Patients | `GET/POST /patients`, `PATCH /patients/{id}` |
| Doctors | `GET /doctors`, `GET /doctors/public`, `POST /doctors`, `PATCH /doctors/{id}` |
| Departments | `GET/POST /departments`, `PATCH/DELETE /departments/{id}` |
| Doctor departments | `PUT /doctors/{id}/departments` |
| Availability | `GET/POST /doctors/{id}/availability` |
| Appointments | `GET/POST /appointments`, `PATCH /appointments/{id}/status`, `PATCH /appointments/{id}/reschedule` |
| Appointment history | `GET /appointments/{id}/history` |
| Reports | `GET /reports/summary`, `GET /reports/appointments.csv` |
| Notifications | `GET /notifications`, `PATCH /notifications/{id}/read`, `PATCH /notifications/read-all` |
| Health | `GET /health` |

## Local setup

1. Copy the example environment file and configure a strong secret:

   ```bash
   cp .env.example .env
   python3 -c "import secrets; print(secrets.token_urlsafe(48))"
   ```

   Put the generated value in `JWT_SECRET_KEY`. Keep the `.env` file private.

2. Start PostgreSQL:

   ```bash
   docker compose up -d db
   ```

3. Install and start the backend:

   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8011
   ```

4. In another terminal, install and start the frontend:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

5. Open the website and API documentation:

   - Website: http://localhost:5173
   - API health: http://localhost:8011/health
   - Swagger UI: http://localhost:8011/docs

## Database migration

The initial database scripts are mounted into PostgreSQL on the first creation of the Docker database volume. For an existing database, apply new migrations explicitly and back up the database first.

Migration `database/004_audit_actor.sql` records the authenticated user responsible for appointment creation and status changes. Migration `database/005_notifications.sql` adds in-app appointment notifications. Migration `database/006_user_profile.sql` adds display-name and phone fields for staff accounts. Migration `database/007_profile_photos.sql` adds private profile-photo storage. Migration `database/008_communications.sql` adds private patient–doctor conversations, messages, doctor call availability, call sessions, and call audit events. Apply each pending migration once after taking a database backup:

```bash
psql "postgresql://DB_USER:DB_PASSWORD@DB_HOST:DB_PORT/DB_NAME" -v ON_ERROR_STOP=1 -f database/004_audit_actor.sql
psql "postgresql://DB_USER:DB_PASSWORD@DB_HOST:DB_PORT/DB_NAME" -v ON_ERROR_STOP=1 -f database/005_notifications.sql
psql "postgresql://DB_USER:DB_PASSWORD@DB_HOST:DB_PORT/DB_NAME" -v ON_ERROR_STOP=1 -f database/006_user_profile.sql
psql "postgresql://DB_USER:DB_PASSWORD@DB_HOST:DB_PORT/DB_NAME" -v ON_ERROR_STOP=1 -f database/007_profile_photos.sql
psql "postgresql://DB_USER:DB_PASSWORD@DB_HOST:DB_PORT/DB_NAME" -v ON_ERROR_STOP=1 -f database/008_communications.sql
```

## Testing

Backend tests:

```bash
cd backend
PYTHONDONTWRITEBYTECODE=1 .venv/bin/pytest -q -p no:cacheprovider
```

Frontend production build:

```bash
cd frontend
npm run build
```

## Data protection and deployment notes

- Use synthetic demo records only.
- Never commit `.env`, JWT secrets, database credentials, or real patient information.
- Production requires `APP_ENV=production`, a JWT secret of at least 64 characters, explicit CORS origins, HTTPS, and a secure deployment configuration.
- API responses include security headers and are marked `no-store`.
- Browser token storage still needs a production-grade session review; localStorage is vulnerable if an attacker can execute JavaScript in the site.
- Add login throttling, password recovery, token revocation, and a verified backup/restore process before real deployment.
- This is an educational/portfolio application, not a certified clinical information system. It must not be used for real patient care without appropriate security, privacy, clinical, and regulatory review.

## Project documentation

- `docs/architecture.md` – system architecture and design decisions.
- `docs/requirements.md` – actors, requirements, and business rules.
- `docs/data-dictionary.md` – database entities and fields.
- `docs/erd.md` – entity-relationship diagram and integrity rules.
- `docs/normalization.md` – normalization explanation.
- `docs/development-roadmap.md` – implementation phases and remaining work.
- `docs/deployment.md` – production-oriented Docker deployment, first-admin bootstrap, migrations, backup, and restore.
- `docs/user-guide.md` – workflows for administrator, receptionist, doctor, and patient accounts.
- `docs/presentation-notes.md` – university demonstration and oral-defense notes.
