# Core data dictionary

| Relation | Purpose | Primary key |
|---|---|---|
| departments | Clinic specialties/departments | department_id |
| patients | Patient demographic/contact data | patient_id |
| doctors | Medical practitioner profile | doctor_id |
| doctor_departments | Many-to-many doctor/department association | doctor_id + department_id |
| doctor_availability | Recurring weekly working hours | availability_id |
| users | Application identities and roles | user_id |
| appointments | Patient-doctor time bookings | appointment_id |
| appointment_history | Audit trail of status transitions | history_id |

Foreign keys preserve referential integrity. Appointment exclusion constraint uses a GiST index over doctor_id and a half-open timestamp range.
