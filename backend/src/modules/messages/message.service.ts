// message.service.ts - service de messagerie interne (collaborative, liee aux documents)

import { v4 as uuidv4 } from 'uuid';
import db from '../../config/database';
import { AppError } from '../../shared/AppError';
import { NotificationType } from '../../shared/enums';
import { notificationService } from '../notifications/notification.service';
import { documentService } from '../documents/document.service';
import type { ConversationSummary, CreateConversationInput, InternalMessage } from './message.model';

const mapParticipant = (row: Record<string, unknown>) => ({
  id: row['id'] as string,
  email: row['email'] as string,
  firstName: (row['first_name'] as string | null) ?? null,
  lastName: (row['last_name'] as string | null) ?? null,
  role: row['role'] as string,
});

const mapMessage = (row: Record<string, unknown>): InternalMessage => {
  const firstName = (row['first_name'] as string | null) ?? '';
  const lastName = (row['last_name'] as string | null) ?? '';
  const email = (row['email'] as string | null) ?? '';
  const senderName = `${firstName} ${lastName}`.trim() || email || 'Utilisateur';

  return {
    id: row['id'] as string,
    conversationId: row['conversation_id'] as string,
    senderId: row['sender_id'] as string,
    senderName,
    senderRole: (row['role'] as string) ?? 'CONSULTANT',
    body: row['body'] as string,
    readBy: Array.isArray(row['read_by']) ? (row['read_by'] as string[]) : [],
    createdAt: new Date(row['created_at'] as string),
  };
};

