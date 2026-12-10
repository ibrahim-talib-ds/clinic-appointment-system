# CarePoint Entity–Relationship Diagram

The diagram shows the main PostgreSQL entities and their relationships. The junction table `doctor_departments` implements the many-to-many relationship between doctors and departments.

```mermaid
erDiagram
    DEPARTMENTS ||--o{ DOCTOR_DEPARTMENTS : includes
    DOCTORS ||--o{ DOCTOR_DEPARTMENTS : assigned_to
    DOCTORS ||--o{ DOCTOR_AVAILABILITY : publishes
    PATIENTS ||--o{ APPOINTMENTS : books
    DOCTORS ||--o{ APPOINTMENTS : attends
    PATIENTS ||--o| USERS : has_account
    DOCTORS ||--o| USERS : has_account
    USERS o|--o{ APPOINTMENTS : creates
    APPOINTMENTS ||--o{ APPOINTMENT_HISTORY : records
    USERS o|--o{ APPOINTMENT_HISTORY : changes
    USERS ||--o{ NOTIFICATIONS : receives
    APPOINTMENTS o|--o{ NOTIFICATIONS : relates_to

    DEPARTMENTS {
        bigint department_id PK
        varchar name UK
        text description
        timestamptz created_at
    }
    DOCTORS {
        bigint doctor_id PK
        varchar first_name
        varchar last_name
        varchar email UK
        varchar license_number UK
        boolean is_active
    }
    DOCTOR_DEPARTMENTS {
        bigint doctor_id PK,FK
        bigint department_id PK,FK
        boolean is_primary
    }
    DOCTOR_AVAILABILITY {
        bigint availability_id PK
        bigint doctor_id FK
        smallint day_of_week
        time start_time
        time end_time
        smallint slot_minutes
        boolean is_active
    }
    PATIENTS {
        bigint patient_id PK
        varchar first_name
        varchar last_name
        date date_of_birth
        varchar phone
        varchar email UK
        timestamptz created_at
    }
    USERS {
        bigint user_id PK
        varchar email UK
        text password_hash
        varchar full_name
        varchar phone
        varchar role
        bigint patient_id FK,UK
        bigint doctor_id FK,UK
        boolean is_active
    }
    APPOINTMENTS {
        bigint appointment_id PK
        bigint patient_id FK
        bigint doctor_id FK
        bigint created_by FK
        timestamptz start_at
        timestamptz end_at
        varchar status
        varchar reason
    }
    APPOINTMENT_HISTORY {
        bigint history_id PK
        bigint appointment_id FK
        bigint changed_by FK
        varchar old_status
        varchar new_status
        timestamptz changed_at
    }
    NOTIFICATIONS {
        bigint notification_id PK
        bigint user_id FK
        bigint appointment_id FK
        varchar title
        text message
        boolean is_read
        timestamptz created_at
    }
```

## Relationship rules

- A doctor can work in several departments, and a department can contain several doctors. The junction table stores each assignment and identifies the primary department.
- A doctor can publish several weekly availability periods.
- A patient can have several appointments, while every appointment belongs to one patient and one doctor.
- Patient and doctor login accounts are optional one-to-one links to their clinical records. Administrator and receptionist accounts do not need those links.
- An appointment can have several history entries and several notifications.
- A user can create appointments and change appointment status. Actor references are nullable so historical records remain when an account is removed.
- Each notification belongs to one user. Its appointment reference can be null if the related appointment is later deleted.

## Integrity and business constraints

- Primary keys identify every record.
- Unique constraints protect account emails, doctor emails, license numbers, patient email addresses, and doctor-department assignments.
- Foreign keys protect relationships between records.
- Check constraints validate roles, appointment status, names, and time intervals.
- A PostgreSQL GiST exclusion constraint prevents overlapping scheduled or confirmed appointments for the same doctor, including concurrent booking requests.
- Appointment intervals use the half-open range `[start_at, end_at)`, so one appointment may begin exactly when the previous appointment ends.
