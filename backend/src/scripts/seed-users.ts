import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import db from '../config/database';
import { UserRole, UserStatus } from '../shared/enums';

const PASSWORD = 'Pass@GED2024';

interface SeedUser {
  email: string;
  role: UserRole;
  firstName: string;
  lastName: string;
}

const SEED_USERS: SeedUser[] = [
  {
    email: 'cadre@ged.gov.ma',
    role: UserRole.CADRE,
    firstName: 'Cadre',
    lastName: 'Metier',
  },
  {
    email: 'inspecteur@ged.gov.ma',
    role: UserRole.INSPECTEUR,
    firstName: 'Inspecteur',
    lastName: 'Metier',
  },
  {
    email: 'rh@ged.gov.ma',
    role: UserRole.RH,
    firstName: 'Responsable',
    lastName: 'RH',
  },
  {
    email: 'comptable@ged.gov.ma',
    role: UserRole.COMPTABLE,
    firstName: 'Agent',
    lastName: 'Comptable',
  },
  {
    email: 'consultant@ged.gov.ma',
    role: UserRole.CONSULTANT,
    firstName: 'Consultant',
    lastName: 'Lecture',
  },
];

async function main() {
  try {
    const passwordHash = await bcrypt.hash(PASSWORD, 12);

    for (const user of SEED_USERS) {
      const id = uuidv4();
      const email = user.email.toLowerCase();

      const result = await db.query(
        `INSERT INTO users (id, email, password_hash, role, status, first_name, last_name, mfa_enabled, mfa_secret)
         VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE, NULL)
         ON CONFLICT (email) DO UPDATE SET
           role = EXCLUDED.role,
           status = EXCLUDED.status,
           first_name = EXCLUDED.first_name,
           last_name = EXCLUDED.last_name,
           password_hash = EXCLUDED.password_hash,
           mfa_enabled = FALSE,
           mfa_secret = NULL,
           updated_at = NOW()`,
        [id, email, passwordHash, user.role, UserStatus.ACTIVE, user.firstName, user.lastName]
      );

      if ((result.rowCount ?? 0) > 0) {
        console.log(`Seeded: ${email} (${user.role})`);
      } else {
        console.log(`Skipped: ${email} (${user.role})`);
      }
    }
  } catch (err) {
    console.error('Erreur lors du seeding des utilisateurs:', err);
  } finally {
    await db.close();
    process.exit(0);
  }
}

void main();
