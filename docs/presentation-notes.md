# Demonstration and Oral Defense Guide

## Recommended live demonstration

1. Introduce the CarePoint public website and explain the four account roles.
2. Explain the ER model and relationship cardinalities.
3. Identify primary keys, foreign keys, unique constraints, check constraints, indexes, and the doctor_departments junction table.
4. Explain 1NF, 2NF, and 3NF using the patient, doctor, department, and appointment entities.
5. Sign in as an administrator and demonstrate department and user-account management.
6. Assign a doctor to one or more departments and configure weekly availability.
7. Sign in as a receptionist and register a patient.
8. Book an appointment and show the appointment history and actor ID.
9. Attempt an overlapping appointment for the same doctor and show PostgreSQL rejecting it.
10. Attempt to book a past appointment and show the API rejecting it.
11. Sign in as a doctor and show that only the doctor's own appointments and limited patient directory information are visible.
12. Sign in as a patient and show the personal appointment portal.
13. Open operational reports and export the appointment CSV.
14. Book or update an appointment and demonstrate the in-app notification center for the patient and doctor.
15. Run the automated test suite and production frontend build.

## Questions to prepare

- **Why PostgreSQL?** It provides relational integrity, transactions, range types, GiST indexes, and exclusion constraints.
- **Why normalize?** Normalization reduces duplicated data and prevents insertion, update, and deletion anomalies.
- **Why a junction table?** A doctor can belong to multiple departments and a department can contain multiple doctors.
- **Why an exclusion constraint?** The database prevents overlapping appointments even when concurrent requests arrive.
- **Why half-open ranges?** One appointment can end at exactly the time the next begins.
- **Why a trigger?** The database records appointment creation and status changes consistently, including changes made outside the normal UI.
- **Why transactions?** Related database operations commit together or roll back together.
- **Why role-based authorization?** Each actor should access only the operations and records required for their work.
- **Why indexes?** They improve common lookups but require storage and add write overhead.
- **Why timezone-aware datetimes?** They prevent ambiguous scheduling and ensure the clinic's local time is interpreted consistently.

## Important project limitation

CarePoint is an educational and portfolio project. It is not a certified clinical information system and should not be used for real patient care without a full security, privacy, clinical, and regulatory review.
