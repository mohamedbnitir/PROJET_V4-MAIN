import api, { type ApiResponse } from './api';
import type { AxiosProgressEvent } from 'axios';
import type {
  Document,
  DocumentVersion,
  DocumentFilters,
  DocumentUpdateInput,
  DocumentAIInsightsInput,
  DocumentShareAccess,
  DocumentShareInput,
  EffectiveDocumentAccess,
} from '@/types/document.types';
import { buildQueryString } from '@/utils/helpers';
import { API_URL } from '@/utils/constants';

type DocumentApiModel = {
  id: string;
  title: string;
  description?: string | null;
  category: Document['category'];
  confidentialityLevel?: Document['confidentialityLevel'];
  confidentiality_level?: Document['confidentialityLevel'];
  status: Document['status'];
  uploadedBy?: string;
  uploaded_by?: string;
  uploaderName?: string;
  uploader_name?: string;
  fileName?: string;
  originalFilename?: string;
  original_filename?: string;
  fileSize?: number;
  file_size?: number;
  mimeType?: string;
  mime_type?: string;
  storageKey?: string;
  storage_key?: string;
  currentVersion?: number | string;
  version?: string;
  tags?: string[];
  checksum?: string;
  fileHash?: string;
  file_hash?: string;
  createdAt?: string;
  created_at?: string;
  updatedAt?: string;
  updated_at?: string;
  deletedAt?: string | null;
  deleted_at?: string | null;
  aiSummary?: string | null;
  ai_summary?: string | null;
  aiCategory?: string | null;
  ai_category?: string | null;
  aiReport?: Document['aiReport'];
  ai_report?: Document['aiReport'];
};

function normalizeVersionNumber(value?: number | string, fallback = 1): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.match(/(\d+)(?:\.(\d+))?/);
    if (match) return Number(match[1]);
  }
  return fallback;
}

function normalizeDocument(input: DocumentApiModel): Document {
  return {
    id: input.id,
    title: input.title,
    description: input.description ?? undefined,
    category: input.category,
    confidentialityLevel: input.confidentialityLevel ?? input.confidentiality_level ?? 'INTERNE',
    status: input.status,
    aiSummary: input.aiSummary ?? input.ai_summary ?? undefined,
    aiCategory: input.aiCategory ?? input.ai_category ?? undefined,
    aiReport: input.aiReport ?? input.ai_report ?? null,
    uploadedBy: input.uploadedBy ?? input.uploaded_by ?? '',
    uploaderName: input.uploaderName ?? input.uploader_name,
    fileName: input.fileName ?? input.originalFilename ?? input.original_filename ?? 'document',
    fileSize: input.fileSize ?? input.file_size ?? 0,
    mimeType: input.mimeType ?? input.mime_type ?? 'application/octet-stream',
    storageKey: input.storageKey ?? input.storage_key ?? '',
    currentVersion: normalizeVersionNumber(input.currentVersion ?? input.version),
    tags: input.tags ?? [],
    checksum: input.checksum ?? input.fileHash ?? input.file_hash,
    createdAt: input.createdAt ?? input.created_at ?? new Date().toISOString(),
    updatedAt: input.updatedAt ?? input.updated_at ?? new Date().toISOString(),
    deletedAt: input.deletedAt ?? input.deleted_at ?? null,
  };
}

function extractFilename(contentDisposition?: string | null): string | null {
  if (!contentDisposition) return null;

  const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1]);
    } catch {
      return utf8Match[1];
    }
  }

  const standardMatch = contentDisposition.match(/filename="([^"]+)"/i) ?? contentDisposition.match(/filename=([^;]+)/i);
  return standardMatch?.[1]?.trim() ?? null;
}

export const documentService = {
  buildContentUrl: (id: string, disposition: 'inline' | 'attachment' = 'attachment') =>
    `${API_URL}/documents/${id}/content?disposition=${disposition}`,

  getContentFile: async (id: string, disposition: 'inline' | 'attachment' = 'attachment') => {
    const response = await api.get(documentService.buildContentUrl(id, disposition), {
      responseType: 'blob',
    });

    return {
      blob: response.data as Blob,
      filename: extractFilename(response.headers['content-disposition']) ?? null,
      contentType: response.headers['content-type'] ?? null,
    };
  },

  list: (filters: DocumentFilters = {}) =>
    api.get<ApiResponse<DocumentApiModel[]>>(`/documents${buildQueryString(filters)}`).then((r) => ({
      data: (r.data.data ?? []).map(normalizeDocument),
      total: r.data.meta?.total ?? 0,
    })),

  getById: (id: string) =>
    api.get<ApiResponse<DocumentApiModel>>(`/documents/${id}`).then((r) => normalizeDocument(r.data.data!)),

  getAccess: (id: string) =>
    api.get<ApiResponse<EffectiveDocumentAccess>>(`/documents/${id}/access`).then((r) => r.data.data!),

  upload: (
    formData: FormData,
    options?: {
      signal?: AbortSignal;
      onUploadProgress?: (event: AxiosProgressEvent) => void;
    }
  ) =>
    api.post<ApiResponse<DocumentApiModel>>('/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120_000,
      signal: options?.signal,
      onUploadProgress: options?.onUploadProgress,
    }).then((r) => normalizeDocument(r.data.data!)),

  update: (id: string, data: DocumentUpdateInput) =>
    api.patch<ApiResponse<DocumentApiModel>>(`/documents/${id}`, data).then((r) => normalizeDocument(r.data.data!)),

  updateAIInsights: (id: string, data: DocumentAIInsightsInput) =>
    api.patch<ApiResponse<DocumentApiModel>>(`/documents/${id}/ai-insights`, data).then((r) => normalizeDocument(r.data.data!)),

  remove: (id: string) =>
    api.delete(`/documents/${id}`),

  restore: (id: string) =>
    api.post<ApiResponse<DocumentApiModel>>(`/documents/${id}/restore`).then((r) => normalizeDocument(r.data.data!)),

  hardDelete: (id: string) =>
    api.delete(`/documents/${id}/hard`),

  getVersions: (id: string) =>
    api.get<ApiResponse<DocumentVersion[]>>(`/documents/${id}/versions`).then((r) => r.data.data ?? []),

  getDownloadUrl: async (id: string) => documentService.buildContentUrl(id, 'attachment'),

  share: (id: string, data: DocumentShareInput) =>
    api.post<ApiResponse<DocumentShareAccess>>(`/documents/${id}/share`, data).then((r) => r.data.data!),

  listSharedAccess: (id: string) =>
    api.get<ApiResponse<DocumentShareAccess[]>>(`/documents/${id}/share`).then((r) => r.data.data ?? []),

  revokeAccess: (id: string, targetUserId: string) =>
    api.delete(`/documents/${id}/share/${targetUserId}`),

  listSharedWithMe: () =>
    api.get<ApiResponse<DocumentApiModel[]>>('/documents/shared/with-me').then((r) => (r.data.data ?? []).map(normalizeDocument)),
};
