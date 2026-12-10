# Core data dictionary

| Relation | Purpose | Primary key |
|---|---|---|
| departments | Clinic specialties/departments | department_id |
| patients | Patient demographic/contact data | patient_id |
| doctors | Medical practitioner profile | doctor_id |
| doctor_departments | Many-to-many doctor/department association | doctor_id + department_id |
| doctor_availability | Recurring weekly working hours | availability_id |
| users | Application identities, roles, and staff display/contact details | user_id |
| appointments | Patient-doctor time bookings | appointment_id |
| appointment_history | Audit trail of status transitions and actor | history_id |
| notifications | User-specific in-app appointment notifications | notification_id |

Foreign keys preserve referential integrity. Appointment exclusion constraint uses a GiST index over doctor_id and a half-open timestamp range.


## User profile photos

The `users.profile_image` column stores an optional profile image as PostgreSQL binary data (`BYTEA`). `users.profile_image_mime` stores its validated media type (`image/jpeg`, `image/png`, or `image/webp`). The photo is retrieved and removed only through authenticated `/api/v1/auth/me/photo` endpoints.

## Communication tables (migration 008)

| Table | Main fields | Purpose |
|---|---|---|
| conversations | conversation_id, patient_id, doctor_id, appointment_id, created_at, updated_at | One persistent private thread per patient–doctor pair. |
| messages | message_id, conversation_id, sender_user_id, body, created_at, delivered_at, read_at | Stored text messages and delivery/read state. |
| doctor_call_availability | doctor_id, status, updated_at | Doctor's Available, Busy, or Unavailable call state. |
| call_sessions | call_id, conversation_id, initiator_user_id, recipient_user_id, mode, status, timestamps, duration_seconds | Voice/video call history without recording media. |
| call_events | event_id, call_id, actor_user_id, event_type, created_at | Audit trail for ringing, accepted, rejected, missed, ended, and failed call transitions. |

Private conversation access is restricted to the linked patient and doctor user accounts. Admin and receptionist roles do not have conversation or message endpoints.
