import api, { type ApiResponse } from './api';
import type { User, UserFilters, UserMfaSetup } from '@/types/user.types';
import type { Document, DocumentStatus, ConfidentialityLevel } from '@/types/document.types';
import type { UserRole, UserStatus } from '@/types/auth.types';
import { buildQueryString } from '@/utils/helpers';
import { buildDocumentAIAnalytics } from '@/utils/documentAIAnalytics';
import { buildDocumentQualityAnalytics } from '@/utils/documentQualityAnalytics';

export interface DashboardStats {
  totalDocuments: number;
  pendingWorkflows: number;
  totalUsers: number;
  documentsThisMonth: number;
  aiEnrichedDocuments: number;
  aiAppliedDocuments: number;
  aiReviewDocuments: number;
  aiReviewToEnrichDocuments: number;
  aiAppliedIndexedDocuments: number;
  pendingWorkflowAIReviewDocuments: number;
  pendingWorkflowAIAppliedDocuments: number;
  aiSummarizedDocuments: number;
  aiCategorizedDocuments: number;
  sensitivePendingDocuments: number;
  secretPendingDocuments: number;
  sensitiveRejectedDocuments: number;
  describedDocuments: number;
  taggedDocuments: number;
  versionedDocuments: number;
  indexedDocuments: number;
  documentsToEnrich: number;
  byRole: { label: string; value: number }[];
  byUserStatus: { label: string; value: number }[];
  byMfaStatus: { label: string; value: number }[];
  byCategory: { label: string; value: number }[];
  byStatus: { label: string; value: number }[];
  byConfidentiality: { label: string; value: number }[];
  byUploader: { label: string; value: number }[];
  monthly: { label: string; value: number }[];
}

const MAX_DOCUMENTS_FOR_ANALYTICS = 500;
const ANALYTICS_BATCH_SIZE = 100;
const MAX_USERS_FOR_ANALYTICS = 300;

const MONTH_LABELS = ['Jan', 'Fev', 'Mar', 'Avr', 'Mai', 'Jun', 'Jul', 'Aou', 'Sep', 'Oct', 'Nov', 'Dec'];

async function fetchDocumentsPage(page: number, limit: number, extraQuery = '') {
  const suffix = extraQuery ? `&${extraQuery}` : '';
  const response = await api.get<ApiResponse<Document[]>>(`/documents?page=${page}&limit=${limit}${suffix}`);

  return {
    data: response.data.data ?? [],
    total: response.data.meta?.total ?? 0,
  };
}

async function fetchAllDocumentsForAnalytics(): Promise<{ documents: Document[]; total: number }> {
  const first = await fetchDocumentsPage(1, ANALYTICS_BATCH_SIZE);
  const cappedTotal = Math.min(first.total, MAX_DOCUMENTS_FOR_ANALYTICS);
  const documents = [...first.data];
  const totalPages = Math.ceil(cappedTotal / ANALYTICS_BATCH_SIZE);

  if (totalPages <= 1) {
    return { documents: documents.slice(0, cappedTotal), total: first.total };
  }

  const pageRequests: Promise<{ data: Document[]; total: number }>[] = [];
  for (let page = 2; page <= totalPages; page += 1) {
    pageRequests.push(fetchDocumentsPage(page, ANALYTICS_BATCH_SIZE));
  }

  const pages = await Promise.all(pageRequests);
  for (const page of pages) {
    documents.push(...page.data);
  }

  return { documents: documents.slice(0, cappedTotal), total: first.total };
}

async function fetchUsersPage(page: number, limit: number) {
  const response = await api.get<ApiResponse<User[]>>(`/users?page=${page}&limit=${limit}`);

  return {
    data: response.data.data ?? [],
    total: response.data.meta?.total ?? 0,
  };
}

async function fetchAllUsersForAnalytics(): Promise<{ users: User[]; total: number }> {
  const first = await fetchUsersPage(1, ANALYTICS_BATCH_SIZE);
  const cappedTotal = Math.min(first.total, MAX_USERS_FOR_ANALYTICS);
  const users = [...first.data];
  const totalPages = Math.ceil(cappedTotal / ANALYTICS_BATCH_SIZE);

  if (totalPages <= 1) {
    return { users: users.slice(0, cappedTotal), total: first.total };
  }

  const pageRequests: Promise<{ data: User[]; total: number }>[] = [];
  for (let page = 2; page <= totalPages; page += 1) {
    pageRequests.push(fetchUsersPage(page, ANALYTICS_BATCH_SIZE));
  }

  const pages = await Promise.all(pageRequests);
  for (const page of pages) {
    users.push(...page.data);
  }

  return { users: users.slice(0, cappedTotal), total: first.total };
}

function countCurrentMonth(documents: Document[]): number {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  return documents.filter((doc) => {
    const createdAt = new Date(doc.createdAt);
    return createdAt.getFullYear() === year && createdAt.getMonth() === month;
  }).length;
}

function buildDistribution<T extends string>(items: T[]): { label: string; value: number }[] {
  const counts = new Map<string, number>();

  for (const item of items) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}

