// document.controller.ts - controleur des documents

import { Request, Response } from 'express';
import { ApiResponse } from '../../shared/ApiResponse';
import { HttpStatus, DocumentCategory, ConfidentialityLevel, DocumentStatus } from '../../shared/enums';
import { documentService } from './document.service';
import type { DocumentAIInsightsUpdate, DocumentUpdate } from './document.model';
import storageService from '../../config/storage';
import { decrypt } from '../../utils/encryption';

const parseQueryInt = (val: unknown, defaultVal: number): number => {
  if (val == null) return defaultVal;
  const n = parseInt(String(val), 10);
  return isNaN(n) ? defaultVal : Math.max(1, n);
};

const tryDecryptStoredFile = (buffer: Buffer): Buffer => {
  try {
    const payload = JSON.parse(buffer.toString('utf8')) as {
      iv?: string;
      encryptedData?: string;
      authTag?: string;
    };

    if (!payload.iv || !payload.encryptedData || !payload.authTag) {
      return buffer;
    }

    const base64 = decrypt({
      iv: payload.iv,
      encryptedData: payload.encryptedData,
      authTag: payload.authTag,
    });

    return Buffer.from(base64, 'base64');
  } catch {
    return buffer;
  }
};

export const list = async (req: Request, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const userRole = req.user!.role;
  const page = parseQueryInt(req.query['page'], 1);
  const limit = Math.min(parseQueryInt(req.query['limit'], 20), 100);
  const filters = {
    category: req.query['category'] as string | undefined,
    status: req.query['status'] as string | undefined,
    confidentialityLevel: req.query['confidentialityLevel'] as string | undefined,
    search: req.query['search'] as string | undefined,
    uploadedBy: req.query['uploadedBy'] as string | undefined,
    deletedOnly: req.query['deletedOnly'] === 'true',
  };

  const { documents, pagination } = await documentService.findAll(page, limit, filters, userId, userRole);
  ApiResponse.paginated(res, documents, { page, limit, total: pagination.total });
};

export const listSharedWithMe = async (req: Request, res: Response): Promise<void> => {
  const documents = await documentService.listSharedWithUser(req.user!.userId);
  ApiResponse.success(res, documents, 'Documents partages');
};

export const listSharedAccess = async (req: Request, res: Response): Promise<void> => {
  const accesses = await documentService.listSharedAccess(req.params['id']!, req.user!.userId, req.user!.role);
  ApiResponse.success(res, accesses, 'Acces partages du document');
};

export const getById = async (req: Request, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const userRole = req.user!.role;
  const doc = await documentService.findById(req.params['id']!, userId, userRole);
  ApiResponse.success(res, doc);
};

export const getAccess = async (req: Request, res: Response): Promise<void> => {
  const access = await documentService.getEffectiveAccess(req.params['id']!, req.user!.userId, req.user!.role);
  ApiResponse.success(res, access, 'Acces effectif au document');
};

export const upload = async (req: Request, res: Response): Promise<void> => {
  const file = req.file;
  if (!file || !file.buffer) {
    ApiResponse.error(res, 'Fichier requis', HttpStatus.BAD_REQUEST);
    return;
  }

  const body = req.body as { title?: string; description?: string; category?: string; confidentialityLevel?: string; tags?: string };
  if (!body.title || !body.category || !body.confidentialityLevel) {
    ApiResponse.error(res, 'title, category et confidentialityLevel requis', HttpStatus.BAD_REQUEST);
    return;
  }

  const category = body.category as DocumentCategory;
  const confidentialityLevel = body.confidentialityLevel as ConfidentialityLevel;
  if (!Object.values(DocumentCategory).includes(category) || !Object.values(ConfidentialityLevel).includes(confidentialityLevel)) {
    ApiResponse.error(res, 'category ou confidentialityLevel invalide', HttpStatus.BAD_REQUEST);
    return;
  }

  const tags = body.tags ? (Array.isArray(body.tags) ? body.tags : JSON.parse(body.tags || '[]')) : [];
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  const doc = await documentService.upload(
    file,
    {
      title: body.title,
      description: body.description ?? null,
      category,
      confidentialityLevel,
      tags,
    },
    req.user!.userId,
    ipAddress
  );
  ApiResponse.created(res, doc);
};

