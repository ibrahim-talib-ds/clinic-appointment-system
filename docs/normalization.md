# Normalization notes

## 1NF
Every column stores one atomic value. A doctor’s departments are not stored as comma-separated text.

## 2NF
The doctor_departments junction table uses a composite key (doctor_id, department_id); its association attribute is dependent on the full key.

## 3NF
Department names, doctor details, and patient details are stored once in their own relations. Appointments reference IDs instead of duplicating names, avoiding update anomalies and transitive dependencies.

The is_primary flag belongs to doctor_departments because it describes the doctor-department association. A partial unique index permits at most one primary department per doctor.
