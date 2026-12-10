CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE departments (
 department_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 name VARCHAR(100) NOT NULL UNIQUE,
 description TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CONSTRAINT departments_name_not_blank CHECK(length(trim(name)) > 0)
);

CREATE TABLE patients (
 patient_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 first_name VARCHAR(80) NOT NULL CHECK(length(trim(first_name)) > 0),
 last_name VARCHAR(80) NOT NULL CHECK(length(trim(last_name)) > 0),
 date_of_birth DATE CHECK(date_of_birth IS NULL OR date_of_birth <= CURRENT_DATE),
 phone VARCHAR(30) NOT NULL CHECK(length(trim(phone)) > 0),
 email VARCHAR(255) UNIQUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE doctors (
 doctor_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 first_name VARCHAR(80) NOT NULL,
 last_name VARCHAR(80) NOT NULL,
 email VARCHAR(255) NOT NULL UNIQUE,
 phone VARCHAR(30),
 license_number VARCHAR(80) NOT NULL UNIQUE,
 is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE doctor_departments (
 doctor_id BIGINT NOT NULL REFERENCES doctors ON DELETE CASCADE,
 department_id BIGINT NOT NULL REFERENCES departments ON DELETE RESTRICT,
 is_primary BOOLEAN NOT NULL DEFAULT FALSE,
 PRIMARY KEY(doctor_id,department_id)
);
CREATE UNIQUE INDEX uq_doctor_one_primary_department ON doctor_departments(doctor_id) WHERE is_primary;

CREATE TABLE doctor_availability (
 availability_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 doctor_id BIGINT NOT NULL REFERENCES doctors ON DELETE CASCADE,
 day_of_week SMALLINT NOT NULL CHECK(day_of_week BETWEEN 0 AND 6),
 start_time TIME NOT NULL,
 end_time TIME NOT NULL,
 slot_minutes SMALLINT NOT NULL DEFAULT 30 CHECK(slot_minutes BETWEEN 5 AND 240),
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 CHECK(start_time < end_time),
 UNIQUE(doctor_id,day_of_week,start_time)
);

CREATE TABLE users (
 user_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 email VARCHAR(255) NOT NULL UNIQUE,
 password_hash TEXT NOT NULL,
 full_name VARCHAR(160),
 phone VARCHAR(30),
 profile_image BYTEA,
 profile_image_mime VARCHAR(30),
 role VARCHAR(20) NOT NULL CHECK(role IN ('admin','receptionist','doctor','patient')),
 patient_id BIGINT UNIQUE REFERENCES patients ON DELETE SET NULL,
 doctor_id BIGINT UNIQUE REFERENCES doctors ON DELETE SET NULL,
 is_active BOOLEAN NOT NULL DEFAULT TRUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK((role <> 'patient' OR patient_id IS NOT NULL) AND (role <> 'doctor' OR doctor_id IS NOT NULL))
);

CREATE TABLE appointments (
 appointment_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 patient_id BIGINT NOT NULL REFERENCES patients ON DELETE RESTRICT,
 doctor_id BIGINT NOT NULL REFERENCES doctors ON DELETE RESTRICT,
 start_at TIMESTAMPTZ NOT NULL,
 end_at TIMESTAMPTZ NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'scheduled'
   CHECK(status IN ('scheduled','confirmed','cancelled','completed','no_show')),
 reason VARCHAR(500),
 notes TEXT,
 created_by BIGINT REFERENCES users ON DELETE SET NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(start_at < end_at),
 CHECK(end_at - start_at BETWEEN interval '5 minutes' AND interval '4 hours'),
 CONSTRAINT appointments_doctor_no_overlap EXCLUDE USING gist
   (doctor_id WITH =, tstzrange(start_at,end_at,'[)') WITH &&)
   WHERE (status IN ('scheduled','confirmed'))
);

CREATE TABLE appointment_history (
 history_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 appointment_id BIGINT NOT NULL REFERENCES appointments ON DELETE CASCADE,
 old_status VARCHAR(20),
 new_status VARCHAR(20) NOT NULL,
 changed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 changed_by BIGINT REFERENCES users ON DELETE SET NULL,
 change_note TEXT
);

CREATE TABLE notifications (
 notification_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 appointment_id BIGINT REFERENCES appointments(appointment_id) ON DELETE SET NULL,
 title VARCHAR(160) NOT NULL,
 message TEXT NOT NULL,
 notification_type VARCHAR(40) NOT NULL DEFAULT 'appointment',
 is_read BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 read_at TIMESTAMPTZ
);

CREATE INDEX idx_notifications_user_created ON notifications(user_id,created_at DESC);
CREATE INDEX idx_notifications_unread ON notifications(user_id,created_at DESC) WHERE NOT is_read;

CREATE INDEX idx_appointments_patient_start ON appointments(patient_id,start_at DESC);
CREATE INDEX idx_appointments_doctor_start ON appointments(doctor_id,start_at);
CREATE INDEX idx_appointments_status_start ON appointments(status,start_at);
CREATE INDEX idx_doctor_availability_lookup ON doctor_availability(doctor_id,day_of_week) WHERE is_active;

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END; $$;
CREATE TRIGGER trg_patients_updated_at BEFORE UPDATE ON patients FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_appointments_updated_at BEFORE UPDATE ON appointments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Preserve the authenticated actor in appointment status history.
-- Safe to apply more than once.
CREATE OR REPLACE FUNCTION record_appointment_status_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
 actor_id BIGINT;
BEGIN
 actor_id := NULLIF(current_setting('app.current_user_id', true), '')::BIGINT;
 IF TG_OP = 'INSERT' THEN
  INSERT INTO appointment_history(appointment_id,old_status,new_status,changed_by,change_note)
  VALUES(NEW.appointment_id,NULL,NEW.status,actor_id,'Appointment created');
 ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
  INSERT INTO appointment_history(appointment_id,old_status,new_status,changed_by,change_note)
  VALUES(NEW.appointment_id,OLD.status,NEW.status,actor_id,'Status updated');
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER trg_appointment_status_history AFTER INSERT OR UPDATE OF status ON appointments
FOR EACH ROW EXECUTE FUNCTION record_appointment_status_change();

CREATE VIEW v_appointment_details AS
SELECT a.appointment_id,a.start_at,a.end_at,a.status,a.reason,
 p.patient_id,p.first_name AS patient_first_name,p.last_name AS patient_last_name,
 d.doctor_id,d.first_name AS doctor_first_name,d.last_name AS doctor_last_name,
 dep.name AS primary_department
FROM appointments a JOIN patients p USING(patient_id) JOIN doctors d USING(doctor_id)
LEFT JOIN doctor_departments dd ON dd.doctor_id=d.doctor_id AND dd.is_primary
LEFT JOIN departments dep USING(department_id);

CREATE VIEW v_doctor_daily_schedule AS
SELECT doctor_id,(start_at AT TIME ZONE 'UTC')::date AS appointment_date,
 count(*) FILTER(WHERE status IN ('scheduled','confirmed')) AS active_appointments,
 count(*) FILTER(WHERE status='completed') AS completed_appointments
FROM appointments GROUP BY doctor_id,(start_at AT TIME ZONE 'UTC')::date;