export const update = async (req: Request, res: Response): Promise<void> => {
  const body = req.body as Record<string, unknown>;
  const data: DocumentUpdate = {};
  if (body.title != null) data.title = body.title as string;
  if (body.description !== undefined) data.description = body.description as string | null;
  if (body.category != null) data.category = body.category as DocumentCategory;
  if (body.confidentialityLevel != null) data.confidentialityLevel = body.confidentialityLevel as ConfidentialityLevel;
  if (body.tags != null) data.tags = Array.isArray(body.tags) ? (body.tags as string[]) : [];
  if (body.status != null) data.status = body.status as DocumentStatus;

  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  const doc = await documentService.update(req.params['id']!, data, req.user!.userId, req.user!.role, ipAddress);
  ApiResponse.success(res, doc, 'Document mis a jour');
};

export const updateAIInsights = async (req: Request, res: Response): Promise<void> => {
  const body = req.body as Record<string, unknown>;
  const data: DocumentAIInsightsUpdate = {};

  if (body.aiSummary !== undefined) data.aiSummary = (body.aiSummary as string | null) ?? null;
  if (body.aiCategory !== undefined) data.aiCategory = (body.aiCategory as string | null) ?? null;
  if (body.aiReport !== undefined) data.aiReport = (body.aiReport as DocumentAIInsightsUpdate['aiReport']) ?? null;

  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  const doc = await documentService.updateAIInsights(req.params['id']!, data, req.user!.userId, req.user!.role, ipAddress);
  ApiResponse.success(res, doc, 'Donnees IA du document mises a jour');
};

export const remove = async (req: Request, res: Response): Promise<void> => {
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  await documentService.delete(req.params['id']!, req.user!.userId, req.user!.role, ipAddress);
  ApiResponse.noContent(res);
};

export const restore = async (req: Request, res: Response): Promise<void> => {
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  const doc = await documentService.restore(req.params['id']!, req.user!.userId, req.user!.role, ipAddress);
  ApiResponse.success(res, doc, 'Document restaure');
};

export const hardDelete = async (req: Request, res: Response): Promise<void> => {
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  await documentService.hardDelete(req.params['id']!, req.user!.userId, ipAddress);
  ApiResponse.noContent(res);
};

export const share = async (req: Request, res: Response): Promise<void> => {
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  const { targetUserId, canRead, canUpdate, canDelete, canShare, expiresAt } = req.body as {
    targetUserId?: string;
    canRead?: boolean;
    canUpdate?: boolean;
    canDelete?: boolean;
    canShare?: boolean;
    expiresAt?: string | null;
  };

  if (!targetUserId) {
    ApiResponse.error(res, 'targetUserId requis', HttpStatus.BAD_REQUEST);
    return;
  }

  const access = await documentService.share(
    req.params['id']!,
    { targetUserId, canRead, canUpdate, canDelete, canShare, expiresAt },
    req.user!.userId,
    req.user!.role,
    ipAddress
  );
  ApiResponse.success(res, access, 'Document partage');
};

export const revokeAccess = async (req: Request, res: Response): Promise<void> => {
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  await documentService.revokeAccess(
    req.params['id']!,
    req.params['targetUserId']!,
    req.user!.userId,
    req.user!.role,
    ipAddress
  );
  ApiResponse.noContent(res);
};

export const listVersions = async (req: Request, res: Response): Promise<void> => {
  const { versionService } = await import('./version.service');
  await documentService.findById(req.params['id']!, req.user!.userId, req.user!.role);
  const versions = await versionService.findByDocumentId(req.params['id']!);
  ApiResponse.success(res, versions, 'Versions du document');
};

export const getDownloadUrl = async (req: Request, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const userRole = req.user!.role;
  await documentService.findById(req.params['id']!, userId, userRole);

  const host = req.get('host');
  const protocol = req.protocol;
  const baseUrl = req.baseUrl;
  const disposition = req.query['disposition'] === 'inline' ? 'inline' : 'attachment';
  const url = host
    ? `${protocol}://${host}${baseUrl}/${req.params['id']!}/content?disposition=${disposition}`
    : `${baseUrl}/${req.params['id']!}/content?disposition=${disposition}`;

  ApiResponse.success(res, { url }, 'URL de telechargement generee');
};

export const streamContent = async (req: Request, res: Response): Promise<void> => {
  const userId = req.user!.userId;
  const userRole = req.user!.role;
  const doc = await documentService.findById(req.params['id']!, userId, userRole);
  const storedBuffer = await storageService.downloadFile(doc.storageKey);
  const fileBuffer = tryDecryptStoredFile(storedBuffer);
  const disposition = req.query['disposition'] === 'inline' ? 'inline' : 'attachment';

  res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
  res.setHeader('Content-Length', fileBuffer.length.toString());
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${encodeURIComponent(doc.originalFilename || `${doc.title}.bin`)}"`
  );

  res.status(HttpStatus.OK).send(fileBuffer);
};
