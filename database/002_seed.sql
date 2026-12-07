INSERT INTO departments(name,description) VALUES
('Cardiology','Heart and cardiovascular care'),('Family Medicine','Primary and preventive care'),
('Dermatology','Skin, hair, and nail care'),('Pediatrics','Care for children and adolescents');

INSERT INTO patients(first_name,last_name,date_of_birth,phone,email) VALUES
('Amina','Rahmonova','1998-04-12','+992900000101','amina.demo@example.test'),
('Farid','Karimov','1987-09-23','+992900000102','farid.demo@example.test'),
('Madina','Saidova','2002-01-08','+992900000103','madina.demo@example.test'),
('Rustam','Nazarov','1975-11-30','+992900000104','rustam.demo@example.test');

INSERT INTO doctors(first_name,last_name,email,phone,license_number) VALUES
('Laylo','Sharipova','laylo.doctor@example.test','+992900000201','DEMO-LIC-001'),
('Jamshed','Ismoilov','jamshed.doctor@example.test','+992900000202','DEMO-LIC-002'),
('Nilufar','Davlatova','nilufar.doctor@example.test','+992900000203','DEMO-LIC-003');

INSERT INTO doctor_departments(doctor_id,department_id,is_primary) VALUES
(1,1,TRUE),(1,2,FALSE),(2,2,TRUE),(3,3,TRUE),(3,4,FALSE);

-- PostgreSQL DOW: Sunday=0 through Saturday=6.
INSERT INTO doctor_availability(doctor_id,day_of_week,start_time,end_time,slot_minutes) VALUES
(1,1,'09:00','13:00',30),(1,3,'09:00','13:00',30),(1,5,'09:00','13:00',30),
(2,1,'10:00','16:00',30),(2,2,'10:00','16:00',30),(2,4,'10:00','16:00',30),
(3,2,'09:00','15:00',20),(3,4,'09:00','15:00',20);
