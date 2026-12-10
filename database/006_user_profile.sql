-- Store display names and contact numbers for non-clinical staff accounts.
-- Safe to apply more than once.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS full_name VARCHAR(160),
    ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