function buildMonthlySeries(documents: Document[]): { label: string; value: number }[] {
  const buckets: { key: string; label: string; value: number }[] = [];
  const now = new Date();

  for (let offset = 5; offset >= 0; offset -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const key = `${date.getFullYear()}-${date.getMonth()}`;
    buckets.push({
      key,
      label: `${MONTH_LABELS[date.getMonth()]} ${String(date.getFullYear()).slice(-2)}`,
      value: 0,
    });
  }

  for (const doc of documents) {
    const createdAt = new Date(doc.createdAt);
    const key = `${createdAt.getFullYear()}-${createdAt.getMonth()}`;
    const bucket = buckets.find((item) => item.key === key);
    if (bucket) {
      bucket.value += 1;
    }
  }

  return buckets.map(({ label, value }) => ({ label, value }));
}

export const reportService = {
  getDashboardStats: async (): Promise<DashboardStats | null> => {
    try {
      const [documentsPayload, usersAnalytics, usersRes, activeUsersRes, pendingDocsRes] = await Promise.all([
        fetchAllDocumentsForAnalytics(),
        fetchAllUsersForAnalytics(),
        api.get<ApiResponse<User[]>>('/users?page=1&limit=1'),
        api.get<ApiResponse<User[]>>('/users?page=1&limit=1&status=ACTIVE'),
        api.get<ApiResponse<Document[]>>('/documents?page=1&limit=1&status=EN_ATTENTE'),
      ]);

      const documents = documentsPayload.documents;
      const users = usersAnalytics.users;
      const totalDocuments = documentsPayload.total;
      const totalUsers = activeUsersRes.data.meta?.total ?? usersRes.data.meta?.total ?? usersAnalytics.total ?? 0;
      const pendingWorkflows = pendingDocsRes.data.meta?.total ?? 0;
      const aiAnalytics = buildDocumentAIAnalytics(documents);
      const qualityAnalytics = buildDocumentQualityAnalytics(documents);

      return {
        totalDocuments,
        totalUsers,
        pendingWorkflows,
        documentsThisMonth: countCurrentMonth(documents),
        aiEnrichedDocuments: aiAnalytics.enriched,
        aiAppliedDocuments: aiAnalytics.applied,
        aiReviewDocuments: aiAnalytics.review,
        aiReviewToEnrichDocuments: aiAnalytics.reviewToEnrich,
        aiAppliedIndexedDocuments: aiAnalytics.appliedIndexed,
        pendingWorkflowAIReviewDocuments: aiAnalytics.pendingReview,
        pendingWorkflowAIAppliedDocuments: aiAnalytics.pendingApplied,
        aiSummarizedDocuments: aiAnalytics.summarized,
        aiCategorizedDocuments: aiAnalytics.categorized,
        sensitivePendingDocuments: documents.filter(
          (doc) => doc.status === 'EN_ATTENTE' && doc.confidentialityLevel === 'CONFIDENTIEL'
        ).length,
        secretPendingDocuments: documents.filter(
          (doc) => doc.status === 'EN_ATTENTE' && doc.confidentialityLevel === 'SECRET'
        ).length,
        sensitiveRejectedDocuments: documents.filter(
          (doc) => doc.status === 'REJETE' && (doc.confidentialityLevel === 'CONFIDENTIEL' || doc.confidentialityLevel === 'SECRET')
        ).length,
        describedDocuments: qualityAnalytics.counts.described,
        taggedDocuments: qualityAnalytics.counts.tagged,
        versionedDocuments: qualityAnalytics.counts.versioned,
        indexedDocuments: qualityAnalytics.counts.indexed,
        documentsToEnrich: qualityAnalytics.counts['to-enrich'],
        byRole: buildDistribution(users.map((user) => user.role as UserRole)),
        byUserStatus: buildDistribution(users.map((user) => user.status as UserStatus)),
        byMfaStatus: buildDistribution(users.map((user) => (user.mfaEnabled ? 'ENABLED' : 'DISABLED'))),
        byCategory: buildDistribution(documents.map((doc) => doc.category)),
        byStatus: buildDistribution(documents.map((doc) => doc.status as DocumentStatus)),
        byConfidentiality: buildDistribution(documents.map((doc) => doc.confidentialityLevel as ConfidentialityLevel)),
        byUploader: buildDistribution(documents.map((doc) => doc.uploaderName?.trim() || doc.uploadedBy || 'Utilisateur inconnu')),
        monthly: buildMonthlySeries(documents),
      };
    } catch {
      return null;
    }
  },

  getUsers: (filters: UserFilters = {}) =>
    api.get<ApiResponse<User[]>>(`/users${buildQueryString(filters)}`).then((r) => ({
      data: r.data.data ?? [],
      total: r.data.meta?.total ?? 0,
    })),

  createUser: (data: { email: string; password: string; role: string; firstName?: string; lastName?: string }) =>
    api.post<ApiResponse<User>>('/admin/users', data).then((r) => r.data.data!),

  updateUser: (id: string, data: Record<string, unknown>) =>
      api.patch<ApiResponse<User>>(`/users/${id}`, data).then((r) => r.data.data!),

  setupUserMFA: (id: string) =>
    api.post<ApiResponse<UserMfaSetup>>(`/users/${id}/mfa/setup`).then((r) => r.data.data!),

  disableUserMFA: (id: string) =>
    api.delete<ApiResponse<User>>(`/users/${id}/mfa`).then((r) => r.data.data!),

  suspendUser: (id: string) =>
      api.patch<ApiResponse<User>>(`/users/${id}/suspend`).then((r) => r.data.data!),

  activateUser: (id: string) =>
    api.patch<ApiResponse<User>>(`/users/${id}/activate`).then((r) => r.data.data!),

  deleteUser: (id: string) =>
    api.delete(`/users/${id}`),
};