export const messageService = {
  listContacts: async (userId: string, search?: string, documentId?: string) => {
    const term = search?.trim().slice(0, 80) ?? '';
    const result = await db.query<{ id: string; email: string; first_name: string | null; last_name: string | null; role: string }>(
      `SELECT id, email, first_name, last_name, role FROM users
       WHERE id <> $1 AND status = 'ACTIVE'
         AND ($2 = '' OR email ILIKE $3 OR first_name ILIKE $3 OR last_name ILIKE $3)
       ORDER BY first_name NULLS LAST, last_name NULLS LAST LIMIT 50`,
      [userId, term, `%${term}%`]
    );
    if (documentId) {
      const currentRole = await db.query<{ role: string }>('SELECT role FROM users WHERE id = $1', [userId]);
      await documentService.findById(documentId, userId, currentRole.rows[0]?.role ?? 'CONSULTANT');
    }
    const contacts = [];
    for (const row of result.rows) {
      if (documentId) {
        try {
          await documentService.findById(documentId, row.id, row.role);
        } catch (error) {
          if (error instanceof AppError && [403, 404].includes(error.statusCode)) continue;
          throw error;
        }
      }
      contacts.push(mapParticipant(row));
    }
    return contacts;
  },
  listConversations: async (userId: string, search?: string): Promise<ConversationSummary[]> => {
    const params: unknown[] = [userId];
    let searchClause = '';
    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      searchClause = `AND (c.subject ILIKE $2 OR d.title ILIKE $2)`;
    }

    const result = await db.query(
      `SELECT c.id, c.subject, c.document_id, d.title AS document_title,
              c.created_at, c.updated_at
       FROM conversations c
       INNER JOIN conversation_participants cp ON cp.conversation_id = c.id AND cp.user_id = $1
       LEFT JOIN documents d ON d.id = c.document_id
       WHERE 1 = 1 ${searchClause}
       ORDER BY c.updated_at DESC`,
      params
    );

    const summaries: ConversationSummary[] = [];

    for (const row of result.rows as Array<Record<string, unknown>>) {
      const conversationId = row['id'] as string;

      if (row['document_id']) {
        try {
          const currentRole = await db.query<{ role: string }>('SELECT role FROM users WHERE id = $1', [userId]);
          await documentService.findById(row['document_id'] as string, userId, currentRole.rows[0]?.role ?? 'CONSULTANT');
        } catch (error) {
          if (error instanceof AppError && [403, 404].includes(error.statusCode)) continue;
          throw error;
        }
      }

      const [participantsRes, lastMsgRes, unreadRes] = await Promise.all([
        db.query(
          `SELECT u.id, u.email, u.first_name, u.last_name, u.role
           FROM conversation_participants cp
           INNER JOIN users u ON u.id = cp.user_id
           WHERE cp.conversation_id = $1`,
          [conversationId]
        ),
        db.query(
          `SELECT id, sender_id, body, created_at
           FROM internal_messages
           WHERE conversation_id = $1
           ORDER BY created_at DESC
           LIMIT 1`,
          [conversationId]
        ),
        db.query<{ count: string }>(
          `SELECT COUNT(*) AS count
           FROM internal_messages
           WHERE conversation_id = $1
             AND sender_id <> $2
             AND NOT ($2 = ANY(read_by))`,
          [conversationId, userId]
        ),
      ]);

      const participants = (participantsRes.rows as Array<Record<string, unknown>>).map(mapParticipant);
      const lastRow = lastMsgRes.rows[0] as Record<string, unknown> | undefined;

      summaries.push({
        id: conversationId,
        subject: row['subject'] as string,
        documentId: (row['document_id'] as string | null) ?? null,
        documentTitle: (row['document_title'] as string | null) ?? null,
        participantIds: participants.map((p) => p.id),
        participants,
        lastMessage: lastRow
          ? {
              id: lastRow['id'] as string,
              senderId: lastRow['sender_id'] as string,
              body: lastRow['body'] as string,
              createdAt: new Date(lastRow['created_at'] as string),
            }
          : null,
        unreadCount: parseInt(unreadRes.rows[0]?.count ?? '0', 10),
        createdAt: new Date(row['created_at'] as string),
        updatedAt: new Date(row['updated_at'] as string),
      });
    }

    return summaries;
  },

  createConversation: async (userId: string, input: CreateConversationInput): Promise<ConversationSummary> => {
    const participantIds = Array.from(new Set([userId, ...input.participantIds]));
    if (participantIds.length < 2) {
      throw AppError.badRequest('Une conversation doit inclure au moins un autre utilisateur');
    }

    const usersCheck = await db.query<{ id: string; role: string }>(
      "SELECT id, role FROM users WHERE id = ANY($1::uuid[]) AND status = 'ACTIVE'",
      [participantIds]
    );
    if (usersCheck.rows.length !== participantIds.length) {
      throw AppError.badRequest('Un ou plusieurs destinataires sont introuvables');
    }

    if (input.documentId) {
      for (const participant of usersCheck.rows) {
        await documentService.findById(input.documentId, participant.id, participant.role);
      }
    }

    const conversationId = uuidv4();
    await db.transaction(async (client) => {
      await client.query(
      `INSERT INTO conversations (id, subject, document_id, created_by)
       VALUES ($1, $2, $3, $4)`,
      [conversationId, input.subject, input.documentId ?? null, userId]
      );

      const participantValues = participantIds.map((_, i) => `($1, $${i + 2})`).join(', ');
      await client.query(
      `INSERT INTO conversation_participants (conversation_id, user_id) VALUES ${participantValues}`,
      [conversationId, ...participantIds]
      );

      const msgId = uuidv4();
      await client.query(
      `INSERT INTO internal_messages (id, conversation_id, sender_id, body, read_by)
       VALUES ($1, $2, $3, $4, $5::uuid[])`,
      [msgId, conversationId, userId, input.initialMessage, [userId]]
      );
    });

    const recipients = participantIds.filter((id) => id !== userId);
    await notificationService.broadcast(recipients, {
      type: NotificationType.INFO,
      title: `Nouveau message : ${input.subject}`,
      message: 'Vous avez recu un nouveau message interne.',
      preferenceKey: 'workflowNotif',
    });

    const list = await messageService.listConversations(userId);
    const created = list.find((c) => c.id === conversationId);
    if (!created) throw AppError.internal('Conversation creee mais introuvable');
    return created;
  },

  ensureParticipant: async (conversationId: string, userId: string): Promise<void> => {
    const res = await db.query<{ document_id: string | null; role: string }>(
      `SELECT c.document_id, u.role FROM conversation_participants cp
       JOIN conversations c ON c.id = cp.conversation_id
       JOIN users u ON u.id = cp.user_id AND u.status = 'ACTIVE'
       WHERE cp.conversation_id = $1 AND cp.user_id = $2`,
      [conversationId, userId]
    );
    if (!res.rows[0]) {
      throw AppError.forbidden('Acces refuse a cette conversation');
    }
    if (res.rows[0].document_id) {
      await documentService.findById(res.rows[0].document_id, userId, res.rows[0].role);
    }
  },

  listMessages: async (conversationId: string, userId: string): Promise<InternalMessage[]> => {
    await messageService.ensureParticipant(conversationId, userId);

    const res = await db.query(
      `SELECT m.id, m.conversation_id, m.sender_id, m.body, m.read_by, m.created_at,
              u.first_name, u.last_name, u.email, u.role
       FROM internal_messages m
       INNER JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = $1
       ORDER BY m.created_at ASC`,
      [conversationId]
    );

    return (res.rows as Array<Record<string, unknown>>).map(mapMessage);
  },

  sendMessage: async (conversationId: string, userId: string, body: string): Promise<InternalMessage> => {
    await messageService.ensureParticipant(conversationId, userId);

    const msgId = uuidv4();
    await db.transaction(async (client) => {
      await client.query(
      `INSERT INTO internal_messages (id, conversation_id, sender_id, body, read_by)
       VALUES ($1, $2, $3, $4, $5::uuid[])`,
      [msgId, conversationId, userId, body, [userId]]
      );
      await client.query('UPDATE conversations SET updated_at = NOW() WHERE id = $1', [conversationId]);
    });

    const otherParticipants = await db.query<{ user_id: string }>(
      `SELECT user_id FROM conversation_participants
       WHERE conversation_id = $1 AND user_id <> $2`,
      [conversationId, userId]
    );
    await notificationService.broadcast(
      otherParticipants.rows.map((r) => r.user_id),
      {
        type: NotificationType.INFO,
        title: 'Nouveau message interne',
        message: 'Vous avez recu un nouveau message interne.',
        preferenceKey: 'workflowNotif',
      }
    );

    const inserted = await db.query(
      `SELECT m.id, m.conversation_id, m.sender_id, m.body, m.read_by, m.created_at,
              u.first_name, u.last_name, u.email, u.role
       FROM internal_messages m
       INNER JOIN users u ON u.id = m.sender_id
       WHERE m.id = $1`,
      [msgId]
    );

    return mapMessage(inserted.rows[0] as Record<string, unknown>);
  },

  markConversationRead: async (conversationId: string, userId: string): Promise<number> => {
    await messageService.ensureParticipant(conversationId, userId);

    const res = await db.query(
      `UPDATE internal_messages
       SET read_by = array_append(read_by, $2::uuid)
       WHERE conversation_id = $1
         AND NOT ($2::uuid = ANY(read_by))`,
      [conversationId, userId]
    );
    return res.rowCount ?? 0;
  },
};

export default messageService;
