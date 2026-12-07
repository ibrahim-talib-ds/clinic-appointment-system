-- Upcoming bookings
SELECT * FROM v_appointment_details
WHERE start_at >= now() AND status IN ('scheduled','confirmed') ORDER BY start_at;

-- Appointment totals per doctor and status
SELECT doctor_id,doctor_first_name,doctor_last_name,status,count(*) AS total
FROM v_appointment_details
GROUP BY doctor_id,doctor_first_name,doctor_last_name,status ORDER BY doctor_last_name,status;

-- Patients with multiple appointments
SELECT p.patient_id,p.first_name,p.last_name,count(a.appointment_id) AS appointment_count
FROM patients p JOIN appointments a USING(patient_id)
GROUP BY p.patient_id HAVING count(a.appointment_id)>1 ORDER BY appointment_count DESC;

-- Audit history and query plan
SELECT * FROM appointment_history WHERE appointment_id=1 ORDER BY changed_at;
EXPLAIN (ANALYZE,BUFFERS)
SELECT * FROM appointments WHERE doctor_id=1 AND start_at>=now() ORDER BY start_at LIMIT 20;
