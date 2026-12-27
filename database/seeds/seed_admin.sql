-- seed_admin.sql - Utilisateur administrateur initial
-- Mot de passe : Admin@GED2024 (a changer imperativement en production)
-- Hash bcrypt (rounds=12) genere hors-ligne

BEGIN;

INSERT INTO users (
  id,
  email,
  password_hash,
  role,
  status,
  first_name,
  last_name,
  mfa_enabled
)
VALUES (
  uuid_generate_v4(),
  'admin@ged.gov.ma',
  '$2a$12$Nkfz7v94ubVRuTQpr/MyJOLi0Mee3vFFD99xvnUo9YXUQmyqIQbrG',
  'ADMIN',
  'ACTIVE',
  'Administrateur',
  'Systeme',
  FALSE
)
ON CONFLICT (email) DO NOTHING;

INSERT INTO notification_preferences (user_id, email_enabled, in_app_enabled)
SELECT id, TRUE, TRUE FROM users WHERE email = 'admin@ged.gov.ma'
ON CONFLICT (user_id) DO NOTHING;

COMMIT;
