// workflow.service.ts - service de gestion des workflows

import db from '../../config/database';
import { createAuditLog } from '../../middlewares/auditLogger';
import { AppError } from '../../shared/AppError';
import { AuditAction, DocumentStatus, NotificationType, UserRole, WorkflowStatus, WorkflowStep } from '../../shared/enums';
import { notificationService } from '../notifications/notification.service';
import type { WorkflowInstance } from './workflow.model';

function mapRowToWorkflow(row: Record<string, unknown>): WorkflowInstance {
  return {
    id: row['id'] as string,
    documentId: row['document_id'] as string,
    currentStep: row['current_step'] as WorkflowStep,
    status: row['status'] as WorkflowStatus,
    submittedBy: (row['submitted_by'] as string | null) ?? null,
    submittedAt: row['submitted_at'] ? new Date(row['submitted_at'] as string) : null,
    approvedBy: (row['approved_by'] as string | null) ?? null,
    approvedAt: row['approved_at'] ? new Date(row['approved_at'] as string) : null,
    rejectedBy: (row['rejected_by'] as string | null) ?? null,
    rejectedAt: row['rejected_at'] ? new Date(row['rejected_at'] as string) : null,
    rejectionReason: (row['rejection_reason'] as string | null) ?? null,
    createdAt: new Date(row['created_at'] as string),
    updatedAt: new Date(row['updated_at'] as string),
  };
}

