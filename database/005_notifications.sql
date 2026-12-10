-- In-app notifications for patients and clinic staff.
-- Safe to apply more than once.
CREATE TABLE IF NOT EXISTS notifications (
 notification_id BIGSERIAL PRIMARY KEY,
 user_id BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 appointment_id BIGINT REFERENCES appointments(appointment_id) ON DELETE SET NULL,
 title VARCHAR(160) NOT NULL,
 message TEXT NOT NULL,
 notification_type VARCHAR(40) NOT NULL DEFAULT 'appointment',
 is_read BOOLEAN NOT NULL DEFAULT FALSE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 read_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
 ON notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_unread
 ON notifications(user_id, created_at DESC) WHERE NOT is_read;
