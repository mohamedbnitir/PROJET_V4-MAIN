// document.routes.ts - routes de gestion des documents

import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { requirePermission, adminOnly } from '../../middlewares/authorize';
import { auditLogger } from '../../middlewares/auditLogger';
import { documentUpload } from '../../middlewares/uploadMiddleware';
import { AuditAction } from '../../shared/enums';
import { Permission } from '../permissions/roles.config';
import * as documentController from './document.controller';

const router = Router();

router.use(authenticate);

router.get('/shared/with-me', requirePermission(Permission.DOC_READ), documentController.listSharedWithMe);
router.get('/:id/share', documentController.listSharedAccess);
router.get('/:id/access', documentController.getAccess);
router.get('/', requirePermission(Permission.DOC_READ), documentController.list);
router.get('/:id/versions', requirePermission(Permission.DOC_READ), documentController.listVersions);
router.get('/:id/download-url', documentController.getDownloadUrl);
router.get('/:id/content', documentController.streamContent);
router.get('/:id', requirePermission(Permission.DOC_READ), documentController.getById);
router.post('/:id/share', documentController.share);
router.delete('/:id/share/:targetUserId', documentController.revokeAccess);
router.post('/:id/restore', documentController.restore);
router.post(
  '/',
  requirePermission(Permission.DOC_UPLOAD),
  documentUpload,
  auditLogger(AuditAction.DOC_UPLOAD, 'document'),
  documentController.upload
);
router.patch(
  '/:id',
  auditLogger(AuditAction.DOC_UPDATE, 'document'),
  documentController.update
);
router.patch(
  '/:id/ai-insights',
  auditLogger(AuditAction.DOC_UPDATE, 'document'),
  documentController.updateAIInsights
);
router.delete(
  '/:id',
  auditLogger(AuditAction.DOC_DELETE, 'document'),
  documentController.remove
);
router.delete('/:id/hard', adminOnly, documentController.hardDelete);

export default router;
