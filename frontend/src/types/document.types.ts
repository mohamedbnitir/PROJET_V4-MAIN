export type DocumentCategory =
  | 'DECISION'
  | 'CIRCULAIRE'
  | 'RAPPORT'
  | 'BUDGET'
  | 'RH'
  | 'CORRESPONDANCE'
  | 'PROJET_PEDAGOGIQUE'
  | 'INSPECTION'
  | 'ARCHIVE'
  | 'AUTRE';

export type ConfidentialityLevel = 'PUBLIC' | 'INTERNE' | 'CONFIDENTIEL' | 'SECRET';

export type DocumentStatus = 'BROUILLON' | 'EN_REVISION' | 'EN_ATTENTE' | 'APPROUVE' | 'REJETE' | 'ARCHIVE';

export interface Document {
  id: string;
  title: string;
  description?: string;
  category: DocumentCategory;
  confidentialityLevel: ConfidentialityLevel;
  status: DocumentStatus;
  aiSummary?: string;
  aiCategory?: string;
  aiReport?: PersistedDocumentAIReport | null;
  uploadedBy: string;
  uploaderName?: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  storageKey: string;
  currentVersion: number;
  tags: string[];
  checksum?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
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

export interface DocumentVersion {
  id: string;
  documentId: string;
  version: string;
  storageKey: string;
  fileHash?: string | null;
  createdBy: string;
  createdAt: string;
}

export interface DocumentShareAccess {
  id: string;
  documentId: string;
  userId: string;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canShare: boolean;
  grantedBy?: string | null;
  expiresAt?: string | null;
  createdAt: string;
}

export interface EffectiveDocumentAccess {
  isOwner: boolean;
  isAdmin: boolean;
  canRead: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canShare: boolean;
}

export interface DocumentUploadInput {
  file: File;
  title: string;
  category: DocumentCategory;
  confidentialityLevel?: ConfidentialityLevel;
  tags?: string;
  description?: string;
}

export interface DocumentUpdateInput {
  title?: string;
  category?: DocumentCategory;
  confidentialityLevel?: ConfidentialityLevel;
  tags?: string[];
  description?: string;
  status?: DocumentStatus;
}

export interface DocumentAIInsightsInput {
  aiSummary?: string | null;
  aiCategory?: string | null;
  aiReport?: PersistedDocumentAIReport | null;
}

export interface DocumentShareInput {
  targetUserId: string;
  canRead?: boolean;
  canUpdate?: boolean;
  canDelete?: boolean;
  canShare?: boolean;
  expiresAt?: string | null;
}

export interface DocumentFilters {
  page?: number;
  limit?: number;
  search?: string;
  category?: DocumentCategory;
  status?: DocumentStatus;
  confidentialityLevel?: ConfidentialityLevel;
  deletedOnly?: boolean;
}
