import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

import db from '../../config/database';
import { AppError } from '../../shared/AppError';
import { buildPagination, PaginationMeta } from '../../shared/ApiResponse';
import { NotificationType, UserStatus } from '../../shared/enums';
import { mfaService } from '../auth/mfa.service';
import { notificationService } from '../notifications/notification.service';
import type { User, UserCreate, UserMfaSetup, UserUpdate } from './user.model';
import { mapRowToUser } from './user.model';

export const userService = {
  findAll: async (
    page: number,
    limit: number,
    filters: { role?: string; status?: string; search?: string }
  ): Promise<{ users: User[]; pagination: PaginationMeta }> => {
    const offset = (page - 1) * limit;
    const conditions: string[] = [];
    const params: unknown[] = [];
    let idx = 1;

    if (filters.role) {
      conditions.push(`role = $${idx++}`);
      params.push(filters.role);
    }

    if (filters.status) {
      conditions.push(`status = $${idx++}`);
      params.push(filters.status);
    }

    if (filters.search) {
      conditions.push(`(email ILIKE $${idx} OR first_name ILIKE $${idx} OR last_name ILIKE $${idx})`);
      params.push(`%${filters.search}%`);
      idx += 1;
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countResult = await db.query<{ count: string }>(
      `SELECT COUNT(*) as count FROM users ${where}`,
      params
    );
    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    const result = await db.query(
      `SELECT id, email, role, status, first_name, last_name, mfa_enabled, created_at, updated_at
       FROM users ${where}
       ORDER BY created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    return {
      users: result.rows.map(mapRowToUser),
      pagination: buildPagination(page, limit, total),
    };
  },

  findById: async (id: string): Promise<User> => {
    const result = await db.query(
      'SELECT id, email, role, status, first_name, last_name, mfa_enabled, created_at, updated_at FROM users WHERE id = $1',
      [id]
    );

    if (!result.rows[0]) {
      throw AppError.notFound('Utilisateur');
    }

    return mapRowToUser(result.rows[0]);
  },

  create: async (data: UserCreate): Promise<User> => {
    const existing = await db.query('SELECT id FROM users WHERE email = $1', [data.email.toLowerCase()]);
    if (existing.rows[0]) {
      throw AppError.conflict('Un utilisateur avec cet email existe deja');
    }

    const id = uuidv4();
    const passwordHash = await bcrypt.hash(data.password, 12);

    await db.query(
      `INSERT INTO users (id, email, password_hash, role, status, first_name, last_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        id,
        data.email.toLowerCase(),
        passwordHash,
        data.role,
        UserStatus.ACTIVE,
        data.firstName ?? null,
        data.lastName ?? null,
      ]
    );

    const createdUser = await userService.findById(id);

    await notificationService.create({
      userId: id,
      type: NotificationType.SUCCESS,
      title: 'Compte cree',
      message: 'Votre compte GED a ete cree. Vous pouvez desormais acceder a la plateforme.',
      preferenceKey: 'securityNotif',
    });

    return createdUser;
  },

  update: async (id: string, data: UserUpdate): Promise<User> => {
    const before = await userService.findById(id);
    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (data.role !== undefined) {
      fields.push(`role = $${idx++}`);
      values.push(data.role);
    }

    if (data.status !== undefined) {
      fields.push(`status = $${idx++}`);
      values.push(data.status);
    }

    if (data.firstName !== undefined) {
      fields.push(`first_name = $${idx++}`);
      values.push(data.firstName);
    }

    if (data.lastName !== undefined) {
      fields.push(`last_name = $${idx++}`);
      values.push(data.lastName);
    }

    if (data.mfaEnabled !== undefined) {
      fields.push(`mfa_enabled = $${idx++}`);
      values.push(data.mfaEnabled);

      if (!data.mfaEnabled) {
        fields.push('mfa_secret = NULL');
      }
    }

    if (fields.length === 0) {
      throw AppError.badRequest('Aucune donnee a modifier');
    }

    fields.push('updated_at = NOW()');
    values.push(id);

    const result = await db.query(
      `UPDATE users
       SET ${fields.join(', ')}
       WHERE id = $${idx}
       RETURNING id, email, role, status, first_name, last_name, mfa_enabled, created_at, updated_at`,
      values
    );

    if (!result.rows[0]) {
      throw AppError.notFound('Utilisateur');
    }

    const updatedUser = mapRowToUser(result.rows[0]);

    if (data.status !== undefined && data.status !== before.status) {
      const messageByStatus: Partial<Record<UserStatus, string>> = {
        [UserStatus.ACTIVE]: 'Votre compte a ete active.',
        [UserStatus.SUSPENDED]: 'Votre compte a ete suspendu. Contactez un administrateur pour plus de details.',
        [UserStatus.INACTIVE]: 'Votre compte a ete desactive.',
        [UserStatus.PENDING]: 'Votre compte est en attente d activation.',
      };

      await notificationService.create({
        userId: id,
        type: data.status === UserStatus.SUSPENDED ? NotificationType.WARNING : NotificationType.INFO,
        title: 'Mise a jour du compte',
        message: messageByStatus[data.status],
        preferenceKey: 'securityNotif',
      });
    }

    return updatedUser;
  },

  setupMFA: async (id: string): Promise<UserMfaSetup> => {
    const result = await db.query(
      'SELECT id, email, mfa_enabled, mfa_secret FROM users WHERE id = $1',
      [id]
    );

    const user = result.rows[0] as
      | { id: string; email: string; mfa_enabled: boolean; mfa_secret: string | null }
      | undefined;

    if (!user) {
      throw AppError.notFound('Utilisateur');
    }

    if (user.mfa_enabled && user.mfa_secret) {
      throw AppError.conflict('La MFA est deja activee pour ce compte');
    }

    const { secret, otpauthUrl } = mfaService.generateSecret(user.email);

    await db.query(
      'UPDATE users SET mfa_enabled = TRUE, mfa_secret = $1, updated_at = NOW() WHERE id = $2',
      [secret, id]
    );

    return {
      secret,
      otpauthUrl,
      qrData: otpauthUrl,
    };
  },

  disableMFA: async (id: string): Promise<User> => {
    const result = await db.query(
      `UPDATE users
       SET mfa_enabled = FALSE, mfa_secret = NULL, updated_at = NOW()
       WHERE id = $1
       RETURNING id, email, role, status, first_name, last_name, mfa_enabled, created_at, updated_at`,
      [id]
    );

    if (!result.rows[0]) {
      throw AppError.notFound('Utilisateur');
    }

    return mapRowToUser(result.rows[0]);
  },

  delete: async (id: string): Promise<void> => {
    const result = await db.query('DELETE FROM users WHERE id = $1', [id]);

    if (result.rowCount === 0) {
      throw AppError.notFound('Utilisateur');
    }
  },
};