export const workflowService = {
  getOrCreate: async (documentId: string): Promise<WorkflowInstance> => {
    const existing = await db.query(
      'SELECT * FROM workflow_instances WHERE document_id = $1 ORDER BY created_at DESC LIMIT 1',
      [documentId]
    );
    if (existing.rows[0]) return mapRowToWorkflow(existing.rows[0]);

    const result = await db.query(
      `INSERT INTO workflow_instances (document_id, current_step, status)
       VALUES ($1, $2, $3) RETURNING *`,
      [documentId, WorkflowStep.SOUMISSION, WorkflowStatus.PENDING]
    );
    return mapRowToWorkflow(result.rows[0]);
  },

  submit: async (documentId: string, userId: string, ipAddress: string): Promise<WorkflowInstance> => {
    const docResult = await db.query(
      'SELECT id, status, uploaded_by FROM documents WHERE id = $1 AND deleted_at IS NULL',
      [documentId]
    );
    if (!docResult.rows[0]) throw AppError.notFound('Document');

    const doc = docResult.rows[0] as Record<string, unknown>;
    if (doc['uploaded_by'] !== userId) {
      throw AppError.forbidden('Seul l auteur du document peut le soumettre');
    }
    if (doc['status'] !== DocumentStatus.BROUILLON) {
      throw AppError.badRequest('Seuls les brouillons peuvent etre soumis');
    }

    const workflow = await workflowService.getOrCreate(documentId);
    if (workflow.status !== WorkflowStatus.PENDING) {
      throw AppError.conflict('Ce document a deja ete soumis');
    }

    await db.query(
      `UPDATE workflow_instances
       SET current_step = $1, status = $2, submitted_by = $3, submitted_at = NOW(), updated_at = NOW()
       WHERE id = $4`,
      [WorkflowStep.REVISION, WorkflowStatus.IN_PROGRESS, userId, workflow.id]
    );
    await db.query('UPDATE documents SET status = $1, updated_at = NOW() WHERE id = $2', [DocumentStatus.EN_ATTENTE, documentId]);

    await createAuditLog({
      userId,
      action: AuditAction.WORKFLOW_SUBMIT,
      resourceType: 'document',
      resourceId: documentId,
      ipAddress,
      details: { workflowId: workflow.id },
      success: true,
    });

    const approvers = await db.query<{ id: string }>(
      `SELECT id
       FROM users
       WHERE role = ANY($1)
         AND status = 'ACTIVE'
         AND id <> $2`,
      [[UserRole.ADMIN, UserRole.CADRE, UserRole.INSPECTEUR], userId]
    );

    await notificationService.broadcast(
      approvers.rows.map((row) => row.id),
      {
        type: NotificationType.INFO,
        title: 'Document a valider',
        message: 'Un document vient d etre soumis au workflow et attend une validation.',
        preferenceKey: 'workflowNotif',
      }
    );

    return workflowService.getOrCreate(documentId);
  },

  approve: async (documentId: string, userId: string, ipAddress: string): Promise<WorkflowInstance> => {
    const docResult = await db.query<{ uploaded_by: string; title: string; status: string }>(
      'SELECT uploaded_by, title, status FROM documents WHERE id = $1 AND deleted_at IS NULL',
      [documentId]
    );
    if (!docResult.rows[0]) throw AppError.notFound('Document');

    const workflow = await workflowService.getOrCreate(documentId);
    if (workflow.status !== WorkflowStatus.IN_PROGRESS || docResult.rows[0].status !== DocumentStatus.EN_ATTENTE) {
      throw AppError.conflict('Seul un document en attente peut etre approuve');
    }

    await db.query(
      `UPDATE workflow_instances
       SET status = $1, approved_by = $2, approved_at = NOW(), updated_at = NOW()
       WHERE id = $3`,
      [WorkflowStatus.APPROVED, userId, workflow.id]
    );
    await db.query('UPDATE documents SET status = $1, updated_at = NOW() WHERE id = $2', [DocumentStatus.APPROUVE, documentId]);

    await createAuditLog({
      userId,
      action: AuditAction.WORKFLOW_APPROVE,
      resourceType: 'document',
      resourceId: documentId,
      ipAddress,
      details: { workflowId: workflow.id },
      success: true,
    });

    await notificationService.create({
      userId: docResult.rows[0].uploaded_by,
      type: NotificationType.SUCCESS,
      title: 'Document approuve',
      message: `Votre document "${docResult.rows[0].title}" a ete approuve.`,
      preferenceKey: 'docApprovedNotif',
    });

    return workflowService.getOrCreate(documentId);
  },

  reject: async (documentId: string, userId: string, reason: string, ipAddress: string): Promise<WorkflowInstance> => {
    const docResult = await db.query<{ uploaded_by: string; title: string; status: string }>(
      'SELECT uploaded_by, title, status FROM documents WHERE id = $1 AND deleted_at IS NULL',
      [documentId]
    );
    if (!docResult.rows[0]) throw AppError.notFound('Document');

    const workflow = await workflowService.getOrCreate(documentId);
    if (workflow.status !== WorkflowStatus.IN_PROGRESS || docResult.rows[0].status !== DocumentStatus.EN_ATTENTE) {
      throw AppError.conflict('Seul un document en attente peut etre rejete');
    }

    await db.query(
      `UPDATE workflow_instances
       SET status = $1, rejected_by = $2, rejected_at = NOW(), rejection_reason = $3, updated_at = NOW()
       WHERE id = $4`,
      [WorkflowStatus.REJECTED, userId, reason, workflow.id]
    );
    await db.query('UPDATE documents SET status = $1, updated_at = NOW() WHERE id = $2', [DocumentStatus.REJETE, documentId]);

    await createAuditLog({
      userId,
      action: AuditAction.WORKFLOW_REJECT,
      resourceType: 'document',
      resourceId: documentId,
      ipAddress,
      details: { workflowId: workflow.id, reason },
      success: true,
    });

    await notificationService.create({
      userId: docResult.rows[0].uploaded_by,
      type: NotificationType.WARNING,
      title: 'Document rejete',
      message: `Votre document "${docResult.rows[0].title}" a ete rejete. Motif: ${reason}`,
      preferenceKey: 'docRejectedNotif',
    });

    return workflowService.getOrCreate(documentId);
  },

  addComment: async (
    documentId: string,
    userId: string,
    content: string
  ): Promise<{ id: string; workflowId: string; userId: string; content: string; createdAt: Date }> => {
    const workflow = await workflowService.getOrCreate(documentId);
    const docResult = await db.query<{ uploaded_by: string; title: string }>(
      'SELECT uploaded_by, title FROM documents WHERE id = $1 AND deleted_at IS NULL',
      [documentId]
    );
    if (!docResult.rows[0]) throw AppError.notFound('Document');

    const result = await db.query(
      `INSERT INTO workflow_comments (workflow_id, user_id, content, step)
       VALUES ($1, $2, $3, $4)
       RETURNING id, workflow_id, user_id, content, created_at`,
      [workflow.id, userId, content, workflow.currentStep]
    );

    if (docResult.rows[0].uploaded_by !== userId) {
      await notificationService.create({
        userId: docResult.rows[0].uploaded_by,
        type: NotificationType.INFO,
        title: 'Nouveau commentaire workflow',
        message: `Un commentaire a ete ajoute sur votre document "${docResult.rows[0].title}".`,
        preferenceKey: 'workflowNotif',
      });
    }

    return {
      id: result.rows[0]['id'] as string,
      workflowId: result.rows[0]['workflow_id'] as string,
      userId: result.rows[0]['user_id'] as string,
      content: result.rows[0]['content'] as string,
      createdAt: new Date(result.rows[0]['created_at'] as string),
    };
  },

  listComments: async (
    documentId: string
  ): Promise<Array<{ id: string; workflowId: string; userId: string; content: string; createdAt: Date }>> => {
    const workflow = await workflowService.getOrCreate(documentId);
    const result = await db.query(
      `SELECT id, workflow_id, user_id, content, created_at
       FROM workflow_comments
       WHERE workflow_id = $1
       ORDER BY created_at ASC`,
      [workflow.id]
    );

    return result.rows.map((row) => ({
      id: row['id'] as string,
      workflowId: row['workflow_id'] as string,
      userId: row['user_id'] as string,
      content: row['content'] as string,
      createdAt: new Date(row['created_at'] as string),
    }));
  },
};
