# Functional and Non-Functional Requirements

## Objective

Build a secure, maintainable clinic appointment management application with a normalized PostgreSQL database, versioned REST API, and responsive role-based user interface.

## Actors and permissions

- **Administrator:** manages clinic users, doctors, departments, doctor assignments, schedules, and reports.
- **Receptionist:** registers and updates patients, books and reschedules appointments, and manages the clinic appointment queue.
- **Doctor:** views their own schedule and assigned patient appointments, and completes or marks their own confirmed visits as no-show.
- **Patient:** registers, signs in, browses doctors, books appointments, views their own appointment history, reschedules eligible visits, cancels scheduled visits, and updates their own profile.

## Functional requirements

1. Register patients and maintain their contact and demographic details.
2. Maintain doctor profiles and active/inactive status.
3. Create departments and assign doctors to one or more departments.
4. Define recurring weekly doctor availability and appointment slot duration.
5. Generate bookable slots using the Asia/Dushanbe timezone.
6. Allow patients to register and book online, and allow authorized staff to book for patients.
7. Reject past appointments, invalid time ranges, unavailable slots, and overlapping active appointments.
8. Support scheduled, confirmed, cancelled, completed, and no-show statuses.
9. Apply valid appointment status transitions based on the authenticated role.
10. Preserve appointment creation and status-change history with actor information.
11. Allow administrators to create and deactivate user accounts without removing the last active administrator.
12. Provide role-scoped appointment, patient, doctor, and department data.
13. Provide operational summary reports and appointment CSV export.
14. Deliver in-app notifications for appointment booking, rescheduling, and status changes; allow users to mark notifications as read.
15. Expose operations through a versioned REST API.

## Non-functional requirements

- PostgreSQL enforces referential and domain integrity.
- Concurrent booking conflicts are rejected at database level.
- API validates input and returns clear errors.
- Role authorization is enforced on the server.
- Secrets come from environment variables and are not committed.
- Demo data is synthetic.
- API responses use security headers and no-store caching.
- UI is responsive and keyboard accessible.
- Automated tests cover validation, configuration, security headers, and booking rules.
- Database backup and restore procedures are documented and tested before production.

## Business rules

- Every appointment has one patient and one doctor.
- Appointment duration is 5 minutes to 4 hours.
- Only scheduled and confirmed appointments block time.
- Active appointments for one doctor cannot overlap.
- Adjacent time intervals are permitted using half-open ranges.
- Appointments must be in the future and match a configured doctor slot.
- Patients can only create, view, reschedule, or cancel their own eligible appointments.
- Doctors can only view their own schedule and assigned appointment records.
- Referenced patients and doctors are not hard-deleted; doctor accounts are deactivated when the doctor is deactivated.
