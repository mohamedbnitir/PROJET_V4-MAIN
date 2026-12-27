import { DEMO_DOCUMENTS } from '@/data/demoData';
import type { ApiEnvelope, DocumentStatus, GedDocument } from '@/types';
import { apiClient, normalizeApiError } from './apiClient';

let demoDocuments: GedDocument[] = DEMO_DOCUMENTS.map((d) => ({ ...d, tags: [...d.tags] }));

export function resetDemoDocuments(): void {
  demoDocuments = DEMO_DOCUMENTS.map((d) => ({ ...d, tags: [...d.tags] }));
}

function normalizeDocument(raw: Record<string, unknown>): GedDocument {
  return {
    id: String(raw.id ?? ''),
    title: String(raw.title ?? 'Document sans titre'),
    description: typeof raw.description === 'string' ? raw.description : null,
    category: (raw.category ?? 'AUTRE') as GedDocument['category'],
    confidentialityLevel: (raw.confidentialityLevel ??
      raw.confidentiality_level ??
      'INTERNE') as GedDocument['confidentialityLevel'],
    status: (raw.status ?? 'BROUILLON') as DocumentStatus,
    originalFilename: String(raw.originalFilename ?? raw.original_filename ?? 'document'),
    mimeType: String(raw.mimeType ?? raw.mime_type ?? 'application/octet-stream'),
    fileSize: Number(raw.fileSize ?? raw.file_size ?? 0),
    version: String(raw.version ?? 'v1.0'),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
    aiSummary: typeof (raw.aiSummary ?? raw.ai_summary) === 'string'
      ? String(raw.aiSummary ?? raw.ai_summary)
      : null,
    aiCategory: typeof (raw.aiCategory ?? raw.ai_category) === 'string'
      ? String(raw.aiCategory ?? raw.ai_category)
      : null,
    uploadedBy: String(raw.uploadedBy ?? raw.uploaded_by ?? ''),
    uploaderName: String(raw.uploaderName ?? raw.uploader_name ?? 'Utilisateur'),
    createdAt: String(raw.createdAt ?? raw.created_at ?? new Date().toISOString()),
    updatedAt: String(raw.updatedAt ?? raw.updated_at ?? new Date().toISOString()),
  };
}

export const documentService = {
  async list(isDemo: boolean): Promise<GedDocument[]> {
    if (isDemo) {
      return demoDocuments.map((d) => ({ ...d, tags: [...d.tags] }));
    }

    try {
      const res = await apiClient.get<ApiEnvelope<Record<string, unknown>[]>>('/documents?limit=100');
      return (res.data.data ?? []).map(normalizeDocument);
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async getById(id: string, isDemo: boolean): Promise<GedDocument> {
    if (isDemo) {
      const found = demoDocuments.find((d) => d.id === id);
      if (!found) throw new Error('Document introuvable.');
      return { ...found, tags: [...found.tags] };
    }

    try {
      const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>(`/documents/${id}`);
      if (!res.data.data) throw new Error('Document introuvable.');
      return normalizeDocument(res.data.data);
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async submitForWorkflow(id: string, isDemo: boolean): Promise<GedDocument> {
    if (isDemo) {
      demoDocuments = demoDocuments.map((d) =>
        d.id === id ? { ...d, status: 'EN_ATTENTE', updatedAt: new Date().toISOString() } : d
      );
      return documentService.getById(id, true);
    }

    try {
      await apiClient.post(`/workflow/${id}/submit`);
      return documentService.getById(id, false);
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async approve(id: string, isDemo: boolean): Promise<GedDocument> {
    if (isDemo) {
      demoDocuments = demoDocuments.map((d) =>
        d.id === id ? { ...d, status: 'APPROUVE', updatedAt: new Date().toISOString() } : d
      );
      return documentService.getById(id, true);
    }

    try {
      await apiClient.post(`/workflow/${id}/approve`);
      return documentService.getById(id, false);
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async reject(id: string, reason: string, isDemo: boolean): Promise<GedDocument> {
    if (isDemo) {
      demoDocuments = demoDocuments.map((d) =>
        d.id === id ? { ...d, status: 'REJETE', updatedAt: new Date().toISOString() } : d
      );
      return documentService.getById(id, true);
    }

    try {
      await apiClient.post(`/workflow/${id}/reject`, { reason });
      return documentService.getById(id, false);
    } catch (err) {
      throw normalizeApiError(err);
    }
  },
};
