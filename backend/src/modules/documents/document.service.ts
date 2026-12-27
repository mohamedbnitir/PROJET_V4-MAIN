// document.service.ts - service de gestion des documents

import axios from 'axios';
import db from '../../config/database';
import { storageService } from '../../config/storage';
import env from '../../config/env';
import { createAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../shared/AppError';
import { buildPagination, PaginationMeta } from '../../shared/ApiResponse';
import { AuditAction, ConfidentialityLevel, DocumentStatus, NotificationType, UserRole } from '../../shared/enums';
import logger from '../../utils/logger';
import { encrypt, generateUUID, hashFile, sanitizeFilename as sanitize } from '../../utils/encryption';
import { notificationService } from '../notifications/notification.service';
import {
  Document,
  DocumentAIInsightsUpdate,
  DocumentCreate,
  DocumentUpdate,
  EffectiveDocumentAccess,
  PersistedDocumentAIReport,
  SharedDocumentAccess,
  mapRowToDocument,
  mapRowToSharedAccess,
} from './document.model';

interface ShareDocumentInput {
  targetUserId: string;
  canRead?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  canShare?: boolean;
  expiresAt?: string | null;
}

const getDocumentOwnershipContext = async (
  documentId: string,
  userId: string,
  userRole: string,
  options?: { includeDeleted?: boolean }
) => {
  const deletedClause = options?.includeDeleted ? '' : 'AND deleted_at IS NULL';
  const result = await db.query<{ uploaded_by: string; title: string }>(
    `SELECT uploaded_by, title FROM documents WHERE id = $1 ${deletedClause}`,
    [documentId]
  );

  if (!result.rows[0]) {
    throw AppError.notFound('Document');
  }

  const isOwner = result.rows[0].uploaded_by === userId;
  const isAdmin = userRole === UserRole.ADMIN;
  const sharedAccess = !isOwner && !isAdmin
    ? await documentService.getSharedAccessForUser(documentId, userId)
    : null;

  return {
    title: result.rows[0].title,
    uploadedBy: result.rows[0].uploaded_by,
    isOwner,
    isAdmin,
    sharedAccess,
  };
};

const DOCUMENT_WITH_UPLOADER_SELECT = `
  SELECT d.*, u.first_name, u.last_name,
         NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), '') AS uploader_name
  FROM documents d
  LEFT JOIN users u ON u.id = d.uploaded_by
`;

let aiReportsTableReady = false;

const ensureDocumentAIReportsTable = async () => {
  if (aiReportsTableReady) return;

  await db.query(`
    CREATE TABLE IF NOT EXISTS document_ai_reports (
      document_id UUID PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
      report_json JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  aiReportsTableReady = true;
};

const getPersistedDocumentAIReport = async (documentId: string): Promise<PersistedDocumentAIReport | null> => {
  await ensureDocumentAIReportsTable();

  const result = await db.query<{ report_json: PersistedDocumentAIReport }>(
    `SELECT report_json
     FROM document_ai_reports
     WHERE document_id = $1`,
    [documentId]
  );

  return result.rows[0]?.report_json ?? null;
};

const getDocumentByIdWithUploader = async (documentId: string, includeDeleted = false): Promise<Document> => {
  const deletedClause = includeDeleted ? '' : 'AND d.deleted_at IS NULL';
  const result = await db.query(
    `${DOCUMENT_WITH_UPLOADER_SELECT}
     WHERE d.id = $1 ${deletedClause}`,
    [documentId]
  );

  if (!result.rows[0]) {
    throw AppError.notFound('Document');
  }

  const document = mapRowToDocument(result.rows[0]);
  document.aiReport = await getPersistedDocumentAIReport(documentId);
  return document;
};

export const documentService = {
  upload: async (
    file: Express.Multer.File,
    data: Omit<DocumentCreate, 'storageKey' | 'originalFilename' | 'mimeType' | 'fileSize' | 'fileHash'>,
    userId: string,
    ipAddress = 'unknown'
  ): Promise<Document> => {
    logger.info(`[Documents:Upload] Start - file="${file.originalname}" size=${file.size} user=${userId}`);

    let documentId: string;
    let storageKey: string;
    let fileHash: string;

    try {
      fileHash = hashFile(file.buffer);
      const encryptedData = encrypt(file.buffer.toString('base64'));
      const encryptedBuffer = Buffer.from(JSON.stringify(encryptedData));

      documentId = generateUUID();
      storageKey = storageService.buildDocumentKey(userId, documentId, 'v1.0', sanitize(file.originalname));

      await storageService.uploadFile(storageKey, encryptedBuffer, file.mimetype, {
        uploadedBy: userId,
        originalFilename: file.originalname,
      });
    } catch (err) {
      const error = err as Error;
      logger.error(`[Documents:Upload] Storage error: ${error.message}`);
      throw AppError.internal(`Impossible d'uploader le fichier : ${error.message}`);
    }

    try {
      const result = await db.query(
        `INSERT INTO documents
         (id, title, description, category, confidentiality_level, status, storage_key,
          original_filename, mime_type, file_size, file_hash, version, tags, uploaded_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
         RETURNING *`,
        [
          documentId,
          data.title,
          data.description ?? null,
          data.category,
          data.confidentialityLevel,
          DocumentStatus.BROUILLON,
          storageKey,
          file.originalname,
          file.mimetype,
          file.size,
          fileHash,
          'v1.0',
          data.tags ?? [],
          userId,
        ]
      );

      const document = await getDocumentByIdWithUploader(documentId);

      await createAuditLog({
        userId,
        action: AuditAction.DOC_UPLOAD,
        resourceType: 'document',
        resourceId: documentId,
        ipAddress,
        details: { title: data.title, storageKey },
        success: true,
      });

      void documentService.triggerAIAnalysis(documentId, storageKey);
      return document;
    } catch (err) {
      const error = err as Error;
      logger.error(`[Documents:Upload] Database error: ${error.message}`);
      throw AppError.internal(`Erreur lors de l'enregistrement du document : ${error.message}`);
    }
  },

  findById: async (id: string, userId: string, userRole: string): Promise<Document> => {
    const doc = await getDocumentByIdWithUploader(id);
    const ownerOrAdmin = doc.uploadedBy === userId || userRole === UserRole.ADMIN;
    const sharedAccess = ownerOrAdmin ? null : await documentService.getSharedAccessForUser(id, userId);

    if (doc.confidentialityLevel === ConfidentialityLevel.SECRET && !ownerOrAdmin && !sharedAccess?.canRead) {
      throw AppError.forbidden('Document classifie SECRET - acces reserve aux administrateurs');
    }

    if (!ownerOrAdmin && userRole === UserRole.CONSULTANT && !sharedAccess?.canRead) {
      throw AppError.forbidden('Acces refuse a ce document');
    }

    return doc;
  },

  getEffectiveAccess: async (id: string, userId: string, userRole: string): Promise<EffectiveDocumentAccess> => {
    const accessContext = await getDocumentOwnershipContext(id, userId, userRole);

    return {
      isOwner: accessContext.isOwner,
      isAdmin: accessContext.isAdmin,
      canRead: accessContext.isOwner || accessContext.isAdmin || Boolean(accessContext.sharedAccess?.canRead),
      canUpdate: accessContext.isOwner || accessContext.isAdmin || Boolean(accessContext.sharedAccess?.canUpdate),
      canDelete: accessContext.isOwner || accessContext.isAdmin || Boolean(accessContext.sharedAccess?.canDelete),
      canShare: accessContext.isOwner || accessContext.isAdmin || Boolean(accessContext.sharedAccess?.canShare),
    };
  },

  findAll: async (
    page: number,
    limit: number,
    filters: {
      category?: string;
      status?: string;
      confidentialityLevel?: string;
      search?: string;
      uploadedBy?: string;
      deletedOnly?: boolean;
    },
    userId: string,
    userRole: string
  ): Promise<{ documents: Document[]; pagination: PaginationMeta }> => {
    const offset = (page - 1) * limit;
    const conditions = [filters.deletedOnly ? 'd.deleted_at IS NOT NULL' : 'd.deleted_at IS NULL'];
    const params: unknown[] = [];
    let idx = 1;

    if (filters.deletedOnly && userRole !== UserRole.ADMIN) {
      conditions.push(
        `(d.uploaded_by = $${idx}
          OR EXISTS (
            SELECT 1
            FROM document_access da
            WHERE da.document_id = d.id
              AND da.user_id = $${idx}
              AND da.can_delete = TRUE
          ))`
      );
      params.push(userId);
      idx++;
    } else if (userRole === UserRole.CONSULTANT) {
      conditions.push(
        `(d.uploaded_by = $${idx}
          OR EXISTS (
            SELECT 1
            FROM document_access da
            WHERE da.document_id = d.id
              AND da.user_id = $${idx}
              AND da.can_read = TRUE
              AND (da.expires_at IS NULL OR da.expires_at > NOW())
          ))`
      );
      params.push(userId);
      idx++;
    } else if (userRole !== UserRole.ADMIN) {
      conditions.push(
        `(d.confidentiality_level != 'SECRET'
          OR d.uploaded_by = $${idx}
          OR EXISTS (
            SELECT 1
            FROM document_access da
            WHERE da.document_id = d.id
              AND da.user_id = $${idx}
              AND da.can_read = TRUE
              AND (da.expires_at IS NULL OR da.expires_at > NOW())
          ))`
      );
      params.push(userId);
      idx++;
    }

    if (filters.category) { conditions.push(`d.category = $${idx++}`); params.push(filters.category); }
    if (filters.status) { conditions.push(`d.status = $${idx++}`); params.push(filters.status); }
    if (filters.confidentialityLevel) { conditions.push(`d.confidentiality_level = $${idx++}`); params.push(filters.confidentialityLevel); }
    if (filters.uploadedBy) { conditions.push(`d.uploaded_by = $${idx++}`); params.push(filters.uploadedBy); }
    if (filters.search) {
      conditions.push(`(d.title ILIKE $${idx} OR d.description ILIKE $${idx} OR d.ai_summary ILIKE $${idx})`);
      params.push(`%${filters.search}%`);
      idx++;
    }

    const where = `WHERE ${conditions.join(' AND ')}`;

    const countResult = await db.query<{ count: string }>(`SELECT COUNT(*) FROM documents d ${where}`, params);
    const total = parseInt(countResult.rows[0]?.count ?? '0', 10);

    const docsResult = await db.query(
      `${DOCUMENT_WITH_UPLOADER_SELECT}
       ${where}
       ORDER BY d.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, limit, offset]
    );

    return {
      documents: docsResult.rows.map(mapRowToDocument),
      pagination: buildPagination(page, limit, total),
    };
  },

  getDownloadUrl: async (id: string, userId: string, userRole: string): Promise<string> => {
    const doc = await documentService.findById(id, userId, userRole);
    return storageService.getSignedDownloadUrl(doc.storageKey, 3600);
  },

  update: async (id: string, data: DocumentUpdate, userId: string, userRole: string, ipAddress = 'unknown'): Promise<Document> => {
    const accessContext = await getDocumentOwnershipContext(id, userId, userRole, { includeDeleted: true });
    if (!accessContext.isOwner && !accessContext.isAdmin && !accessContext.sharedAccess?.canUpdate) {
      throw AppError.forbidden('Vous ne pouvez pas modifier ce document');
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;

    if (data.title) { fields.push(`title = $${idx++}`); values.push(data.title); }
    if (data.description !== undefined) { fields.push(`description = $${idx++}`); values.push(data.description); }
    if (data.category) { fields.push(`category = $${idx++}`); values.push(data.category); }
    if (data.confidentialityLevel) { fields.push(`confidentiality_level = $${idx++}`); values.push(data.confidentialityLevel); }
    if (data.tags) { fields.push(`tags = $${idx++}`); values.push(data.tags); }
    if (data.status) { fields.push(`status = $${idx++}`); values.push(data.status); }

    if (fields.length === 0) throw AppError.badRequest('Aucune donnee a modifier');

    fields.push(`updated_at = NOW()`);
    values.push(id);

    const result = await db.query(
      `UPDATE documents SET ${fields.join(', ')} WHERE id = $${idx} AND deleted_at IS NULL RETURNING *`,
      values
    );
    if (!result.rows[0]) throw AppError.notFound('Document');

    const doc = await getDocumentByIdWithUploader(id);
    await createAuditLog({
      userId,
      action: AuditAction.DOC_UPDATE,
      resourceType: 'document',
      resourceId: id,
      ipAddress,
      details: { fields: Object.keys(data) },
      success: true,
    });
    return doc;
  },

  updateAIInsights: async (
    id: string,
    data: DocumentAIInsightsUpdate,
    userId: string,
    userRole: string,
    ipAddress = 'unknown'
  ): Promise<Document> => {
    const accessContext = await getDocumentOwnershipContext(id, userId, userRole, { includeDeleted: false });
    if (!accessContext.isOwner && !accessContext.isAdmin && !accessContext.sharedAccess?.canUpdate) {
      throw AppError.forbidden('Vous ne pouvez pas enrichir ce document avec des donnees IA');
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    let idx = 1;
    const aiSummaryTouched = data.aiSummary !== undefined;
    const aiCategoryTouched = data.aiCategory !== undefined;
    const aiReportTouched = data.aiReport !== undefined;

    if (data.aiSummary !== undefined) {
      fields.push(`ai_summary = $${idx++}`);
      values.push(data.aiSummary);
    }

    if (data.aiCategory !== undefined) {
      fields.push(`ai_category = $${idx++}`);
      values.push(data.aiCategory);
    }

    if (data.aiReport !== undefined) {
      await ensureDocumentAIReportsTable();
    }

    if (fields.length === 0) {
      if (data.aiReport === undefined) {
        throw AppError.badRequest('Aucune donnee IA a enregistrer');
      }
    }

    if (fields.length > 0) {
      fields.push(`updated_at = NOW()`);
      values.push(id);

      const result = await db.query(
        `UPDATE documents SET ${fields.join(', ')} WHERE id = $${idx} AND deleted_at IS NULL RETURNING *`,
        values
      );
      if (!result.rows[0]) throw AppError.notFound('Document');
    }

    if (data.aiReport !== undefined) {
      if (data.aiReport === null) {
        await db.query('DELETE FROM document_ai_reports WHERE document_id = $1', [id]);
      } else {
        await db.query(
          `INSERT INTO document_ai_reports (document_id, report_json)
           VALUES ($1, $2::jsonb)
           ON CONFLICT (document_id)
           DO UPDATE SET
             report_json = EXCLUDED.report_json,
             updated_at = NOW()`,
          [id, JSON.stringify(data.aiReport)]
        );
      }
    }

    const doc = await getDocumentByIdWithUploader(id);
    const aiSummaryStored = aiSummaryTouched ? Boolean(data.aiSummary?.trim()) : null;
    const aiCategoryStored = aiCategoryTouched ? Boolean(data.aiCategory?.trim()) : null;
    const aiReportStored = aiReportTouched ? data.aiReport !== null : null;
    const aiInsightsReset = data.aiSummary === null && data.aiCategory === null && data.aiReport === null;
    const aiAuditAction = aiInsightsReset
      ? 'reset_ai_insights'
      : data.aiReport === null && !aiSummaryTouched && !aiCategoryTouched
        ? 'remove_ai_report'
        : 'save_ai_insights';

    await createAuditLog({
      userId,
      action: AuditAction.DOC_UPDATE,
      resourceType: 'document',
      resourceId: id,
      ipAddress,
      details: {
        event: 'ai_insights_update',
        action: aiAuditAction,
        aiSummary: data.aiSummary ? data.aiSummary.slice(0, 200) : null,
        aiCategory: data.aiCategory ?? null,
        aiSummaryStored,
        aiCategoryStored,
        aiReportStored,
        aiReportRemoved: data.aiReport === null,
        aiInsightsReset,
      },
      success: true,
    });

    return doc;
  },

  delete: async (id: string, userId: string, userRole: string, ipAddress = 'unknown'): Promise<void> => {
    const accessContext = await getDocumentOwnershipContext(id, userId, userRole, { includeDeleted: false });
    if (!accessContext.isOwner && !accessContext.isAdmin && !accessContext.sharedAccess?.canDelete) {
      throw AppError.forbidden('Vous ne pouvez pas supprimer ce document');
    }

    const docResult = await db.query<{ title: string; uploaded_by: string }>(
      'SELECT title, uploaded_by FROM documents WHERE id = $1 AND deleted_at IS NULL',
      [id]
    );
    if (!docResult.rows[0]) throw AppError.notFound('Document');

    const result = await db.query(
      `UPDATE documents SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND deleted_at IS NULL`,
      [id]
    );

    await createAuditLog({
      userId,
      action: AuditAction.DOC_DELETE,
      resourceType: 'document',
      resourceId: id,
      ipAddress,
      details: {},
      success: true,
    });

    if (docResult.rows[0].uploaded_by !== userId) {
    await notificationService.create({
      userId: docResult.rows[0].uploaded_by,
      type: NotificationType.WARNING,
      title: 'Document supprime',
      message: `Le document "${docResult.rows[0].title}" a ete supprime de la plateforme.`,
      preferenceKey: 'workflowNotif',
    });
    }
  },

  restore: async (id: string, userId: string, userRole: string, ipAddress = 'unknown'): Promise<Document> => {
    const accessContext = await getDocumentOwnershipContext(id, userId, userRole, { includeDeleted: true });
    if (!accessContext.isOwner && !accessContext.isAdmin && !accessContext.sharedAccess?.canDelete) {
      throw AppError.forbidden('Vous ne pouvez pas restaurer ce document');
    }

    const existing = await db.query<{ title: string; uploaded_by: string }>(
      'SELECT title, uploaded_by FROM documents WHERE id = $1 AND deleted_at IS NOT NULL',
      [id]
    );
    if (!existing.rows[0]) throw AppError.notFound('Document');

    const result = await db.query(
      `UPDATE documents SET deleted_at = NULL, updated_at = NOW() WHERE id = $1 AND deleted_at IS NOT NULL RETURNING *`,
      [id]
    );

    await createAuditLog({
      userId,
      action: AuditAction.DOC_UPDATE,
      resourceType: 'document',
      resourceId: id,
      ipAddress,
      details: { event: 'restore' },
      success: true,
    });

    await notificationService.create({
      userId: existing.rows[0].uploaded_by,
      type: NotificationType.INFO,
      title: 'Document restaure',
      message: `Le document "${existing.rows[0].title}" a ete restaure.`,
      preferenceKey: 'workflowNotif',
    });

    return getDocumentByIdWithUploader(id);
  },

  hardDelete: async (id: string, userId: string, ipAddress = 'unknown'): Promise<void> => {
    const existing = await db.query<{ title: string; uploaded_by: string }>(
      'SELECT title, uploaded_by FROM documents WHERE id = $1 AND deleted_at IS NOT NULL',
      [id]
    );
    if (!existing.rows[0]) throw AppError.notFound('Document');

    const result = await db.query('DELETE FROM documents WHERE id = $1 AND deleted_at IS NOT NULL', [id]);

    await createAuditLog({
      userId,
      action: AuditAction.DOC_DELETE,
      resourceType: 'document',
      resourceId: id,
      ipAddress,
      details: { event: 'hard_delete' },
      success: true,
    });

    await notificationService.create({
      userId: existing.rows[0].uploaded_by,
      type: NotificationType.ERROR,
      title: 'Document supprime definitivement',
      message: `Le document "${existing.rows[0].title}" a ete supprime definitivement.`,
      preferenceKey: 'securityNotif',
    });
  },

  share: async (
    documentId: string,
    input: ShareDocumentInput,
    grantedBy: string,
    grantedByRole: string,
    ipAddress = 'unknown'
  ): Promise<SharedDocumentAccess> => {
    const accessContext = await getDocumentOwnershipContext(documentId, grantedBy, grantedByRole);
    if (!accessContext.isOwner && !accessContext.isAdmin && !accessContext.sharedAccess?.canShare) {
      throw AppError.forbidden('Vous ne pouvez pas partager ce document');
    }

    const userCheck = await db.query('SELECT id FROM users WHERE id = $1', [input.targetUserId]);
    if (!userCheck.rows[0]) throw AppError.notFound('Utilisateur cible');

    const result = await db.query(
      `INSERT INTO document_access
        (document_id, user_id, can_read, can_update, can_delete, can_share, granted_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (document_id, user_id)
       DO UPDATE SET
         can_read = EXCLUDED.can_read,
         can_update = EXCLUDED.can_update,
         can_delete = EXCLUDED.can_delete,
         can_share = EXCLUDED.can_share,
         granted_by = EXCLUDED.granted_by,
         expires_at = EXCLUDED.expires_at
       RETURNING *`,
      [
        documentId,
        input.targetUserId,
        input.canRead ?? true,
        input.canUpdate ?? false,
        input.canDelete ?? false,
        input.canShare ?? false,
        grantedBy,
        input.expiresAt ?? null,
      ]
    );

    await createAuditLog({
      userId: grantedBy,
      action: AuditAction.DOC_SHARE,
      resourceType: 'document',
      resourceId: documentId,
      ipAddress,
      details: {
        targetUserId: input.targetUserId,
        canRead: input.canRead ?? true,
        canUpdate: input.canUpdate ?? false,
        canDelete: input.canDelete ?? false,
        canShare: input.canShare ?? false,
      },
      success: true,
    });

    await notificationService.create({
      userId: input.targetUserId,
      type: NotificationType.INFO,
      title: 'Nouveau document partage',
      message: `Le document "${accessContext.title}" a ete partage avec vous.`,
      preferenceKey: 'workflowNotif',
    });

    return mapRowToSharedAccess(result.rows[0]);
  },

  revokeAccess: async (
    documentId: string,
    targetUserId: string,
    revokedBy: string,
    revokedByRole: string,
    ipAddress = 'unknown'
  ): Promise<void> => {
    const accessContext = await getDocumentOwnershipContext(documentId, revokedBy, revokedByRole);
    if (!accessContext.isOwner && !accessContext.isAdmin && !accessContext.sharedAccess?.canShare) {
      throw AppError.forbidden('Vous ne pouvez pas revoquer cet acces');
    }

    const result = await db.query(
      'DELETE FROM document_access WHERE document_id = $1 AND user_id = $2',
      [documentId, targetUserId]
    );
    if (result.rowCount === 0) throw AppError.notFound('Partage');

    await createAuditLog({
      userId: revokedBy,
      action: AuditAction.DOC_SHARE,
      resourceType: 'document',
      resourceId: documentId,
      ipAddress,
      details: { targetUserId, event: 'revoke_access' },
      success: true,
    });

    await notificationService.create({
      userId: targetUserId,
      type: NotificationType.WARNING,
      title: 'Acces au document revoque',
      message: `Votre acces au document "${accessContext.title}" a ete revoque.`,
      preferenceKey: 'securityNotif',
    });
  },

  listSharedWithUser: async (userId: string): Promise<Document[]> => {
    const result = await db.query(
      `SELECT d.*, u.first_name, u.last_name,
              NULLIF(TRIM(CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, ''))), '') AS uploader_name
       FROM document_access da
       INNER JOIN documents d ON d.id = da.document_id
       LEFT JOIN users u ON u.id = d.uploaded_by
       WHERE da.user_id = $1
         AND da.can_read = TRUE
         AND (da.expires_at IS NULL OR da.expires_at > NOW())
         AND d.deleted_at IS NULL
       ORDER BY d.created_at DESC`,
      [userId]
    );

    return result.rows.map(mapRowToDocument);
  },

  listSharedAccess: async (documentId: string, requesterId: string, requesterRole: string): Promise<SharedDocumentAccess[]> => {
    const accessContext = await getDocumentOwnershipContext(documentId, requesterId, requesterRole);

    if (!accessContext.isOwner && !accessContext.isAdmin && !accessContext.sharedAccess?.canShare) {
      throw AppError.forbidden('Seul le proprietaire ou un administrateur peut consulter les acces partages');
    }

    const result = await db.query(
      `SELECT *
       FROM document_access
       WHERE document_id = $1
         AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY created_at DESC`,
      [documentId]
    );

    return result.rows.map(mapRowToSharedAccess);
  },

  getSharedAccessForUser: async (documentId: string, userId: string): Promise<SharedDocumentAccess | null> => {
    const result = await db.query(
      `SELECT *
       FROM document_access
       WHERE document_id = $1
         AND user_id = $2
         AND (expires_at IS NULL OR expires_at > NOW())`,
      [documentId, userId]
    );

    return result.rows[0] ? mapRowToSharedAccess(result.rows[0]) : null;
  },

  triggerAIAnalysis: async (documentId: string, storageKey: string): Promise<void> => {
    try {
      await axios.post(
        `${env.AI_SERVICE_URL}/analyze`,
        { documentId, storageKey },
        { headers: { 'X-API-Key': env.AI_SERVICE_API_KEY }, timeout: 60_000 }
      );
      logger.info(`[AI] Analyse IA declenchee pour le document : ${documentId}`);
    } catch (err) {
      logger.warn(`[AI] Impossible de declencher l'analyse IA pour ${documentId} : ${(err as Error).message}`);
    }
  },
};

export default documentService;
