-- fix_admin_password.sql - Corriger le mot de passe admin
-- Usage: docker exec -i ged-postgres psql -U ged_user -d ged_db < database/seeds/fix_admin_password.sql

BEGIN;

UPDATE users
SET password_hash = '$2a$12$Nkfz7v94ubVRuTQpr/MyJOLi0Mee3vFFD99xvnUo9YXUQmyqIQbrG',
    updated_at = NOW()
WHERE email = 'admin@ged.gov.ma';

COMMIT;
