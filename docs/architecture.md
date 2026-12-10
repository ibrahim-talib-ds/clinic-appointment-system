# System Architecture

## Overview

CarePoint uses a layered full-stack architecture:

1. **React + TypeScript** provides the public website and role-specific workspaces.
2. **FastAPI** exposes a versioned REST API, validates requests, and applies role-based access rules.
3. **SQLAlchemy 2** maps application entities to PostgreSQL tables.
4. **PostgreSQL** owns relational integrity, transactions, appointment conflict enforcement, and audit history.

The clinic timezone is Asia/Dushanbe. API datetimes must include timezone information.

## Main application areas

- Public clinic website and doctor directory.
- Patient portal for registration, booking, personal appointments, and profile management.
- Staff workspace for receptionists and clinic administrators.
- Doctor workspace for personal schedules, appointments, and visit outcomes.
- Department and doctor roster management.
- Operational reporting, appointment CSV export, and in-app notifications.

## Database decisions

- Identity primary keys provide stable identifiers.
- Doctor-to-department is many-to-many through a junction table.
- Weekly doctor availability is separate from appointment instances.
- Appointment status is constrained to a controlled set.
- PostgreSQL btree_gist and a GiST exclusion constraint prevent overlapping active bookings, including concurrent inserts.
- Half-open time ranges [start,end) allow adjacent bookings.
- A trigger records appointment creation and status changes, including the authenticated actor when the API sets the transaction-local actor ID.
- Indexes support patient, doctor, status, and time-based lookups.
- Patient, doctor, department, and user records are updated or deactivated instead of being casually hard-deleted.

## Authorization model

- Administrators manage users, doctors, departments, and schedules.
- Receptionists manage patient registration and appointment operations.
- Doctors see their own appointments and only the minimum patient directory fields needed for their assigned visits.
- Patients see and manage only their own account and appointments.
- Server-side authorization is authoritative; hiding a frontend control is not a security boundary.

## Security controls

- Passwords are hashed using scrypt.
- Access tokens are signed with HS256 and have a configured expiry.
- CORS origins are explicitly configured.
- Production startup requires a long JWT secret and rejects wildcard CORS.
- API responses include basic security headers and use no-store caching.
- Sensitive patient directory fields are hidden from doctor directory responses.
- CSV exports are role-scoped and guard against spreadsheet formula injection.

## Known production limitations

The frontend currently keeps bearer tokens in localStorage. This is convenient for the educational application but remains exposed to token theft if JavaScript injection occurs. Before real deployment, adopt a reviewed session strategy, add login throttling, password recovery, token revocation, HTTPS, reverse-proxy rate limits, monitoring, and a tested backup/restore procedure.

This educational portfolio project is not a certified clinical system. It does not provide a certified electronic health record, prescriptions, billing, clinical decision support, or regulatory compliance.

## Patient–doctor communication

- A conversation is unique to a patient–doctor pair and can be opened from an appointment; the conversation persists across later visits with the same doctor.
- Messages are stored in PostgreSQL with sender, timestamp, delivery, and read timestamps. The API authorizes every conversation by the linked patient or doctor account; administrative and receptionist accounts cannot read private chat content.
- FastAPI WebSockets provide authenticated live message, incoming-call, and WebRTC signaling events. The current connection hub is process-local, so the production backend runs one worker. Multi-worker or multi-instance scaling requires a shared pub/sub service such as Redis.
- Voice and video media use browser WebRTC. Calls require a confirmed appointment and are permitted from 15 minutes before through 15 minutes after its scheduled end. The doctor can independently set Available, Busy, or Unavailable.
- STUN is configured as a basic default. A TURN relay is optional in configuration but strongly recommended for real-world network reliability. Configure TURN_URLS, TURN_USERNAME, and TURN_CREDENTIAL; do not commit credentials.
- Call sessions and status events are retained; media is not recorded. The current chat composer supports text messages only.
