-- Store private, per-account profile photos.
-- Photos are served only through authenticated API endpoints.
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image BYTEA;
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image_mime VARCHAR(30);
