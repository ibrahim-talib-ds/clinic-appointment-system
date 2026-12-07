# Architecture

React + TypeScript is the presentation layer. FastAPI validates requests and exposes REST endpoints. SQLAlchemy provides persistence. PostgreSQL owns relational integrity and scheduling conflict enforcement.

## Database decisions
- Identity primary keys provide stable identifiers.
- Doctor-to-department is many-to-many through a junction table.
- Weekly doctor availability is separate from appointment instances.
- Appointment status is constrained to a controlled set.
- PostgreSQL btree_gist and a GiST exclusion constraint prevent overlapping active bookings, including concurrent inserts.
- Half-open time ranges [start,end) allow adjacent bookings.
- A trigger records appointment creation and status changes.
- Indexes support patient, doctor, status, and time-based lookups.

## Security milestones
Implement password hashing, JWT authentication, and role-based authorization before exposing the API beyond localhost. Restrict CORS, keep secrets out of Git, and use synthetic records only.

This educational portfolio project is not a certified clinical system and does not implement medical records, prescriptions, billing, or regulatory compliance.
