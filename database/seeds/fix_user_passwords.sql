-- fix_user_passwords.sql
-- Corrige le password_hash des utilisateurs de demonstration non-admin
-- Hash bcrypt (rounds=12) genere via bcryptjs pour : Pass@GED2024

BEGIN;

UPDATE users
SET password_hash = '$2a$12$6oBEftzDC6pOWcFlXAMHs.JV53jn8ZWX6c0U47SfzWpEkrKopFX6G',
    updated_at = NOW()
WHERE email IN (
  'cadre@ged.gov.ma',
  'inspecteur@ged.gov.ma',
  'rh@ged.gov.ma',
  'comptable@ged.gov.ma',
  'consultant@ged.gov.ma'
);

COMMIT;
