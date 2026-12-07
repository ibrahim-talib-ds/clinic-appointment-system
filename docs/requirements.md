# Requirements

## Objective
Build a clinic scheduling application with a normalized PostgreSQL database and a maintainable API/UI.

## Actors
- Administrator: manages doctors, departments, and configuration.
- Receptionist: registers patients and schedules appointments.
- Doctor: reviews schedule and records appointment outcomes.
- Patient: views personal appointments (patient portal is a later milestone).

## Functional requirements
1. Register and maintain patients.
2. Maintain doctors and department assignments.
3. Define recurring weekly doctor availability.
4. Book an appointment for an existing patient and active doctor.
5. Reject invalid time ranges and overlapping active appointments for a doctor.
6. Support scheduled, confirmed, cancelled, completed, and no-show statuses.
7. Preserve appointment status history.
8. Search and report appointments and patients.
9. Expose operations through a versioned REST API.

## Non-functional requirements
- PostgreSQL enforces referential and domain integrity.
- Concurrent booking conflicts are rejected at database level.
- API validates input and returns clear errors.
- Secrets come from environment variables.
- Demo data is synthetic.
- UI is responsive and keyboard accessible.
- Automated tests cover booking rules.

## Business rules
- Every appointment has one patient and one doctor.
- Appointment duration is 5 minutes to 4 hours.
- Only scheduled and confirmed appointments block time.
- Active appointments for one doctor cannot overlap.
- Adjacent time intervals are permitted using half-open ranges.
- Referenced patients/doctors cannot be hard-deleted.
