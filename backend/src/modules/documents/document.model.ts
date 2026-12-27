// document.model.ts - modèle de document

import { DocumentCategory, ConfidentialityLevel, DocumentStatus } from '../../shared/enums';

// ─────────────────────────────────────────────
// Interfaces
// ─────────────────────────────────────────────

export interface Document {
  id: string;
  title: string;
  description: string | null;
  category: DocumentCategory;
  confidentialityLevel: ConfidentialityLevel;
  status: DocumentStatus;
  storageKey: string;
  originalFilename: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  version: string;
  tags: string[];
  aiSummary: string | null;
  aiCategory: string | null;
  aiReport?: PersistedDocumentAIReport | null;
  uploadedBy: string;
  uploaderName?: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface DocumentCreate {
  title: string;
  description?: string | null;
  category: DocumentCategory;
  confidentialityLevel: ConfidentialityLevel;
  storageKey?: string;
  originalFilename?: string;
  mimeType?: string;
  fileSize?: number;
  fileHash?: string;
  tags?: string[];
}

export interface DocumentUpdate {
  title?: string;
  description?: string | null;
  category?: DocumentCategory;
  confidentialityLevel?: ConfidentialityLevel;
  tags?: string[];
  status?: DocumentStatus;
}

export interface DocumentAIInsightsUpdate {
  aiSummary?: string | null;
  aiCategory?: string | null;
  aiReport?: PersistedDocumentAIReport | null;
}

export interface PersistedDocumentAIReport {
  documentId: string;
  documentTitle?: string;
  generatedAt: string;
  inputText: string;
  reportText: string;
  classification: {
    category: string;
    confidence: number;
    scores: Record<string, number>;
  } | null;
  summary: {
    summary: string;
    summaryLength: number;
    originalLength: number;
    compressionRatio: number;
  } | null;
  extraction: {
    entities: { text: string; label: string; start: number; end: number }[];
    entityCount: number;
  } | null;
}

export interface SharedDocumentAccess {
  id: string;
  documentId: string;
  userId: string;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canShare: boolean;
  grantedBy: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface EffectiveDocumentAccess {
  isOwner: boolean;
  isAdmin: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canShare: boolean;
}

// ─────────────────────────────────────────────
// Mapping BDD → Document
// ─────────────────────────────────────────────

export function mapRowToDocument(row: Record<string, unknown>): Document {
  const firstName = (row['first_name'] as string | null) ?? null;
  const lastName = (row['last_name'] as string | null) ?? null;
  const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
  const uploaderName = (row['uploader_name'] as string | null) ?? (fullName || null);

  return {
    id: row['id'] as string,
    title: row['title'] as string,
    description: (row['description'] as string | null) ?? null,
    category: row['category'] as DocumentCategory,
    confidentialityLevel: row['confidentiality_level'] as ConfidentialityLevel,
    status: row['status'] as DocumentStatus,
    storageKey: row['storage_key'] as string,
    originalFilename: row['original_filename'] as string,
    mimeType: row['mime_type'] as string,
    fileSize: Number(row['file_size']),
    fileHash: row['file_hash'] as string,
    version: (row['version'] as string) ?? 'v1.0',
    tags: Array.isArray(row['tags']) ? (row['tags'] as string[]) : JSON.parse((row['tags'] as string) ?? '[]'),
    aiSummary: (row['ai_summary'] as string | null) ?? null,
    aiCategory: (row['ai_category'] as string | null) ?? null,
    uploadedBy: row['uploaded_by'] as string,
    uploaderName,
    createdAt: new Date(row['created_at'] as string),
    updatedAt: new Date(row['updated_at'] as string),
    deletedAt: row['deleted_at'] ? new Date(row['deleted_at'] as string) : null,
  };
}

export function mapRowToSharedAccess(row: Record<string, unknown>): SharedDocumentAccess {
  return {
    id: row['id'] as string,
    documentId: row['document_id'] as string,
    userId: row['user_id'] as string,
    canRead: Boolean(row['can_read']),
    canUpdate: Boolean(row['can_update']),
    canDelete: Boolean(row['can_delete']),
    canShare: Boolean(row['can_share']),
    grantedBy: (row['granted_by'] as string | null) ?? null,
    expiresAt: row['expires_at'] ? new Date(row['expires_at'] as string) : null,
    createdAt: new Date(row['created_at'] as string),
  };
}
