# Demonstration and oral defense

## Live demonstration
1. Explain the ER model and relationship cardinalities.
2. Identify primary keys, foreign keys, and constraints.
3. Explain 1NF, 2NF, 3NF and the doctor_departments junction table.
4. Create a patient using the API.
5. Create an appointment and inspect the generated history record.
6. Attempt an overlapping booking for the same doctor and show PostgreSQL rejecting it.
7. Explain why adjacent bookings are allowed.
8. Run reporting queries and inspect EXPLAIN ANALYZE.

## Questions to prepare
- Why PostgreSQL? Strong relational integrity, transactions, range types, GiST indexes, and exclusion constraints.
- Why normalize? Reduce redundancy and prevent insertion, update, and deletion anomalies.
- Why a junction table? Doctors can belong to multiple departments and departments can contain multiple doctors.
- Why an exclusion constraint? The database enforces no-overlap even with concurrent requests.
- Why half-open ranges? One booking can end when the next begins.
- Why a trigger? Status changes are captured regardless of application code path.
- Why transactions? Related database operations commit atomically or roll back.
- Why indexes? They accelerate lookups but consume storage and add write overhead.
