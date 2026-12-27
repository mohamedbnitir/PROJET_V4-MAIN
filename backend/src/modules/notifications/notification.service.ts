// notification.service.ts - service de notifications en base de donnees

import { v4 as uuidv4 } from 'uuid';
import db from '../../config/database';
import { AppError } from '../../shared/AppError';
import { NotificationType } from '../../shared/enums';
import logger from '../../utils/logger';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string | null;
  readAt: Date | null;
  createdAt: Date;
}

export interface CreateNotificationInput {
  userId: string;
  type?: NotificationType;
  title: string;
  message?: string;
  preferenceKey?: keyof Omit<NotificationPreferences, 'userId' | 'updatedAt' | 'emailEnabled' | 'inAppEnabled'>;
}

export interface NotificationPreferences {
  userId: string;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  docApprovedNotif: boolean;
  docRejectedNotif: boolean;
  workflowNotif: boolean;
  securityNotif: boolean;
  updatedAt: Date;
}

function mapRowToNotification(row: Record<string, unknown>): Notification {
  return {
    id: row['id'] as string,
    userId: row['user_id'] as string,
    type: row['type'] as NotificationType,
    title: row['title'] as string,
    message: (row['message'] as string | null) ?? null,
    readAt: row['read_at'] ? new Date(row['read_at'] as string) : null,
    createdAt: new Date(row['created_at'] as string),
  };
}

function mapRowToPreferences(row: Record<string, unknown>): NotificationPreferences {
  return {
    userId: row['user_id'] as string,
    emailEnabled: Boolean(row['email_enabled']),
    inAppEnabled: Boolean(row['in_app_enabled']),
    docApprovedNotif: Boolean(row['doc_approved_notif']),
    docRejectedNotif: Boolean(row['doc_rejected_notif']),
    workflowNotif: Boolean(row['workflow_notif']),
    securityNotif: Boolean(row['security_notif']),
    updatedAt: new Date(row['updated_at'] as string),
  };
}

export const notificationService = {
  create: async (input: CreateNotificationInput): Promise<Notification | null> => {
    const preferences = await notificationService.getPreferences(input.userId);
    if (!preferences.inAppEnabled) {
      return null;
    }
    if (input.preferenceKey && !preferences[input.preferenceKey]) {
      return null;
    }

    const id = uuidv4();
    const result = await db.query(
      `INSERT INTO notifications (id, user_id, type, title, message)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, input.userId, input.type ?? NotificationType.INFO, input.title, input.message ?? null]
    );
    logger.debug(`[Notifications] Notification creee pour userId=${input.userId}`);
    return mapRowToNotification(result.rows[0] as Record<string, unknown>);
  },

  findByUser: async (userId: string, page = 1, limit = 20, onlyUnread = false): Promise<{ notifications: Notification[]; total: number }> => {
    const offset = (page - 1) * limit;
    const unreadClause = onlyUnread ? 'AND read_at IS NULL' : '';

    const [rows, countRow] = await Promise.all([
      db.query(
        `SELECT * FROM notifications WHERE user_id = $1 ${unreadClause}
         ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
        [userId, limit, offset]
      ),
      db.query(
        `SELECT COUNT(*) AS total FROM notifications WHERE user_id = $1 ${unreadClause}`,
        [userId]
      ),
    ]);

    return {
      notifications: rows.rows.map((r) => mapRowToNotification(r as Record<string, unknown>)),
      total: parseInt((countRow.rows[0] as Record<string, unknown>)['total'] as string, 10),
    };
  },

  markAsRead: async (id: string, userId: string): Promise<Notification> => {
    const result = await db.query(
      `UPDATE notifications SET read_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING *`,
      [id, userId]
    );
    if (!result.rows[0]) throw AppError.notFound('Notification');
    return mapRowToNotification(result.rows[0] as Record<string, unknown>);
  },

  markAllAsRead: async (userId: string): Promise<number> => {
    const result = await db.query(
      `UPDATE notifications SET read_at = NOW() WHERE user_id = $1 AND read_at IS NULL`,
      [userId]
    );
    return result.rowCount ?? 0;
  },

  getPreferences: async (userId: string): Promise<NotificationPreferences> => {
    const existing = await db.query(
      `SELECT * FROM notification_preferences WHERE user_id = $1`,
      [userId]
    );
    if (existing.rows[0]) {
      return mapRowToPreferences(existing.rows[0] as Record<string, unknown>);
    }

    const created = await db.query(
      `INSERT INTO notification_preferences
        (user_id, email_enabled, in_app_enabled, doc_approved_notif, doc_rejected_notif, workflow_notif, security_notif)
       VALUES ($1, TRUE, TRUE, TRUE, TRUE, TRUE, TRUE)
       RETURNING *`,
      [userId]
    );
    return mapRowToPreferences(created.rows[0] as Record<string, unknown>);
  },

  updatePreferences: async (
    userId: string,
    updates: Partial<Omit<NotificationPreferences, 'userId' | 'updatedAt'>>
  ): Promise<NotificationPreferences> => {
    await notificationService.getPreferences(userId);

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (updates.emailEnabled !== undefined) { fields.push(`email_enabled = $${idx++}`); values.push(updates.emailEnabled); }
    if (updates.inAppEnabled !== undefined) { fields.push(`in_app_enabled = $${idx++}`); values.push(updates.inAppEnabled); }
    if (updates.docApprovedNotif !== undefined) { fields.push(`doc_approved_notif = $${idx++}`); values.push(updates.docApprovedNotif); }
    if (updates.docRejectedNotif !== undefined) { fields.push(`doc_rejected_notif = $${idx++}`); values.push(updates.docRejectedNotif); }
    if (updates.workflowNotif !== undefined) { fields.push(`workflow_notif = $${idx++}`); values.push(updates.workflowNotif); }
    if (updates.securityNotif !== undefined) { fields.push(`security_notif = $${idx++}`); values.push(updates.securityNotif); }

    if (fields.length === 0) return notificationService.getPreferences(userId);

    values.push(userId);
    await db.query(
      `UPDATE notification_preferences
       SET ${fields.join(', ')}, updated_at = NOW()
       WHERE user_id = $${idx}`,
      values
    );

    return notificationService.getPreferences(userId);
  },

  cleanup: async (): Promise<number> => {
    const result = await db.query(
      `DELETE FROM notifications WHERE read_at IS NOT NULL AND read_at < NOW() - INTERVAL '30 days'`
    );
    const count = result.rowCount ?? 0;
    if (count > 0) logger.info(`[Notifications] Nettoyage: ${count} notifications supprimees`);
    return count;
  },

  broadcast: async (userIds: string[], input: Omit<CreateNotificationInput, 'userId'>): Promise<void> => {
    if (userIds.length === 0) return;

    const eligibleUserIds = (
      await Promise.all(
        userIds.map(async (uid) => {
          const preferences = await notificationService.getPreferences(uid);
          if (!preferences.inAppEnabled) return null;
          if (input.preferenceKey && !preferences[input.preferenceKey]) return null;
          return uid;
        })
      )
    ).filter((uid): uid is string => Boolean(uid));

    if (eligibleUserIds.length === 0) return;

    const values = eligibleUserIds
      .map((_, i) => `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`)
      .join(', ');
    const params = eligibleUserIds.flatMap((uid) => [
      uuidv4(),
      uid,
      input.type ?? NotificationType.INFO,
      input.title,
      input.message ?? null,
    ]);

    await db.query(`INSERT INTO notifications (id, user_id, type, title, message) VALUES ${values}`, params);
  },
};

export default notificationService;
