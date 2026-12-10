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
