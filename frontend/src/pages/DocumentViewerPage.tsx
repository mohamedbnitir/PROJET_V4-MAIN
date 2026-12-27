import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Trash2, GitBranch, FileText, ShieldCheck, Clock3, Share2, Sparkles, Search, X, Pencil, MessageSquareMore, RotateCcw, Link as LinkIcon, Tag } from 'lucide-react';
import toast from 'react-hot-toast';

import { Spinner } from '@/components/common/Spinner';
import { Modal } from '@/components/common/Modal';
import { DocumentViewer } from '@/components/documents/DocumentViewer';
import { TagInput } from '@/components/documents/TagInput';
import { VersionHistory } from '@/components/documents/VersionHistory';
import { documentService } from '@/services/documentService';
import { workflowService } from '@/services/workflowService';
import { reportService } from '@/services/reportService';
import { auditService } from '@/services/auditService';
import { usePermissions } from '@/hooks/usePermissions';
import type { ConfidentialityLevel, Document, DocumentCategory, DocumentShareAccess, DocumentUpdateInput, EffectiveDocumentAccess, PersistedDocumentAIReport } from '@/types/document.types';
import type { User } from '@/types/user.types';
import type { WorkflowComment, WorkflowInstance } from '@/types/workflow.types';
import type { AuditLog } from '@/types/audit.types';
import { cn } from '@/utils/helpers';
import { STATUS_LABELS, CONFIDENTIALITY_LABELS, CATEGORY_LABELS, WORKFLOW_STATUS_LABELS, WORKFLOW_STEP_LABELS } from '@/utils/constants';
import { formatDateTime, formatRelative } from '@/utils/formatters';
import { clearStoredDocumentAIReport, getStoredDocumentAIReport, type StoredDocumentAIReport } from '@/utils/aiDocumentReport';
import { getWorkflowAISignal, isAIApplied, needsAIReview } from '@/utils/documentAI';
import { formatAIAuditTitle, isAIAuditLog, summarizeAIAuditDetails } from '@/utils/auditAI';

type TabKey = 'details' | 'versions' | 'activity';
type ActivityFilter = 'all' | 'audit' | 'workflow';
type ActivitySort = 'newest' | 'oldest';
type ActivityRange = 'all' | '1d' | '7d' | '30d';
type AISelectionKey = 'title' | 'category' | 'confidentiality' | 'description' | 'tags';

type SharePermissionsState = {
  canRead: true;
  canUpdate: boolean;
  canDelete: boolean;
  canShare: boolean;
};

type AISelectionState = Record<AISelectionKey, boolean>;
type EffectiveAIReport = StoredDocumentAIReport | PersistedDocumentAIReport;

type DocumentActivityItem =
  | {
      id: string;
      kind: 'audit';
      title: string;
      description: string;
      at: string;
      success?: boolean;
      details?: Record<string, unknown>;
    }
  | {
      id: string;
      kind: 'comment';
      title: string;
      description: string;
      at: string;
    };

const DEFAULT_SHARE_PERMISSIONS: SharePermissionsState = {
  canRead: true,
  canUpdate: false,
  canDelete: false,
  canShare: false,
};

const DEFAULT_AI_SELECTION: AISelectionState = {
  title: false,
  category: false,
  confidentiality: false,
  description: false,
  tags: false,
};

const CATEGORY_OPTIONS = Object.entries(CATEGORY_LABELS) as [DocumentCategory, string][];
const CONFIDENTIALITY_OPTIONS = Object.entries(CONFIDENTIALITY_LABELS) as [ConfidentialityLevel, string][];

function createMetadataForm(document: Document): DocumentUpdateInput {
  return {
    title: document.title,
    description: document.description ?? '',
    category: document.category,
    confidentialityLevel: document.confidentialityLevel,
    tags: document.tags,
  };
}

function toDateTimeLocalValue(value?: string | null): string {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const pad = (input: number) => String(input).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function addDaysToLocalDateTime(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateTimeLocalValue(date.toISOString());
}

function isPastLocalDateTime(value: string): boolean {
  if (!value) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  return date.getTime() <= Date.now();
}

function getExpirationState(expiresAt?: string | null): 'none' | 'soon' | 'expired' | 'scheduled' {
  if (!expiresAt) return 'none';

  const expiry = new Date(expiresAt).getTime();
  if (Number.isNaN(expiry)) return 'scheduled';

  const remaining = expiry - Date.now();
  if (remaining <= 0) return 'expired';
  if (remaining <= 1000 * 60 * 60 * 24 * 3) return 'soon';
  return 'scheduled';
}

function normalizeAIMetadataValue(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function inferCategoryFromAI(category?: string | null): DocumentCategory | null {
  if (!category) return null;

  const normalized = normalizeAIMetadataValue(category);

  if (normalized.includes('decision')) return 'DECISION';
  if (normalized.includes('circulaire')) return 'CIRCULAIRE';
  if (normalized.includes('rapport')) return 'RAPPORT';
  if (normalized.includes('budget') || normalized.includes('finance') || normalized.includes('comptable')) return 'BUDGET';
  if (normalized === 'rh' || normalized.includes('ressource humaine') || normalized.includes('recrutement')) return 'RH';
  if (normalized.includes('correspondance') || normalized.includes('courrier') || normalized.includes('lettre')) return 'CORRESPONDANCE';
  if (normalized.includes('pedagog')) return 'PROJET_PEDAGOGIQUE';
  if (normalized.includes('inspection')) return 'INSPECTION';
  if (normalized.includes('archive')) return 'ARCHIVE';
  if (normalized.includes('autre')) return 'AUTRE';

  return null;
}

function inferConfidentialityFromAI(reportText: string): ConfidentialityLevel | null {
  const normalized = normalizeAIMetadataValue(reportText);

  if (normalized.includes(' secret')) return 'SECRET';
  if (normalized.includes('confidentiel')) return 'CONFIDENTIEL';
  if (normalized.includes('interne')) return 'INTERNE';
  if (normalized.includes('public')) return 'PUBLIC';

  return null;
}

function inferTagsFromAIReport(report: EffectiveAIReport): string[] {
  const entityTags =
    report.extraction?.entities
      .map((entity) => entity.text.trim())
      .filter(Boolean)
      .filter((value, index, array) => array.findIndex((item) => item.toLowerCase() === value.toLowerCase()) === index) ?? [];

  return entityTags.slice(0, 8);
}

function inferTitleFromAI(report: EffectiveAIReport, currentTitle?: string): string | null {
  const summaryText = report.summary?.summary?.trim() ?? '';
  const classification = report.classification?.category?.trim() ?? '';

  if (!summaryText && !classification) return null;

  const firstSentence = summaryText
    ? summaryText.split(/[.!?]/)[0]?.trim() ?? ''
    : '';

  let candidate = firstSentence || classification;
  candidate = candidate.replace(/\s+/g, ' ').trim();

  if (!candidate) return null;

  if (currentTitle && normalizeAIMetadataValue(candidate) === normalizeAIMetadataValue(currentTitle)) {
    return currentTitle;
  }

  if (candidate.length > 90) {
    candidate = `${candidate.slice(0, 87).trim()}...`;
  }

  return candidate;
}

function buildAISuggestedMetadata(
  report: EffectiveAIReport,
  current: DocumentUpdateInput,
  tagOverride?: string[]
): DocumentUpdateInput {
  const suggestedTitle = inferTitleFromAI(report, current.title);
  const suggestedCategory = inferCategoryFromAI(report.classification?.category);
  const suggestedConfidentiality = inferConfidentialityFromAI(report.reportText);
  const suggestedTags = tagOverride ?? inferTagsFromAIReport(report);
  const suggestedSummary = report.summary?.summary ?? '';

  const mergedTags = [...(current.tags ?? [])];
  suggestedTags.forEach((tag) => {
    if (!mergedTags.some((existingTag) => existingTag.toLowerCase() === tag.toLowerCase())) {
      mergedTags.push(tag);
    }
  });

  return {
    ...current,
    title: suggestedTitle ?? current.title,
    category: suggestedCategory ?? current.category,
    confidentialityLevel: suggestedConfidentiality ?? current.confidentialityLevel,
    description: current.description?.trim() ? current.description : suggestedSummary,
    tags: mergedTags,
  };
}

async function getWorkflowContext(documentId: string) {
  const workflowValue = await workflowService.getStatus(documentId);
  const comments = await workflowService.listComments(documentId).catch(() => []);
  return { workflowValue, comments };
}

async function getAuditContext(documentId: string) {
  const result = await auditService.list({ page: 1, limit: 6, resourceType: 'DOCUMENT', resourceId: documentId });
  return result.data;
}

export function DocumentViewerPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canDelete, canApproveWorkflow, canViewAudit } = usePermissions();

  const [doc, setDoc] = useState<Document | null>(null);
  const [access, setAccess] = useState<EffectiveDocumentAccess | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showHardDeleteModal, setShowHardDeleteModal] = useState(false);
  const [showResetAIModal, setShowResetAIModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const initialTab = searchParams.get('tab');
  const initialActivityFilter = searchParams.get('activityFilter');
  const initialActivityQuery = searchParams.get('activityQuery') ?? '';
  const initialActivitySort = searchParams.get('activitySort');
  const initialActivityFailuresOnly = searchParams.get('activityFailuresOnly') === 'true';
  const initialActivityItem = searchParams.get('activityItem') ?? '';
  const initialActivityFocusedOnly = searchParams.get('activityFocusedOnly') === 'true';
  const initialActivityRange = searchParams.get('activityRange');
  const hasInitialActivityContext =
    Boolean(initialActivityFilter) ||
    Boolean(initialActivityQuery) ||
    Boolean(initialActivitySort) ||
    initialActivityFailuresOnly ||
    Boolean(initialActivityItem) ||
    initialActivityFocusedOnly ||
    initialActivityRange === '1d' ||
    initialActivityRange === '7d' ||
    initialActivityRange === '30d';
  const [activeTab, setActiveTab] = useState<TabKey>(
    initialTab === 'versions' || initialTab === 'activity'
      ? initialTab
      : hasInitialActivityContext
        ? 'activity'
        : 'details'
  );
  const [isRefreshingContext, setIsRefreshingContext] = useState(false);
  const [metadataForm, setMetadataForm] = useState<DocumentUpdateInput | null>(null);
  const [isSavingMetadata, setIsSavingMetadata] = useState(false);
  const [workflow, setWorkflow] = useState<WorkflowInstance | null>(null);
  const [workflowComments, setWorkflowComments] = useState<WorkflowComment[]>([]);
  const [isLoadingWorkflow, setIsLoadingWorkflow] = useState(false);
  const [workflowComment, setWorkflowComment] = useState('');
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [isSubmittingWorkflowAction, setIsSubmittingWorkflowAction] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [storedAIReport, setStoredAIReport] = useState<StoredDocumentAIReport | null>(null);
  const [aiSelection, setAISelection] = useState<AISelectionState>(DEFAULT_AI_SELECTION);
  const [selectedAITags, setSelectedAITags] = useState<string[]>([]);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>(
    initialActivityFilter === 'audit' || initialActivityFilter === 'workflow' ? initialActivityFilter : 'all'
  );
  const [activitySearch, setActivitySearch] = useState(initialActivityQuery);
  const [activitySort, setActivitySort] = useState<ActivitySort>(initialActivitySort === 'oldest' ? 'oldest' : 'newest');
  const [activityFailuresOnly, setActivityFailuresOnly] = useState(initialActivityFailuresOnly);
  const [activityRange, setActivityRange] = useState<ActivityRange>(
    initialActivityRange === '1d' || initialActivityRange === '7d' || initialActivityRange === '30d'
      ? initialActivityRange
      : 'all'
  );
  const [selectedActivityItemId, setSelectedActivityItemId] = useState(initialActivityItem);
  const [activityFocusedOnly, setActivityFocusedOnly] = useState(initialActivityFocusedOnly);
  const [expandedActivityIds, setExpandedActivityIds] = useState<string[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [sharedAccesses, setSharedAccesses] = useState<DocumentShareAccess[]>([]);
  const [targetUserId, setTargetUserId] = useState('');
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState('');
  const [shareExpiresAt, setShareExpiresAt] = useState('');
  const [sharePermissions, setSharePermissions] = useState<SharePermissionsState>(DEFAULT_SHARE_PERMISSIONS);
  const [isSharing, setIsSharing] = useState(false);
  const [isLoadingShares, setIsLoadingShares] = useState(false);

  useEffect(() => {
    if (!id) return;

    let alive = true;
    setIsLoading(true);

    Promise.all([documentService.getById(id), documentService.getAccess(id)])
      .then(([documentValue, effectiveAccess]) => {
        if (!alive) return;
        setDoc(documentValue);
        setAccess(effectiveAccess);
        setMetadataForm(createMetadataForm(documentValue));
      })
      .catch(() => {
        toast.error('Document introuvable');
        navigate('/documents');
      })
      .finally(() => {
        if (alive) {
          setIsLoading(false);
        }
      });

    return () => {
      alive = false;
    };
  }, [id, navigate]);

  useEffect(() => {
    reportService
      .getUsers({ page: 1, limit: 100 })
      .then((res) => setUsers(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    setStoredAIReport(getStoredDocumentAIReport(id));
  }, [id]);

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab === 'details' || tab === 'versions' || tab === 'activity') {
      setActiveTab(tab);
    }

    const nextActivityFilter = searchParams.get('activityFilter');
    if (nextActivityFilter === 'all' || nextActivityFilter === 'audit' || nextActivityFilter === 'workflow') {
      setActivityFilter(nextActivityFilter);
    }

    const nextActivityQuery = searchParams.get('activityQuery') ?? '';
    setActivitySearch(nextActivityQuery);

    const nextActivitySort = searchParams.get('activitySort');
    setActivitySort(nextActivitySort === 'oldest' ? 'oldest' : 'newest');
    setActivityFailuresOnly(searchParams.get('activityFailuresOnly') === 'true');
    const nextActivityRange = searchParams.get('activityRange');
    setActivityRange(
      nextActivityRange === '1d' || nextActivityRange === '7d' || nextActivityRange === '30d'
        ? nextActivityRange
        : 'all'
    );
    setSelectedActivityItemId(searchParams.get('activityItem') ?? '');
    setActivityFocusedOnly(searchParams.get('activityFocusedOnly') === 'true');
  }, [searchParams]);

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', activeTab);
    if (activeTab === 'activity') {
      nextParams.set('activityFilter', activityFilter);
      nextParams.set('activitySort', activitySort);
      if (activityFailuresOnly) {
        nextParams.set('activityFailuresOnly', 'true');
      } else {
        nextParams.delete('activityFailuresOnly');
      }
      if (activityRange !== 'all') {
        nextParams.set('activityRange', activityRange);
      } else {
        nextParams.delete('activityRange');
      }
      if (selectedActivityItemId) {
        nextParams.set('activityItem', selectedActivityItemId);
      } else {
        nextParams.delete('activityItem');
      }
      if (activityFocusedOnly && selectedActivityItemId) {
        nextParams.set('activityFocusedOnly', 'true');
      } else {
        nextParams.delete('activityFocusedOnly');
      }
      if (activitySearch.trim()) {
        nextParams.set('activityQuery', activitySearch.trim());
      } else {
        nextParams.delete('activityQuery');
      }
    } else {
      nextParams.delete('activityFilter');
      nextParams.delete('activitySort');
      nextParams.delete('activityFailuresOnly');
      nextParams.delete('activityRange');
      nextParams.delete('activityItem');
      nextParams.delete('activityFocusedOnly');
      nextParams.delete('activityQuery');
    }
    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [activeTab, activityFailuresOnly, activityFilter, activityFocusedOnly, activityRange, activitySearch, activitySort, searchParams, selectedActivityItemId, setSearchParams]);

  useEffect(() => {
    if (!id || doc?.status === 'BROUILLON') {
      setWorkflow(null);
      setWorkflowComments([]);
      return;
    }

    let alive = true;
    setIsLoadingWorkflow(true);

    getWorkflowContext(id)
      .then(({ workflowValue, comments }) => {
        if (!alive) return;
        setWorkflow(workflowValue);
        setWorkflowComments(comments);
      })
      .catch(() => {
        if (!alive) return;
        setWorkflow(null);
        setWorkflowComments([]);
      })
      .finally(() => {
        if (alive) {
          setIsLoadingWorkflow(false);
        }
      });

    return () => {
      alive = false;
    };
  }, [id, doc?.status]);

  useEffect(() => {
    if (!id || !canViewAudit) {
      setAuditLogs([]);
      return;
    }

    let alive = true;
    setIsLoadingAudit(true);

    getAuditContext(id)
      .then((logs) => {
        if (!alive) return;
        setAuditLogs(logs);
      })
      .catch(() => {
        if (!alive) return;
        setAuditLogs([]);
      })
      .finally(() => {
        if (alive) {
          setIsLoadingAudit(false);
        }
      });

    return () => {
      alive = false;
    };
  }, [id, canViewAudit]);

  useEffect(() => {
    if (!id || !showShareModal) return;

    setIsLoadingShares(true);
    documentService
      .listSharedAccess(id)
      .then(setSharedAccesses)
      .catch(() => setSharedAccesses([]))
      .finally(() => setIsLoadingShares(false));
  }, [id, showShareModal]);

  const canSubmitWorkflow = useMemo(() => doc?.status === 'BROUILLON', [doc?.status]);
  const isDeletedDocument = Boolean(doc?.deletedAt);
  const canUpdateDocument = Boolean(access?.canUpdate || access?.isOwner || access?.isAdmin);
  const canDeleteDocument = Boolean(access?.canDelete || canDelete);
  const canShareDocument = Boolean(access?.canShare || access?.isOwner || access?.isAdmin);
  const canRestoreDocument = Boolean(isDeletedDocument && canDeleteDocument);
  const canHardDeleteDocument = Boolean(isDeletedDocument && canDeleteDocument);
  const canReviewWorkflow = Boolean(
    canApproveWorkflow &&
      workflow &&
      (workflow.status === 'PENDING' || workflow.status === 'IN_PROGRESS')
  );
  const isEditingShare = Boolean(editingUserId);
  const hasExpiredShareDate = isPastLocalDateTime(shareExpiresAt);
  const sharedUserIds = useMemo(() => new Set(sharedAccesses.map((item) => item.userId)), [sharedAccesses]);
  const activeUsers = useMemo(() => users.filter((user) => user.status === 'ACTIVE'), [users]);
  const availableUsers = useMemo(() => {
    const normalizedSearch = userSearch.trim().toLowerCase();

    return activeUsers
      .filter((user) => user.id !== doc?.uploadedBy)
      .filter((user) => !sharedUserIds.has(user.id) || user.id === editingUserId)
      .filter((user) => {
        if (!normalizedSearch) return true;
        const fullName = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim().toLowerCase();
        return user.email.toLowerCase().includes(normalizedSearch) || fullName.includes(normalizedSearch);
      })
      .slice(0, 25);
  }, [activeUsers, doc?.uploadedBy, editingUserId, sharedUserIds, userSearch]);
  const activityItems = useMemo<DocumentActivityItem[]>(() => {
    const auditItems: DocumentActivityItem[] = auditLogs.map((log) => ({
      id: `audit-${log.id}`,
      kind: 'audit',
      title: formatAuditAction(log.action),
      description: log.userName || log.userId || 'Systeme',
      at: log.createdAt,
      success: log.success,
      details: log.details,
    }));

    const commentItems: DocumentActivityItem[] = workflowComments.map((comment) => ({
      id: `comment-${comment.id}`,
      kind: 'comment',
      title: 'Commentaire workflow',
      description: `${comment.userName || comment.userId}: ${comment.content}`,
      at: comment.createdAt,
    }));

    return [...auditItems, ...commentItems];
  }, [auditLogs, workflowComments]);
  const activityRangeCutoff = useMemo(() => {
    const rangeMs =
      activityRange === '1d'
        ? 24 * 60 * 60 * 1000
        : activityRange === '7d'
          ? 7 * 24 * 60 * 60 * 1000
          : activityRange === '30d'
            ? 30 * 24 * 60 * 60 * 1000
            : 0;

    return activityRange !== 'all' ? Date.now() - rangeMs : null;
  }, [activityRange]);
  const activityContextItems = useMemo(() => {
    const normalizedSearch = activitySearch.trim().toLowerCase();
    const bySearch = normalizedSearch
      ? activityItems.filter((item) => `${item.title} ${item.description}`.toLowerCase().includes(normalizedSearch))
      : activityItems;

    return activityRangeCutoff !== null
      ? bySearch.filter((item) => new Date(item.at).getTime() >= activityRangeCutoff)
      : bySearch;
  }, [activityItems, activityRangeCutoff, activitySearch]);
  const filteredActivityItems = useMemo(() => {
    const byKind =
      activityFilter === 'all'
        ? activityContextItems
        : activityFilter === 'audit'
          ? activityContextItems.filter((item) => item.kind === 'audit')
          : activityContextItems.filter((item) => item.kind === 'comment');
    const byFailure =
      activityFailuresOnly
        ? byKind.filter((item) => item.kind === 'audit' && item.success === false)
        : byKind;
    const byFocus =
      activityFocusedOnly && selectedActivityItemId
        ? byFailure.filter((item) => item.id === selectedActivityItemId)
        : byFailure;

    return [...byFocus].sort((left, right) => {
      const diff = new Date(right.at).getTime() - new Date(left.at).getTime();
      return activitySort === 'newest' ? diff : -diff;
    });
  }, [activityContextItems, activityFailuresOnly, activityFilter, activityFocusedOnly, activitySort, selectedActivityItemId]);
  const activitySummary = useMemo(() => {
    const audits = activityContextItems.filter((item) => item.kind === 'audit');
    const workflowCommentsOnly = activityContextItems.filter((item) => item.kind === 'comment');
    const failedAudits = audits.filter((item) => item.success === false);

    return {
      total: activityContextItems.length,
      audits: audits.length,
      workflow: workflowCommentsOnly.length,
      failures: failedAudits.length,
    };
  }, [activityContextItems]);
  const latestActivityItem = useMemo(() => {
    if (activityContextItems.length === 0) return null;

    return activityContextItems.reduce((latest, item) =>
      new Date(item.at).getTime() > new Date(latest.at).getTime() ? item : latest
    );
  }, [activityContextItems]);
  const latestAuditItem = useMemo(() => {
    const audits = activityContextItems.filter(
      (item): item is Extract<DocumentActivityItem, { kind: 'audit' }> => item.kind === 'audit'
    );

    if (audits.length === 0) return null;

    return audits.reduce((latest, item) =>
      new Date(item.at).getTime() > new Date(latest.at).getTime() ? item : latest
    );
  }, [activityContextItems]);
  const latestFailedAuditItem = useMemo(() => {
    const failedAudits = activityContextItems.filter(
      (item): item is Extract<DocumentActivityItem, { kind: 'audit' }> => item.kind === 'audit' && item.success === false
    );

    if (failedAudits.length === 0) return null;

    return failedAudits.reduce((latest, item) =>
      new Date(item.at).getTime() > new Date(latest.at).getTime() ? item : latest
    );
  }, [activityContextItems]);
  const latestWorkflowCommentItem = useMemo(() => {
    const workflowItems = activityContextItems.filter(
      (item): item is Extract<DocumentActivityItem, { kind: 'comment' }> => item.kind === 'comment'
    );

    if (workflowItems.length === 0) return null;

    return workflowItems.reduce((latest, item) =>
      new Date(item.at).getTime() > new Date(latest.at).getTime() ? item : latest
    );
  }, [activityContextItems]);
  const activityRangeLabel = useMemo(() => {
    if (activityRange === '1d') return '24 dernieres heures';
    if (activityRange === '7d') return '7 derniers jours';
    if (activityRange === '30d') return '30 derniers jours';
    return 'Historique complet';
  }, [activityRange]);
  const activityChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; clear: () => void }> = [];

    if (activityFilter === 'audit') {
      chips.push({
        key: 'filter-audit',
        label: 'Audit',
        clear: () => setActivityFilter('all'),
      });
    }
    if (activityFilter === 'workflow') {
      chips.push({
        key: 'filter-workflow',
        label: 'Workflow',
        clear: () => setActivityFilter('all'),
      });
    }
    if (activityFailuresOnly) {
      chips.push({
        key: 'failures-only',
        label: 'Echecs audit',
        clear: () => setActivityFailuresOnly(false),
      });
    }
    if (activityRange === '1d') {
      chips.push({
        key: 'range-1d',
        label: '24 dernieres heures',
        clear: () => setActivityRange('all'),
      });
    }
    if (activityRange === '7d') {
      chips.push({
        key: 'range-7d',
        label: '7 derniers jours',
        clear: () => setActivityRange('all'),
      });
    }
    if (activityRange === '30d') {
      chips.push({
        key: 'range-30d',
        label: '30 derniers jours',
        clear: () => setActivityRange('all'),
      });
    }
    if (activitySort === 'oldest') {
      chips.push({
        key: 'sort-oldest',
        label: 'Plus ancien',
        clear: () => setActivitySort('newest'),
      });
    }
    if (activitySearch.trim()) {
      chips.push({
        key: 'search',
        label: `Recherche: ${activitySearch.trim()}`,
        clear: () => setActivitySearch(''),
      });
    }
    if (selectedActivityItemId) {
      chips.push({
        key: 'selected-activity',
        label: 'Evenement cible',
        clear: () => setSelectedActivityItemId(''),
      });
    }
    if (activityFocusedOnly && selectedActivityItemId) {
      chips.push({
        key: 'focused-only',
        label: "Seulement l'evenement cible",
        clear: () => setActivityFocusedOnly(false),
      });
    }

    return chips;
  }, [activityFailuresOnly, activityFilter, activityFocusedOnly, activityRange, activitySearch, activitySort, selectedActivityItemId]);
  const selectedActivityItemVisible = useMemo(
    () => filteredActivityItems.some((item) => item.id === selectedActivityItemId),
    [filteredActivityItems, selectedActivityItemId]
  );
  const selectedActivityItemAny = useMemo(
    () => activityItems.find((item) => item.id === selectedActivityItemId) ?? null,
    [activityItems, selectedActivityItemId]
  );
  const selectedActivityItem = useMemo(
    () => filteredActivityItems.find((item) => item.id === selectedActivityItemId) ?? null,
    [filteredActivityItems, selectedActivityItemId]
  );
  const selectedActivityItemIndex = useMemo(
    () => filteredActivityItems.findIndex((item) => item.id === selectedActivityItemId),
    [filteredActivityItems, selectedActivityItemId]
  );
  const previousActivityItem = selectedActivityItemIndex > 0 ? filteredActivityItems[selectedActivityItemIndex - 1] : null;
  const nextActivityItem =
    selectedActivityItemIndex >= 0 && selectedActivityItemIndex < filteredActivityItems.length - 1
      ? filteredActivityItems[selectedActivityItemIndex + 1]
      : null;
  const visibleAuditItemIds = useMemo(
    () =>
      filteredActivityItems
        .filter((item) => item.kind === 'audit' && item.details && Object.keys(item.details).length > 0)
        .map((item) => item.id),
    [filteredActivityItems]
  );
  const allVisibleAuditDetailsExpanded = useMemo(
    () => visibleAuditItemIds.length > 0 && visibleAuditItemIds.every((id) => expandedActivityIds.includes(id)),
    [expandedActivityIds, visibleAuditItemIds]
  );
  const activityBounds = useMemo(() => {
    if (filteredActivityItems.length === 0) {
      return { oldest: null, newest: null } as const;
    }

    return filteredActivityItems.reduce(
      (acc, item) => {
        const itemTime = new Date(item.at).getTime();
        const oldestTime = new Date(acc.oldest.at).getTime();
        const newestTime = new Date(acc.newest.at).getTime();

        return {
          oldest: itemTime < oldestTime ? item : acc.oldest,
          newest: itemTime > newestTime ? item : acc.newest,
        };
      },
      {
        oldest: filteredActivityItems[0],
        newest: filteredActivityItems[0],
      }
    );
  }, [filteredActivityItems]);

  useEffect(() => {
    if (activeTab !== 'activity' || !selectedActivityItemId || !selectedActivityItemVisible) return;

    const timer = window.setTimeout(() => {
      const element = document.getElementById(`activity-item-${selectedActivityItemId}`);
      element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);

    return () => window.clearTimeout(timer);
  }, [activeTab, selectedActivityItemId, selectedActivityItemVisible]);

  useEffect(() => {
    if (
      activeTab !== 'activity' ||
      !selectedActivityItem ||
      selectedActivityItem.kind !== 'audit' ||
      !selectedActivityItem.details ||
      Object.keys(selectedActivityItem.details).length === 0
    ) {
      return;
    }

    setExpandedActivityIds((prev) =>
      prev.includes(selectedActivityItem.id) ? prev : [...prev, selectedActivityItem.id]
    );
  }, [activeTab, selectedActivityItem]);

  useEffect(() => {
    if (!selectedActivityItemId && activityFocusedOnly) {
      setActivityFocusedOnly(false);
    }
  }, [activityFocusedOnly, selectedActivityItemId]);

  useEffect(() => {
    if (activeTab !== 'activity' || !selectedActivityItemVisible) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;
      const isTypingTarget =
        tagName === 'INPUT' ||
        tagName === 'TEXTAREA' ||
        tagName === 'SELECT' ||
        target?.isContentEditable;

      if (isTypingTarget || !event.altKey) return;

      if (event.key === 'ArrowUp' && previousActivityItem) {
        event.preventDefault();
        handleFocusActivityItem(previousActivityItem);
      }

      if (event.key === 'ArrowDown' && nextActivityItem) {
        event.preventDefault();
        handleFocusActivityItem(nextActivityItem);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, nextActivityItem, previousActivityItem, selectedActivityItemVisible]);

  const selectedUser = useMemo(
    () => users.find((user) => user.id === targetUserId) ?? null,
    [targetUserId, users]
  );
  const sortedSharedAccesses = useMemo(() => {
    return [...sharedAccesses].sort((left, right) => {
      const leftTime = left.expiresAt ? new Date(left.expiresAt).getTime() : Number.POSITIVE_INFINITY;
      const rightTime = right.expiresAt ? new Date(right.expiresAt).getTime() : Number.POSITIVE_INFINITY;
      return leftTime - rightTime;
    });
  }, [sharedAccesses]);
  const hasPersistedAIInsights = Boolean(doc?.aiSummary || doc?.aiCategory);
  const persistedDetailedAIReport = !storedAIReport ? doc?.aiReport ?? null : null;
  const effectiveAIReport = storedAIReport ?? persistedDetailedAIReport;
  const aiAuditLogs = useMemo(() => auditLogs.filter(isAIAuditLog), [auditLogs]);
  const latestAIAuditLog = aiAuditLogs[0] ?? null;
  const aiAuditSummary = useMemo(() => {
    const saved = aiAuditLogs.filter((log) => log.details?.action === 'save_ai_insights').length;
    const removed = aiAuditLogs.filter((log) => log.details?.action === 'remove_ai_report').length;
    const reset = aiAuditLogs.filter((log) => log.details?.action === 'reset_ai_insights').length;

    return { saved, removed, reset };
  }, [aiAuditLogs]);
  const aiSuggestedMetadataPreview = useMemo(() => {
    if (!doc || !effectiveAIReport) return null;

    const currentForm = createMetadataForm(doc);
    const suggestedForm = buildAISuggestedMetadata(effectiveAIReport, currentForm, selectedAITags);
    const currentCategory = currentForm.category ?? doc.category;
    const currentConfidentiality = currentForm.confidentialityLevel ?? doc.confidentialityLevel;
    const resolvedCategory = suggestedForm.category ?? currentCategory;
    const resolvedConfidentiality = suggestedForm.confidentialityLevel ?? currentConfidentiality;

    const currentDescription = currentForm.description?.trim() ?? '';
    const suggestedDescription = suggestedForm.description?.trim() ?? '';
    const currentTags = currentForm.tags ?? [];
    const suggestedTags = suggestedForm.tags ?? [];

    return {
      currentTitle: currentForm.title ?? doc.title,
      suggestedTitle: suggestedForm.title ?? currentForm.title ?? doc.title,
      titleChanged: (suggestedForm.title ?? currentForm.title ?? doc.title) !== (currentForm.title ?? doc.title),
      currentCategory: CATEGORY_LABELS[currentCategory],
      suggestedCategory: CATEGORY_LABELS[resolvedCategory],
      categoryChanged: resolvedCategory !== currentCategory,
      currentConfidentiality: CONFIDENTIALITY_LABELS[currentConfidentiality],
      suggestedConfidentiality: CONFIDENTIALITY_LABELS[resolvedConfidentiality],
      confidentialityChanged: resolvedConfidentiality !== currentConfidentiality,
      currentDescription,
      suggestedDescription,
      descriptionChanged: suggestedDescription !== currentDescription,
      currentTags,
      suggestedTags,
      tagsChanged:
        suggestedTags.length !== currentTags.length ||
        suggestedTags.some((tag) => !currentTags.some((currentTag) => currentTag.toLowerCase() === tag.toLowerCase())),
    };
  }, [doc, effectiveAIReport, selectedAITags]);
  const hasSelectedAISuggestion = useMemo(() => Object.values(aiSelection).some(Boolean), [aiSelection]);
  const isDocumentIndexed = Boolean(doc?.description?.trim()) && (doc?.tags.length ?? 0) > 0;
  const aiSuggestionsStillPending = Boolean(
    effectiveAIReport &&
      aiSuggestedMetadataPreview &&
      (aiSuggestedMetadataPreview.titleChanged ||
        aiSuggestedMetadataPreview.categoryChanged ||
        aiSuggestedMetadataPreview.confidentialityChanged ||
        aiSuggestedMetadataPreview.descriptionChanged ||
        aiSuggestedMetadataPreview.tagsChanged)
  );
  const aiDocumentListTarget = useMemo(() => {
    if (!doc) {
      return '/documents?ai=enriched';
    }

    if (effectiveAIReport) {
      if (aiSuggestionsStillPending) {
        return isDocumentIndexed ? '/documents?ai=to-review' : '/documents?ai=to-review&quality=to-enrich';
      }

      return isDocumentIndexed ? '/documents?ai=applied&quality=indexed' : '/documents?ai=applied';
    }

    if (needsAIReview(doc)) {
      return isDocumentIndexed ? '/documents?ai=to-review' : '/documents?ai=to-review&quality=to-enrich';
    }

    if (isAIApplied(doc)) {
      return isDocumentIndexed ? '/documents?ai=applied&quality=indexed' : '/documents?ai=applied';
    }

    return '/documents?ai=enriched';
  }, [aiSuggestionsStillPending, doc, effectiveAIReport, isDocumentIndexed]);
  const aiDocumentListLabel = useMemo(() => {
    if (!doc) {
      return 'Ouvrir la vue IA';
    }

    if (effectiveAIReport && aiSuggestionsStillPending) {
      return isDocumentIndexed ? 'Ouvrir la revue IA' : 'Ouvrir IA a revoir + A enrichir';
    }

    if ((effectiveAIReport && !aiSuggestionsStillPending) || isAIApplied(doc)) {
      return isDocumentIndexed ? 'Ouvrir IA exploitee + Bien indexes' : 'Ouvrir IA reinjectee';
    }

    if (needsAIReview(doc)) {
      return isDocumentIndexed ? 'Ouvrir la revue IA' : 'Ouvrir IA a revoir + A enrichir';
    }

    return 'Ouvrir les documents enrichis IA';
  }, [aiSuggestionsStillPending, doc, effectiveAIReport, isDocumentIndexed]);
  const aiPositioning = useMemo(() => {
    if (!doc || (!storedAIReport && !hasPersistedAIInsights)) {
      return null;
    }

    const reasons: string[] = [];
    if (doc.aiCategory) reasons.push('categorie IA disponible');
    if (doc.aiSummary) reasons.push('resume IA disponible');
    if (storedAIReport?.classification?.category) reasons.push('classification detaillee disponible');
    if (storedAIReport?.summary?.summary) reasons.push('resume detaille disponible');
    if ((storedAIReport?.extraction?.entities.length ?? 0) > 0) {
      reasons.push(`${storedAIReport?.extraction?.entities.length ?? 0} entite(s) detectee(s)`);
    }
    if (aiSuggestionsStillPending) reasons.push('suggestions IA encore non appliquees');
    if (isDocumentIndexed) {
      reasons.push('description et tags deja renseignes');
    } else {
      if (!doc.description?.trim()) reasons.push('description encore absente');
      if ((doc.tags.length ?? 0) === 0) reasons.push('tags encore absents');
    }

    let statusLabel = 'Document enrichi par IA';
    if (storedAIReport && aiSuggestionsStillPending) {
      statusLabel = isDocumentIndexed ? 'Document en revue IA' : 'Document IA a revoir et a enrichir';
    } else if ((storedAIReport && !aiSuggestionsStillPending) || isAIApplied(doc)) {
      statusLabel = isDocumentIndexed ? 'Document IA exploite et bien indexe' : 'Document IA reinjecte';
    } else if (needsAIReview(doc)) {
      statusLabel = isDocumentIndexed ? 'Document en revue IA' : 'Document IA a revoir et a enrichir';
    }

    return {
      statusLabel,
      reasons,
    };
  }, [aiSuggestionsStillPending, doc, hasPersistedAIInsights, isDocumentIndexed, storedAIReport]);
  const workflowAIStatus = useMemo(() => {
    if (!doc) return null;

    const signal = getWorkflowAISignal(doc, {
      hasPendingSuggestions: aiSuggestionsStillPending,
      hasDetailedReport: Boolean(effectiveAIReport),
      hasPersistedInsights: hasPersistedAIInsights,
    });

    if (!signal) return null;

    return {
      ...signal,
      ctaLabel:
        signal.tone === 'amber'
          ? 'Ouvrir la revue IA'
          : signal.tone === 'emerald'
            ? 'Ouvrir IA reinjectee'
            : aiDocumentListLabel,
    };
  }, [
    aiDocumentListLabel,
    aiSuggestionsStillPending,
    doc,
    effectiveAIReport,
    hasPersistedAIInsights,
  ]);

  useEffect(() => {
    if (!effectiveAIReport) {
      setSelectedAITags([]);
      return;
    }

    setSelectedAITags(inferTagsFromAIReport(effectiveAIReport));
  }, [effectiveAIReport]);

  useEffect(() => {
    if (!aiSuggestedMetadataPreview) {
      setAISelection(DEFAULT_AI_SELECTION);
      return;
    }

    setAISelection({
      title: aiSuggestedMetadataPreview.titleChanged,
      category: aiSuggestedMetadataPreview.categoryChanged,
      confidentiality: aiSuggestedMetadataPreview.confidentialityChanged,
      description: aiSuggestedMetadataPreview.descriptionChanged,
      tags: aiSuggestedMetadataPreview.tagsChanged,
    });
  }, [aiSuggestedMetadataPreview]);

  const resetShareForm = () => {
    setTargetUserId('');
    setEditingUserId(null);
    setUserSearch('');
    setShareExpiresAt('');
    setSharePermissions(DEFAULT_SHARE_PERMISSIONS);
  };

  const resetMetadataForm = () => {
    if (!doc) return;
    setMetadataForm(createMetadataForm(doc));
  };

  const handleDelete = async () => {
    if (!id) return;
    try {
      await documentService.remove(id);
      toast.success('Document supprime');
      navigate('/documents');
    } catch {
      toast.error('Erreur lors de la suppression');
    }
  };

  const handleRestore = async () => {
    if (!id) return;
    try {
      const restored = await documentService.restore(id);
      setDoc(restored);
      setShowHardDeleteModal(false);
      toast.success('Document restaure');
    } catch {
      toast.error('Erreur lors de la restauration');
    }
  };

  const handleHardDelete = async () => {
    if (!id) return;
    try {
      await documentService.hardDelete(id);
      toast.success('Document supprime definitivement');
      navigate('/documents');
    } catch {
      toast.error('Erreur lors de la suppression definitive');
    }
  };

  const handleSubmitWorkflow = async () => {
    if (!id) return;
    try {
      await workflowService.submit(id);
      toast.success('Document soumis pour validation');
      await refreshDocumentAndWorkflow(id);
    } catch {
      toast.error('Erreur lors de la soumission');
    }
  };

  const handleOpenEditModal = () => {
    if (!doc) return;
    setMetadataForm(createMetadataForm(doc));
    setShowEditModal(true);
  };

  const saveMetadata = async (form: DocumentUpdateInput, options?: { closeModal?: boolean; successMessage?: string }) => {
    if (!id || !doc || !form.title?.trim()) return false;

    const closeModal = options?.closeModal ?? true;
    setIsSavingMetadata(true);
    try {
      const updated = await documentService.update(id, {
        title: form.title.trim(),
        description: form.description?.trim() || '',
        category: form.category,
        confidentialityLevel: form.confidentialityLevel,
        tags: form.tags ?? [],
      });

      setDoc(updated);
      setMetadataForm(createMetadataForm(updated));
      if (closeModal) {
        setShowEditModal(false);
      }
      toast.success(options?.successMessage ?? 'Metadonnees mises a jour');
      return true;
    } catch {
      toast.error('Erreur lors de la mise a jour des metadonnees');
      return false;
    } finally {
      setIsSavingMetadata(false);
    }
  };

  const handleSaveMetadata = async () => {
    if (!metadataForm) return;
    await saveMetadata(metadataForm);
  };

  const handleShare = async () => {
    if (!id || !targetUserId) return;

    setIsSharing(true);
    try {
      const shared = await documentService.share(id, {
        targetUserId,
        canRead: true,
        canUpdate: sharePermissions.canUpdate,
        canDelete: sharePermissions.canDelete,
        canShare: sharePermissions.canShare,
        expiresAt: shareExpiresAt ? new Date(shareExpiresAt).toISOString() : null,
      });

      setSharedAccesses((prev) => [shared, ...prev.filter((item) => item.userId !== shared.userId)]);
      toast.success(isEditingShare ? 'Droits de partage mis a jour' : 'Document partage');
      resetShareForm();
    } catch {
      toast.error(isEditingShare ? 'Erreur lors de la mise a jour du partage' : 'Erreur lors du partage');
    } finally {
      setIsSharing(false);
    }
  };

  const handleRevokeAccess = async (targetId: string) => {
    if (!id) return;
    try {
      await documentService.revokeAccess(id, targetId);
      setSharedAccesses((prev) => prev.filter((item) => item.userId !== targetId));
      if (editingUserId === targetId) {
        resetShareForm();
      }
      toast.success('Acces revoque');
    } catch {
      toast.error("Erreur lors de la revocation de l'acces");
    }
  };

  const handleEditShare = (sharedAccess: DocumentShareAccess) => {
    setTargetUserId(sharedAccess.userId);
    setEditingUserId(sharedAccess.userId);
    setShareExpiresAt(toDateTimeLocalValue(sharedAccess.expiresAt));
    setSharePermissions({
      canRead: true,
      canUpdate: sharedAccess.canUpdate,
      canDelete: sharedAccess.canDelete,
      canShare: sharedAccess.canShare,
    });
  };

  const handleOpenAI = () => {
    if (!doc) return;

    const aiText = [
      `Titre: ${doc.title}`,
      `Categorie: ${doc.category}`,
      `Confidentialite: ${doc.confidentialityLevel}`,
      doc.description ? `Description: ${doc.description}` : '',
      doc.tags.length > 0 ? `Tags: ${doc.tags.join(', ')}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    navigate(
      `/ai?tab=analyze&text=${encodeURIComponent(aiText)}&sourceDocId=${encodeURIComponent(doc.id)}&sourceDocTitle=${encodeURIComponent(doc.title)}`
    );
  };

  const handleCopyStoredAIReport = async () => {
    if (!storedAIReport) {
      toast.error('Aucun rapport IA enregistre pour ce document');
      return;
    }

    try {
      await navigator.clipboard.writeText(storedAIReport.reportText);
      toast.success('Rapport IA copie');
    } catch {
      toast.error('Impossible de copier le rapport IA');
    }
  };

  const handleExportStoredAIReport = () => {
    if (!storedAIReport || !doc) {
      toast.error('Aucun rapport IA a exporter');
      return;
    }

    const blob = new Blob([storedAIReport.reportText], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `document-${doc.id}-rapport-ia.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success('Rapport IA exporte');
  };

  const handleClearStoredAIReport = async () => {
    if (!id) return;

    try {
      const updatedDocument = await documentService.updateAIInsights(id, { aiReport: null });
      clearStoredDocumentAIReport(id);
      setStoredAIReport(null);
      setDoc((current) => (current ? { ...updatedDocument, aiReport: null } : updatedDocument));
      toast.success('Rapport IA retire localement et cote serveur');
    } catch {
      toast.error('Impossible de retirer le rapport IA persiste');
    }
  };

  const handleResetDocumentAIInsights = async () => {
    if (!id) return;

    try {
      const updatedDocument = await documentService.updateAIInsights(id, {
        aiSummary: null,
        aiCategory: null,
        aiReport: null,
      });

      clearStoredDocumentAIReport(id);
      setStoredAIReport(null);
      setSelectedAITags([]);
      setAISelection(DEFAULT_AI_SELECTION);
      setDoc({
        ...updatedDocument,
        aiSummary: undefined,
        aiCategory: undefined,
        aiReport: null,
      });
      setShowResetAIModal(false);
      toast.success('Insights IA reinitialises sur le document');
    } catch {
      toast.error("Impossible de reinitialiser les insights IA");
    }
  };

  const handleOpenStoredAIReportInAI = () => {
    if (!doc || !storedAIReport) return;

    navigate(
      `/ai?tab=analyze&text=${encodeURIComponent(storedAIReport.inputText || storedAIReport.reportText)}&sourceDocId=${encodeURIComponent(doc.id)}&sourceDocTitle=${encodeURIComponent(doc.title)}`
    );
  };

  const handleOpenPersistedAIInAI = () => {
    if (!doc || !hasPersistedAIInsights) return;

    const persistedText = [
      doc.aiCategory ? `Categorie IA: ${doc.aiCategory}` : '',
      doc.aiSummary ? `Resume IA: ${doc.aiSummary}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    navigate(
      `/ai?tab=analyze&text=${encodeURIComponent(persistedText)}&sourceDocId=${encodeURIComponent(doc.id)}&sourceDocTitle=${encodeURIComponent(doc.title)}`
    );
  };

  const handleApplyPersistedAISummary = () => {
    if (!doc?.aiSummary) {
      toast.error("Aucun resume IA persiste n'est disponible");
      return;
    }

    openMetadataModalWithUpdate((current) => ({
      ...current,
      description: doc.aiSummary ?? current.description ?? '',
    }));
    toast.success('Resume IA persiste injecte dans la description');
  };

  const handleApplyPersistedAICategory = () => {
    if (!doc?.aiCategory) {
      toast.error("Aucune categorie IA persistee n'est disponible");
      return;
    }

    const mappedCategory = inferCategoryFromAI(doc.aiCategory);
    if (!mappedCategory) {
      toast.error("La categorie IA persistée ne correspond pas encore a une categorie GED");
      return;
    }

    openMetadataModalWithUpdate((current) => ({
      ...current,
      category: mappedCategory,
    }));
    toast.success('Categorie IA persistee appliquee dans la modale');
  };

  const openMetadataModalWithUpdate = (updater: (current: DocumentUpdateInput) => DocumentUpdateInput) => {
    if (!doc) return;

    const nextForm = updater(metadataForm ?? createMetadataForm(doc));
    setMetadataForm(nextForm);
    setShowEditModal(true);
  };

  const handleApplyAISummaryToDescription = () => {
    if (!effectiveAIReport?.summary?.summary) {
      toast.error("Aucun resume IA n'est disponible");
      return;
    }

    openMetadataModalWithUpdate((current) => ({
      ...current,
      description: effectiveAIReport.summary?.summary ?? current.description ?? '',
    }));
    toast.success('Resume IA injecte dans la description');
  };

  const handleApplyAIEntitiesToTags = () => {
    if (!effectiveAIReport) {
      toast.error("Aucun rapport IA n'est disponible");
      return;
    }

    const suggestedTags = selectedAITags;
    if (suggestedTags.length === 0) {
      toast.error("Aucun tag IA n'est selectionne");
      return;
    }

    openMetadataModalWithUpdate((current) => {
      const mergedTags = [...(current.tags ?? [])];
      suggestedTags.forEach((tag) => {
        if (!mergedTags.some((existingTag) => existingTag.toLowerCase() === tag.toLowerCase())) {
          mergedTags.push(tag);
        }
      });

      return {
        ...current,
        tags: mergedTags,
      };
    });
    toast.success('Entites IA converties en tags suggeres');
  };

  const handleApplyAISuggestedMetadata = () => {
    if (!effectiveAIReport) {
      toast.error("Aucun rapport IA n'est disponible");
      return;
    }

    if (!hasSelectedAISuggestion) {
      toast.error('Selectionnez au moins une suggestion IA a appliquer');
      return;
    }

    openMetadataModalWithUpdate((current) => {
      const fullSuggestion = buildAISuggestedMetadata(effectiveAIReport, current, selectedAITags);

      return {
        ...current,
        title: aiSelection.title ? fullSuggestion.title : current.title,
        category: aiSelection.category ? fullSuggestion.category : current.category,
        confidentialityLevel: aiSelection.confidentiality ? fullSuggestion.confidentialityLevel : current.confidentialityLevel,
        description: aiSelection.description ? fullSuggestion.description : current.description,
        tags: aiSelection.tags ? fullSuggestion.tags : current.tags,
      };
    });

    toast.success('Suggestions IA appliquees dans la modale de metadonnees');
  };

  const handleApplyAndSaveAISuggestedMetadata = async () => {
    if (!effectiveAIReport || !doc) {
      toast.error("Aucun rapport IA n'est disponible");
      return;
    }

    if (!hasSelectedAISuggestion) {
      toast.error('Selectionnez au moins une suggestion IA a appliquer');
      return;
    }

    const currentForm = metadataForm ?? createMetadataForm(doc);
    const fullSuggestion = buildAISuggestedMetadata(effectiveAIReport, currentForm, selectedAITags);
    const nextForm: DocumentUpdateInput = {
      ...currentForm,
      title: aiSelection.title ? fullSuggestion.title : currentForm.title,
      category: aiSelection.category ? fullSuggestion.category : currentForm.category,
      confidentialityLevel: aiSelection.confidentiality ? fullSuggestion.confidentialityLevel : currentForm.confidentialityLevel,
      description: aiSelection.description ? fullSuggestion.description : currentForm.description,
      tags: aiSelection.tags ? fullSuggestion.tags : currentForm.tags,
    };

    setMetadataForm(nextForm);
    await saveMetadata(nextForm, {
      closeModal: false,
      successMessage: 'Suggestions IA appliquees et enregistrees',
    });
  };

  const handleAddWorkflowComment = async () => {
    if (!id || !workflowComment.trim()) return;

    setIsSubmittingComment(true);
    try {
      const created = await workflowService.addComment(id, workflowComment.trim());
      setWorkflowComments((prev) => [created, ...prev]);
      setWorkflowComment('');
      toast.success('Commentaire ajoute');
    } catch {
      toast.error("Erreur lors de l'ajout du commentaire");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  const handleRefreshContext = async () => {
    if (!id) return;

    setIsRefreshingContext(true);
    try {
      const [updated, accessValue, workflowContext, auditContext] = await Promise.all([
        documentService.getById(id),
        documentService.getAccess(id),
        doc?.status === 'BROUILLON' ? Promise.resolve(null) : getWorkflowContext(id).catch(() => null),
        canViewAudit ? getAuditContext(id).catch(() => []) : Promise.resolve([] as AuditLog[]),
      ]);

      setDoc(updated);
      setAccess(accessValue);
      setMetadataForm(createMetadataForm(updated));
      setWorkflow(workflowContext?.workflowValue ?? null);
      setWorkflowComments(workflowContext?.comments ?? []);
      setAuditLogs(auditContext);
      toast.success('Contexte du document actualise');
    } catch {
      toast.error("Impossible d'actualiser le document");
    } finally {
      setIsRefreshingContext(false);
    }
  };

  const handleCopyCurrentLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien de la vue copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleFocusActivityItem = (item: DocumentActivityItem) => {
    setActiveTab('activity');
    setSelectedActivityItemId(item.id);
    setActivitySearch('');
    setActivitySort('newest');
    if (item.kind === 'audit') {
      setActivityFilter('audit');
      setActivityFailuresOnly(item.success === false);
    } else {
      setActivityFilter('workflow');
      setActivityFailuresOnly(false);
    }
  };

  const handleToggleFocusedActivity = () => {
    if (!selectedActivityItemId) return;

    setActivityFocusedOnly((prev) => {
      const next = !prev;
      if (next) {
        setActivitySearch('');
        setActivityRange('all');
        setActivitySort('newest');
        setActivityFailuresOnly(false);
      }
      return next;
    });
  };

  const handleExportActivity = () => {
    if (!doc) return;

    try {
      const payload = {
        documentId: doc.id,
        documentTitle: doc.title,
        exportedAt: new Date().toISOString(),
        tab: activeTab,
        activityFilter,
        activityQuery: activitySearch.trim(),
        items: filteredActivityItems,
      };

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `document-activity-${doc.id}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("Activite exportee");
    } catch {
      toast.error("Impossible d'exporter l'activite");
    }
  };

  const handleCopyActivityItem = async (item: DocumentActivityItem) => {
    const payload = [
      item.title,
      item.description,
      `Date: ${formatDateTime(item.at)}`,
      item.kind === 'audit' ? `Type: Audit${item.success === false ? ' (Echec)' : ' (Succes)'}` : 'Type: Workflow',
      item.kind === 'audit' && item.details && Object.keys(item.details).length > 0
        ? `Details: ${JSON.stringify(item.details)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(payload);
      toast.success("Evenement copie");
    } catch {
      toast.error("Impossible de copier l'evenement");
    }
  };

  const handleCopyActivityItemLink = async (item: DocumentActivityItem) => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', 'activity');
      url.searchParams.set('activityItem', item.id);
      url.searchParams.set('activityFilter', item.kind === 'audit' ? 'audit' : 'workflow');
      url.searchParams.set('activitySort', 'newest');
      url.searchParams.delete('activityQuery');
      if (item.kind === 'audit' && item.success === false) {
        url.searchParams.set('activityFailuresOnly', 'true');
      } else {
        url.searchParams.delete('activityFailuresOnly');
      }
      await navigator.clipboard.writeText(url.toString());
      handleFocusActivityItem(item);
      toast.success("Lien de l'evenement copie");
    } catch {
      toast.error("Impossible de copier le lien de l'evenement");
    }
  };

  const handleResetActivityView = () => {
    setActivityFilter('all');
    setActivitySort('newest');
    setActivitySearch('');
    setActivityFailuresOnly(false);
    setActivityRange('all');
    setSelectedActivityItemId('');
    setActivityFocusedOnly(false);
    toast.success("Vue d'activite reinitialisee");
  };

  const handleRevealSelectedActivityItem = () => {
    setActiveTab('activity');
    setActivityFilter('all');
    setActivitySort('newest');
    setActivitySearch('');
    setActivityFailuresOnly(false);
    setActivityRange('all');
    setActivityFocusedOnly(false);
    toast.success("Le filtre de la timeline a ete ajuste pour afficher l'evenement cible");
  };

  const handleScrollToActivityTop = () => {
    const element = document.getElementById('document-activity-top');
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleToggleVisibleAuditDetails = () => {
    if (visibleAuditItemIds.length === 0) return;

    setExpandedActivityIds((prev) => {
      if (allVisibleAuditDetailsExpanded) {
        return prev.filter((id) => !visibleAuditItemIds.includes(id));
      }

      return Array.from(new Set([...prev, ...visibleAuditItemIds]));
    });
  };

  const toggleActivityDetails = (activityId: string) => {
    setExpandedActivityIds((prev) =>
      prev.includes(activityId) ? prev.filter((id) => id !== activityId) : [...prev, activityId]
    );
  };

  const refreshDocumentAndWorkflow = async (documentId: string) => {
    const [updated, workflowContext] = await Promise.all([
      documentService.getById(documentId),
      getWorkflowContext(documentId).catch(() => null),
    ]);

    setDoc(updated);
    setWorkflow(workflowContext?.workflowValue ?? null);
    setWorkflowComments(workflowContext?.comments ?? []);
  };

  const handleApproveWorkflow = async () => {
    if (!id) return;

    setIsSubmittingWorkflowAction(true);
    try {
      await workflowService.approve(id);
      await refreshDocumentAndWorkflow(id);
      setShowRejectForm(false);
      setRejectReason('');
      toast.success('Document approuve');
    } catch {
      toast.error("Erreur lors de l'approbation");
    } finally {
      setIsSubmittingWorkflowAction(false);
    }
  };

  const handleRejectWorkflow = async () => {
    if (!id || !rejectReason.trim()) return;

    setIsSubmittingWorkflowAction(true);
    try {
      await workflowService.reject(id, rejectReason.trim());
      await refreshDocumentAndWorkflow(id);
      setShowRejectForm(false);
      setRejectReason('');
      toast.success('Document rejete');
    } catch {
      toast.error('Erreur lors du rejet');
    } finally {
      setIsSubmittingWorkflowAction(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner size="lg" className="text-blue-400" />
      </div>
    );
  }

  if (!doc) return null;

  return (
    <div className="animate-fade-in space-y-6">
      <section className="card relative overflow-hidden p-6">
        <div className="pointer-events-none absolute inset-0 opacity-60">
          <div className="absolute -top-16 right-0 h-44 w-44 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-36 w-36 rounded-full bg-cyan-400/10 blur-3xl" />
        </div>

        <div className="relative flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <button
              onClick={() => navigate('/documents')}
              className="inline-flex items-center gap-2 text-sm text-slate-500 transition-colors hover:text-slate-300"
            >
              <ArrowLeft className="h-4 w-4" />
              Retour aux documents
            </button>

            <div className="mt-4 flex items-start gap-3">
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
                style={{ background: 'rgba(37,99,235,0.15)' }}
              >
                <FileText className="h-5 w-5 text-blue-400" />
              </div>

              <div className="min-w-0">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="badge-blue">Document</span>
                  {isDeletedDocument && (
                    <span className="inline-flex items-center rounded-full border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-300">
                      Corbeille
                    </span>
                  )}
                  <span className="badge-cyan inline-flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" />
                    {CONFIDENTIALITY_LABELS[doc.confidentialityLevel]}
                  </span>
                </div>

                <h1 className="truncate text-2xl font-extrabold text-white">{doc.title}</h1>
                <p className="mt-1 truncate text-sm text-slate-500">{doc.fileName}</p>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    {CATEGORY_LABELS[doc.category]}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    {STATUS_LABELS[doc.status]}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                    <Clock3 className="h-3.5 w-3.5" />
                    Version {doc.currentVersion ?? 1}
                  </span>
                </div>

                {isDeletedDocument && (
                  <p className="mt-3 text-xs text-rose-300">
                    Document supprime le {formatDateTime(doc.deletedAt!)}. Vous pouvez encore le restaurer ou le supprimer definitivement.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-secondary px-3 py-2 text-xs" onClick={handleCopyCurrentLink}>
              <LinkIcon className="h-4 w-4" />
              Copier le lien
            </button>

            <button className="btn-secondary px-3 py-2 text-xs" onClick={handleRefreshContext} disabled={isRefreshingContext}>
              <RotateCcw className="h-4 w-4" />
              {isRefreshingContext ? 'Actualisation...' : 'Actualiser'}
            </button>

            {!isDeletedDocument && canSubmitWorkflow && (
              <button className="btn-secondary px-3 py-2 text-xs" onClick={handleSubmitWorkflow}>
                <GitBranch className="h-4 w-4" />
                Soumettre pour validation
              </button>
            )}

            {!isDeletedDocument && canShareDocument && (
              <button className="btn-secondary px-3 py-2 text-xs" onClick={() => setShowShareModal(true)}>
                <Share2 className="h-4 w-4" />
                Partager
              </button>
            )}

            {!isDeletedDocument && canUpdateDocument && (
              <button className="btn-secondary px-3 py-2 text-xs" onClick={handleOpenEditModal}>
                <Pencil className="h-4 w-4" />
                Modifier
              </button>
            )}

            {!isDeletedDocument && (
              <button className="btn-secondary px-3 py-2 text-xs" onClick={handleOpenAI}>
                <Sparkles className="h-4 w-4" />
                Analyser avec IA
              </button>
            )}

            {canRestoreDocument && (
              <button className="btn-secondary px-3 py-2 text-xs" onClick={handleRestore}>
                <RotateCcw className="h-4 w-4" />
                Restaurer
              </button>
            )}

            {!isDeletedDocument && canDeleteDocument && (
              <button className="btn-danger px-3 py-2 text-xs" onClick={() => setShowDeleteModal(true)}>
                <Trash2 className="h-4 w-4" />
                Supprimer
              </button>
            )}

            {canHardDeleteDocument && (
              <button className="btn-danger px-3 py-2 text-xs" onClick={() => setShowHardDeleteModal(true)}>
                <Trash2 className="h-4 w-4" />
                Suppression definitive
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-6">
          <div className="flex gap-2">
            <TabButton active={activeTab === 'details'} onClick={() => setActiveTab('details')}>
              Details
            </TabButton>
            <TabButton active={activeTab === 'versions'} onClick={() => setActiveTab('versions')}>
              Historique des versions
            </TabButton>
            <TabButton active={activeTab === 'activity'} onClick={() => setActiveTab('activity')}>
              Activite
            </TabButton>
          </div>

          <span className="badge-blue hidden sm:inline-flex">Consultation</span>
        </div>

        <div className="divider" />

        <div className="p-4 sm:p-6">
          {activeTab === 'details' && (
            <div className="space-y-6">
              <DocumentViewer document={doc} isDeleted={isDeletedDocument} />

              {storedAIReport && (
                <section
                  id="document-ai-report"
                  className="rounded-2xl border border-white/8 bg-white/[0.03] p-4"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-200">Dernier rapport IA</h3>
                        <span className="badge-cyan">IA</span>
                        {searchParams.get('aiReport') === 'latest' && (
                          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] text-emerald-300">
                            Mis a jour
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Rapport genere le {formatDateTime(storedAIReport.generatedAt)} et reinjecte depuis les outils IA.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button className="btn-secondary px-3 py-2 text-xs" onClick={handleApplyAISuggestedMetadata}>
                        <Pencil className="h-4 w-4" />
                        Pre-remplir les metadonnees
                      </button>
                      <button className="btn-secondary px-3 py-2 text-xs" onClick={handleApplyAISummaryToDescription}>
                        <FileText className="h-4 w-4" />
                        Copier vers la description
                      </button>
                      <button className="btn-secondary px-3 py-2 text-xs" onClick={handleApplyAIEntitiesToTags}>
                        <Tag className="h-4 w-4" />
                        Transformer en tags
                      </button>
                      <button className="btn-secondary px-3 py-2 text-xs" onClick={handleOpenStoredAIReportInAI}>
                        <Sparkles className="h-4 w-4" />
                        Reouvrir dans IA
                      </button>
                      <button
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => navigate(aiDocumentListTarget)}
                      >
                        <Search className="h-4 w-4" />
                        {aiDocumentListLabel}
                      </button>
                      <button className="btn-secondary px-3 py-2 text-xs" onClick={() => void handleCopyStoredAIReport()}>
                        <LinkIcon className="h-4 w-4" />
                        Copier le rapport
                      </button>
                      <button className="btn-secondary px-3 py-2 text-xs" onClick={handleExportStoredAIReport}>
                        <FileText className="h-4 w-4" />
                        Export TXT
                      </button>
                      <button className="btn-danger px-3 py-2 text-xs" onClick={handleClearStoredAIReport}>
                        <X className="h-4 w-4" />
                        Retirer
                      </button>
                      <button className="btn-danger px-3 py-2 text-xs" onClick={() => setShowResetAIModal(true)}>
                        <Trash2 className="h-4 w-4" />
                        Reinitialiser les insights IA
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 xl:grid-cols-3">
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Classification</p>
                      <p className="mt-2 text-sm font-semibold text-white">
                        {storedAIReport.classification?.category || 'Non generee'}
                      </p>
                      {storedAIReport.classification && (
                        <p className="mt-1 text-xs text-slate-500">
                          Confiance {(storedAIReport.classification.confidence * 100).toFixed(1)}%
                        </p>
                      )}
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resume</p>
                      <p className="mt-2 line-clamp-4 text-sm text-slate-300">
                        {storedAIReport.summary?.summary || 'Aucun resume enregistre'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Entites detectees</p>
                      <p className="mt-2 text-sm font-semibold text-white">
                        {storedAIReport.extraction?.entities.length ?? 0}
                      </p>
                      <p className="mt-1 line-clamp-4 text-xs text-slate-500">
                        {storedAIReport.extraction?.entities.length
                          ? storedAIReport.extraction.entities
                              .slice(0, 6)
                              .map((entity) => `${entity.text} [${entity.label}]`)
                              .join(', ')
                          : 'Aucune entite enregistree'}
                      </p>
                    </div>
                  </div>

                  {storedAIReport.extraction?.entities.length ? (
                    <div className="mt-4 rounded-xl border border-violet-500/20 bg-violet-500/10 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-violet-200">Selection des tags IA</p>
                          <p className="mt-1 text-sm text-violet-50">
                            Choisissez les entites a reutiliser comme tags documentaires.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            onClick={() => setSelectedAITags(inferTagsFromAIReport(storedAIReport))}
                          >
                            Tout selectionner
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            onClick={() => setSelectedAITags([])}
                          >
                            Tout retirer
                          </button>
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap gap-2">
                        {inferTagsFromAIReport(storedAIReport).map((tag) => (
                          <AISelectionChip
                            key={tag}
                            label={tag}
                            checked={selectedAITags.some((item) => item.toLowerCase() === tag.toLowerCase())}
                            onClick={() =>
                              setSelectedAITags((prev) =>
                                prev.some((item) => item.toLowerCase() === tag.toLowerCase())
                                  ? prev.filter((item) => item.toLowerCase() !== tag.toLowerCase())
                                  : [...prev, tag]
                              )
                            }
                          />
                        ))}
                      </div>
                      <p className="mt-3 text-xs text-violet-100/80">
                        {selectedAITags.length} tag(s) IA selectionne(s) pour l'application.
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-4 rounded-xl border border-blue-500/20 bg-blue-500/10 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-blue-200">Suggestions IA</p>
                        <p className="mt-1 text-sm text-blue-50">
                          {storedAIReport.classification?.category
                            ? `Categorie suggeree: ${storedAIReport.classification.category}. `
                            : ''}
                          {storedAIReport.summary?.summary ? 'Resume pret pour la description. ' : ''}
                          {storedAIReport.extraction?.entities.length
                            ? `${storedAIReport.extraction.entities.length} entites reutilisables en tags.`
                            : 'Aucune entite exploitable en tags.'}
                        </p>
                      </div>
                      <button
                        className="btn-primary px-3 py-2 text-xs"
                        onClick={() => void handleApplyAndSaveAISuggestedMetadata()}
                        disabled={isSavingMetadata}
                      >
                        <Sparkles className="h-4 w-4" />
                        {isSavingMetadata ? 'Application...' : 'Appliquer et enregistrer'}
                      </button>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <AISelectionChip
                        label="Titre"
                        checked={aiSelection.title}
                        onClick={() => setAISelection((prev) => ({ ...prev, title: !prev.title }))}
                      />
                      <AISelectionChip
                        label="Categorie"
                        checked={aiSelection.category}
                        onClick={() => setAISelection((prev) => ({ ...prev, category: !prev.category }))}
                      />
                      <AISelectionChip
                        label="Confidentialite"
                        checked={aiSelection.confidentiality}
                        onClick={() => setAISelection((prev) => ({ ...prev, confidentiality: !prev.confidentiality }))}
                      />
                      <AISelectionChip
                        label="Description"
                        checked={aiSelection.description}
                        onClick={() => setAISelection((prev) => ({ ...prev, description: !prev.description }))}
                      />
                      <AISelectionChip
                        label="Tags"
                        checked={aiSelection.tags}
                        onClick={() => setAISelection((prev) => ({ ...prev, tags: !prev.tags }))}
                      />
                    </div>
                    <p className="mt-3 text-xs text-blue-100/80">
                      Selection active: {hasSelectedAISuggestion ? 'application partielle ou complete selon vos choix' : 'aucun champ selectionne'}.
                    </p>
                  </div>

                  {aiSuggestedMetadataPreview && (
                    <div className="mt-4 grid gap-3 xl:grid-cols-2">
                      <AIComparisonCard
                        label="Titre"
                        currentValue={aiSuggestedMetadataPreview.currentTitle}
                        nextValue={aiSuggestedMetadataPreview.suggestedTitle}
                        changed={aiSuggestedMetadataPreview.titleChanged}
                      />
                      <AIComparisonCard
                        label="Categorie"
                        currentValue={aiSuggestedMetadataPreview.currentCategory}
                        nextValue={aiSuggestedMetadataPreview.suggestedCategory}
                        changed={aiSuggestedMetadataPreview.categoryChanged}
                      />
                      <AIComparisonCard
                        label="Confidentialite"
                        currentValue={aiSuggestedMetadataPreview.currentConfidentiality}
                        nextValue={aiSuggestedMetadataPreview.suggestedConfidentiality}
                        changed={aiSuggestedMetadataPreview.confidentialityChanged}
                      />
                      <AIComparisonCard
                        label="Description"
                        currentValue={aiSuggestedMetadataPreview.currentDescription || 'Aucune description'}
                        nextValue={aiSuggestedMetadataPreview.suggestedDescription || 'Aucune suggestion'}
                        changed={aiSuggestedMetadataPreview.descriptionChanged}
                        multiline
                      />
                      <AIComparisonCard
                        label="Tags"
                        currentValue={
                          aiSuggestedMetadataPreview.currentTags.length > 0
                            ? aiSuggestedMetadataPreview.currentTags.join(', ')
                            : 'Aucun tag'
                        }
                        nextValue={
                          aiSuggestedMetadataPreview.suggestedTags.length > 0
                            ? aiSuggestedMetadataPreview.suggestedTags.join(', ')
                            : 'Aucun tag suggere'
                        }
                        changed={aiSuggestedMetadataPreview.tagsChanged}
                        multiline
                      />
                    </div>
                  )}

                  {aiPositioning && (
                    <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-cyan-200">Positionnement IA</p>
                          <p className="mt-1 text-sm font-semibold text-white">{aiPositioning.statusLabel}</p>
                          <p className="mt-2 text-xs text-cyan-100/80">
                            {aiPositioning.reasons.join(' • ')}
                          </p>
                        </div>
                        <button
                          className="btn-secondary px-3 py-2 text-xs"
                          onClick={() => navigate(aiDocumentListTarget)}
                        >
                          <Search className="h-4 w-4" />
                          {aiDocumentListLabel}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 rounded-xl border border-white/10 bg-black/10 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rapport complet</p>
                    <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap text-xs leading-6 text-slate-300">
                      {storedAIReport.reportText}
                    </pre>
                  </div>
                </section>
              )}

              {!storedAIReport && hasPersistedAIInsights && (
                <section className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-200">Insights IA persistés</h3>
                        <span className="badge-cyan">IA</span>
                        <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] text-blue-300">
                          Serveur
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Resume et categorie IA conserves sur le document, meme sans rapport local complet.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {doc.aiCategory && (
                        <button className="btn-secondary px-3 py-2 text-xs" onClick={handleApplyPersistedAICategory}>
                          <Pencil className="h-4 w-4" />
                          Utiliser la categorie IA
                        </button>
                      )}
                      {doc.aiSummary && (
                        <button className="btn-secondary px-3 py-2 text-xs" onClick={handleApplyPersistedAISummary}>
                          <FileText className="h-4 w-4" />
                          Utiliser le resume IA
                        </button>
                      )}
                      <button
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => navigate(aiDocumentListTarget)}
                      >
                        <Search className="h-4 w-4" />
                        {aiDocumentListLabel}
                      </button>
                      <button className="btn-secondary px-3 py-2 text-xs" onClick={handleOpenPersistedAIInAI}>
                        <Sparkles className="h-4 w-4" />
                        Reouvrir dans IA
                      </button>
                      <button className="btn-danger px-3 py-2 text-xs" onClick={() => setShowResetAIModal(true)}>
                        <Trash2 className="h-4 w-4" />
                        Reinitialiser les insights IA
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 xl:grid-cols-2">
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Categorie IA</p>
                      <p className="mt-2 text-sm font-semibold text-white">{doc.aiCategory || 'Non renseignee'}</p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resume IA</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">
                        {doc.aiSummary || 'Aucun resume IA persiste'}
                      </p>
                    </div>
                  </div>

                  {aiPositioning && (
                    <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-500/10 p-4">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wide text-cyan-200">Positionnement IA</p>
                          <p className="mt-1 text-sm font-semibold text-white">{aiPositioning.statusLabel}</p>
                          <p className="mt-2 text-xs text-cyan-100/80">
                            {aiPositioning.reasons.join(' • ')}
                          </p>
                        </div>
                        <button
                          className="btn-secondary px-3 py-2 text-xs"
                          onClick={() => navigate(aiDocumentListTarget)}
                        >
                          <Search className="h-4 w-4" />
                          {aiDocumentListLabel}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {persistedDetailedAIReport && (
                <section className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-slate-200">Rapport IA persiste</h3>
                        <span className="badge-cyan">IA</span>
                        <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-[11px] text-blue-300">
                          Serveur
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Rapport IA detaille conserve cote serveur pour ce document.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() =>
                          navigate(
                            `/ai?tab=analyze&text=${encodeURIComponent(
                              persistedDetailedAIReport.inputText || persistedDetailedAIReport.reportText
                            )}&sourceDocId=${encodeURIComponent(doc.id)}&sourceDocTitle=${encodeURIComponent(doc.title)}`
                          )
                        }
                      >
                        <Sparkles className="h-4 w-4" />
                        Reouvrir dans IA
                      </button>
                      <button
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => navigate(aiDocumentListTarget)}
                      >
                        <Search className="h-4 w-4" />
                        {aiDocumentListLabel}
                      </button>
                      <button
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(persistedDetailedAIReport.reportText);
                            toast.success('Rapport IA copie');
                          } catch {
                            toast.error('Impossible de copier le rapport IA');
                          }
                        }}
                      >
                        <LinkIcon className="h-4 w-4" />
                        Copier le rapport
                      </button>
                      <button
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => {
                          const blob = new Blob([persistedDetailedAIReport.reportText], { type: 'text/plain;charset=utf-8;' });
                          const url = URL.createObjectURL(blob);
                          const anchor = document.createElement('a');
                          anchor.href = url;
                          anchor.download = `document-${doc.id}-rapport-ia-serveur.txt`;
                          anchor.click();
                          URL.revokeObjectURL(url);
                          toast.success('Rapport IA exporte');
                        }}
                      >
                        <FileText className="h-4 w-4" />
                        Export TXT
                      </button>
                      <button className="btn-danger px-3 py-2 text-xs" onClick={() => setShowResetAIModal(true)}>
                        <Trash2 className="h-4 w-4" />
                        Reinitialiser les insights IA
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 xl:grid-cols-3">
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Classification</p>
                      <p className="mt-2 text-sm font-semibold text-white">
                        {persistedDetailedAIReport.classification?.category || 'Non generee'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Resume</p>
                      <p className="mt-2 line-clamp-4 text-sm text-slate-300">
                        {persistedDetailedAIReport.summary?.summary || 'Aucun resume enregistre'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-black/10 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Entites detectees</p>
                      <p className="mt-2 text-sm font-semibold text-white">
                        {persistedDetailedAIReport.extraction?.entities.length ?? 0}
                      </p>
                    </div>
                  </div>
                </section>
              )}

              <section className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-200">Resume d'acces</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Capacites effectives sur ce document selon votre role et les partages accordes.
                    </p>
                  </div>
                  <span className="badge-blue">Permissions</span>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  <AccessBadge
                    label="Lecture"
                    enabled={Boolean(access?.canRead || access?.isOwner || access?.isAdmin)}
                    hint="Consultation du contenu et des metadonnees"
                  />
                  <AccessBadge
                    label="Modification"
                    enabled={Boolean(access?.canUpdate || access?.isOwner || access?.isAdmin)}
                    hint="Edition du titre, des tags et des attributs"
                  />
                  <AccessBadge
                    label="Suppression"
                    enabled={Boolean(access?.canDelete || access?.isOwner || access?.isAdmin)}
                    hint="Mise en corbeille puis suppression definitive"
                  />
                  <AccessBadge
                    label="Partage"
                    enabled={Boolean(access?.canShare || access?.isOwner || access?.isAdmin)}
                    hint="Accorder, modifier ou revoquer des acces"
                  />
                  <AccessBadge
                    label="Proprietaire"
                    enabled={Boolean(access?.isOwner)}
                    hint="Document cree ou possede par votre compte"
                  />
                  <AccessBadge
                    label="Administrateur"
                    enabled={Boolean(access?.isAdmin)}
                    hint="Privileges etendus au niveau plateforme"
                  />
                </div>
              </section>

              <section className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-200">Suivi du workflow</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Suivez l'etat de validation et les commentaires lies a ce document.
                    </p>
                  </div>
                  {workflow && (
                    <span className="badge-cyan">
                      {WORKFLOW_STATUS_LABELS[workflow.status]} - {WORKFLOW_STEP_LABELS[workflow.currentStep]}
                    </span>
                  )}
                </div>

                {doc.status === 'BROUILLON' ? (
                  <p className="mt-4 text-sm text-slate-500">
                    Le document est encore en brouillon. Soumettez-le pour validation afin de demarrer le workflow.
                  </p>
                ) : isLoadingWorkflow ? (
                  <div className="flex justify-center py-8">
                    <Spinner size="md" className="text-blue-400" />
                  </div>
                ) : workflow ? (
                  <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
                    <div className="space-y-3 rounded-2xl border border-white/10 bg-black/10 p-4">
                      {workflowAIStatus && (
                        <div
                          className={cn(
                            'rounded-xl border px-3 py-3',
                            workflowAIStatus.tone === 'amber' && 'border-amber-500/20 bg-amber-500/10',
                            workflowAIStatus.tone === 'emerald' && 'border-emerald-500/20 bg-emerald-500/10',
                            workflowAIStatus.tone === 'cyan' && 'border-cyan-500/20 bg-cyan-500/10'
                          )}
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Workflow + IA</p>
                              <p className="mt-1 text-sm font-semibold text-white">{workflowAIStatus.title}</p>
                              <p className="mt-1 text-xs text-slate-400">{workflowAIStatus.description}</p>
                            </div>
                            <button
                              type="button"
                              className="btn-secondary px-3 py-2 text-xs"
                              onClick={() => navigate(aiDocumentListTarget)}
                            >
                              <Sparkles className="h-4 w-4" />
                              {workflowAIStatus.ctaLabel}
                            </button>
                          </div>
                        </div>
                      )}

                      <WorkflowInfoRow label="Statut" value={WORKFLOW_STATUS_LABELS[workflow.status]} />
                      <WorkflowInfoRow label="Etape" value={WORKFLOW_STEP_LABELS[workflow.currentStep]} />
                      <WorkflowInfoRow label="Initie par" value={workflow.initiatorName || workflow.initiatedBy} />
                      <WorkflowInfoRow label="Assigne a" value={workflow.assigneeName || workflow.assignedTo || '-'} />
                      <WorkflowInfoRow label="Cree le" value={formatDateTime(workflow.createdAt)} />
                      <WorkflowInfoRow label="Derniere mise a jour" value={formatRelative(workflow.updatedAt)} />

                      {canReviewWorkflow && (
                        <div className="space-y-3 pt-3">
                          <div className="flex flex-wrap gap-2">
                            <button
                              className="btn-success px-3 py-2 text-xs"
                              disabled={isSubmittingWorkflowAction}
                              onClick={handleApproveWorkflow}
                            >
                              {isSubmittingWorkflowAction ? 'En cours...' : 'Approuver'}
                            </button>
                            <button
                              className="btn-danger px-3 py-2 text-xs"
                              disabled={isSubmittingWorkflowAction}
                              onClick={() => setShowRejectForm((prev) => !prev)}
                            >
                              Rejeter
                            </button>
                          </div>

                          {showRejectForm && (
                            <div className="space-y-2 rounded-xl border border-white/10 bg-white/5 p-3">
                              <textarea
                                rows={3}
                                className="input min-h-[90px] resize-y py-3"
                                value={rejectReason}
                                onChange={(event) => setRejectReason(event.target.value)}
                                placeholder="Preciser la raison du rejet..."
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  className="btn-secondary px-3 py-2 text-xs"
                                  onClick={() => {
                                    setShowRejectForm(false);
                                    setRejectReason('');
                                  }}
                                >
                                  Annuler
                                </button>
                                <button
                                  className="btn-danger px-3 py-2 text-xs"
                                  disabled={isSubmittingWorkflowAction || !rejectReason.trim()}
                                  onClick={handleRejectWorkflow}
                                >
                                  {isSubmittingWorkflowAction ? 'En cours...' : 'Confirmer le rejet'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 rounded-2xl border border-white/10 bg-black/10 p-4">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                        <MessageSquareMore className="h-4 w-4 text-blue-400" />
                        Commentaires
                      </div>

                      {workflowComments.length > 0 ? (
                        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
                          {workflowComments.map((comment) => (
                            <div key={comment.id} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm font-medium text-white">{comment.userName || comment.userId}</p>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    className="btn-secondary px-3 py-2 text-xs"
                                    onClick={() =>
                                      handleFocusActivityItem({
                                        id: `comment-${comment.id}`,
                                        kind: 'comment',
                                        title: 'Commentaire workflow',
                                        description: `${comment.userName || comment.userId}: ${comment.content}`,
                                        at: comment.createdAt,
                                      })
                                    }
                                  >
                                    Ouvrir dans Activite
                                  </button>
                                  <span className="text-[11px] text-slate-500">{formatDateTime(comment.createdAt)}</span>
                                </div>
                              </div>
                              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-400">{comment.content}</p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-slate-500">Aucun commentaire workflow pour le moment.</p>
                      )}

                      {canApproveWorkflow && (
                        <div className="space-y-2 pt-2">
                          <textarea
                            rows={3}
                            className="input min-h-[96px] resize-y py-3"
                            value={workflowComment}
                            onChange={(event) => setWorkflowComment(event.target.value)}
                            placeholder="Ajouter un commentaire de suivi..."
                          />
                          <div className="flex justify-end">
                            <button
                              className="btn-secondary px-3 py-2 text-xs"
                              disabled={isSubmittingComment || !workflowComment.trim()}
                              onClick={handleAddWorkflowComment}
                            >
                              {isSubmittingComment ? 'Ajout...' : 'Ajouter un commentaire'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-slate-500">
                    Aucun workflow detaille n'est disponible pour ce document pour le moment.
                  </p>
                )}
              </section>

              {canViewAudit && (
                <>
                  {aiAuditLogs.length > 0 && (
                    <section className="rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-slate-100">Activite IA</h3>
                            <span className="badge-cyan">IA</span>
                          </div>
                          <p className="mt-1 text-xs text-cyan-100/80">
                            {aiAuditLogs.length} evenement(s) IA trace(s) sur ce document.
                            {latestAIAuditLog ? ` Dernier: ${formatRelative(latestAIAuditLog.createdAt)}.` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="btn-secondary px-3 py-2 text-xs"
                          onClick={() => {
                            setActiveTab('activity');
                            setActivityFilter('audit');
                            setActivitySearch('IA');
                          }}
                        >
                          <Search className="h-4 w-4" />
                          Ouvrir dans Activite
                        </button>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-3">
                        <div className="rounded-xl border border-white/10 bg-black/10 px-4 py-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Enregistrements IA</p>
                          <p className="mt-2 text-lg font-semibold text-white">{aiAuditSummary.saved}</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-black/10 px-4 py-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rapports retires</p>
                          <p className="mt-2 text-lg font-semibold text-white">{aiAuditSummary.removed}</p>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-black/10 px-4 py-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reinitialisations</p>
                          <p className="mt-2 text-lg font-semibold text-white">{aiAuditSummary.reset}</p>
                        </div>
                      </div>

                      <div className="mt-4 space-y-3">
                        {aiAuditLogs.slice(0, 3).map((log) => (
                          <div key={log.id} className="rounded-xl border border-white/10 bg-black/10 px-4 py-3">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                              <div>
                                <p className="text-sm font-medium text-white">{formatAIAuditTitle(log)}</p>
                                <p className="mt-1 text-xs text-slate-400">
                                  {log.userName || log.userId || 'Systeme'} - {formatDateTime(log.createdAt)}
                                </p>
                              </div>
                              <span
                                className={cn(
                                  'rounded-full border px-2.5 py-1 text-[11px]',
                                  log.success
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                                )}
                              >
                                {log.success ? 'Succes' : 'Echec'}
                              </span>
                            </div>
                            {Object.keys(log.details ?? {}).length > 0 && (
                              <p className="mt-2 text-xs text-cyan-100/80">
                                {summarizeAIAuditDetails(log.details)}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                <section className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-200">Journal d'activite</h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Dernieres actions tracees sur ce document.
                      </p>
                    </div>
                    <span className="badge-blue">Audit</span>
                  </div>

                  {isLoadingAudit ? (
                    <div className="flex justify-center py-8">
                      <Spinner size="md" className="text-blue-400" />
                    </div>
                  ) : auditLogs.length > 0 ? (
                    <div className="mt-4 space-y-3">
                      {auditLogs.map((log) => (
                        <div key={log.id} className="rounded-xl border border-white/10 bg-black/10 px-4 py-3">
                          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                            <div>
                              <p className="text-sm font-medium text-white">{formatAuditAction(log.action)}</p>
                              <p className="mt-1 text-xs text-slate-500">
                                {log.userName || log.userId || 'Systeme'} - {formatDateTime(log.createdAt)}
                              </p>
                            </div>
                            <span
                              className={cn(
                                'rounded-full border px-2.5 py-1 text-[11px]',
                                log.success
                                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                  : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                              )}
                            >
                              {log.success ? 'Succes' : 'Echec'}
                            </span>
                            <button
                              type="button"
                              className="btn-secondary px-3 py-2 text-xs"
                              onClick={() =>
                                handleFocusActivityItem({
                                  id: `audit-${log.id}`,
                                  kind: 'audit',
                                  title: formatAuditAction(log.action),
                                  description: log.userName || log.userId || 'Systeme',
                                  at: log.createdAt,
                                  success: log.success,
                                  details: log.details,
                                })
                              }
                            >
                              Ouvrir dans Activite
                            </button>
                          </div>

                          {Object.keys(log.details ?? {}).length > 0 && (
                            <pre className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-white/5 p-3 text-[11px] text-slate-400">
                              {JSON.stringify(log.details, null, 2)}
                            </pre>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-4 text-sm text-slate-500">
                      Aucun evenement d'audit recent n'est disponible pour ce document.
                    </p>
                  )}
                </section>
                </>
              )}
            </div>
          )}
          {activeTab === 'versions' && <VersionHistory documentId={doc.id} />}
          {activeTab === 'activity' && (
            <section id="document-activity-top" className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-200">Timeline du document</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Vue chronologique des evenements d'audit et des commentaires workflow sur {activityRangeLabel.toLowerCase()}.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={handleScrollToActivityTop}>
                    Remonter en haut
                  </button>
                  <div className="flex overflow-hidden rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setActivityRange('all')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activityRange === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      Tout
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivityRange('1d')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activityRange === '1d' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      24h
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivityRange('7d')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activityRange === '7d' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      7j
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivityRange('30d')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activityRange === '30d' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      30j
                    </button>
                  </div>
                  {visibleAuditItemIds.length > 0 && (
                    <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={handleToggleVisibleAuditDetails}>
                      {allVisibleAuditDetailsExpanded ? 'Masquer details audit' : 'Afficher details audit'}
                    </button>
                  )}
                  <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={handleResetActivityView}>
                    Reinitialiser
                  </button>
                  <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={handleExportActivity}>
                    Exporter JSON
                  </button>
                  <span className="badge-blue">{filteredActivityItems.length} evenement(s)</span>
                  <div className="flex overflow-hidden rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setActivitySort('newest')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activitySort === 'newest' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      Plus recent
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivitySort('oldest')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activitySort === 'oldest' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      Plus ancien
                    </button>
                  </div>
                  <div className="flex overflow-hidden rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setActivityFilter('all')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activityFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      Tout
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivityFilter('audit')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activityFilter === 'audit' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      Audit
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivityFilter('workflow')}
                      className={cn(
                        'px-3 py-1.5 text-xs transition-colors',
                        activityFilter === 'workflow' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      )}
                    >
                      Workflow
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <ActivityStatCard
                  label="Evenements"
                  value={activitySummary.total}
                  subtitle={latestActivityItem ? `Dernier: ${formatRelative(latestActivityItem.at)}` : 'Aucun evenement'}
                  detail={latestActivityItem?.title}
                  targeted={selectedActivityItemId !== '' && selectedActivityItemId === latestActivityItem?.id}
                  tone="blue"
                  active={activityFilter === 'all' && !activityFailuresOnly}
                  onClick={() => {
                    setActivityFailuresOnly(false);
                    setActivityFilter('all');
                    if (latestActivityItem) {
                      handleFocusActivityItem(latestActivityItem);
                    }
                  }}
                />
                <ActivityStatCard
                  label="Audit"
                  value={activitySummary.audits}
                  subtitle={latestAuditItem ? `Dernier: ${formatRelative(latestAuditItem.at)}` : 'Aucun audit'}
                  detail={latestAuditItem?.title}
                  targeted={selectedActivityItemId !== '' && selectedActivityItemId === latestAuditItem?.id}
                  tone="cyan"
                  active={activityFilter === 'audit' && !activityFailuresOnly}
                  onClick={() => {
                    setActivityFailuresOnly(false);
                    setActivityFilter('audit');
                    if (latestAuditItem) {
                      handleFocusActivityItem(latestAuditItem);
                    }
                  }}
                />
                <ActivityStatCard
                  label="Workflow"
                  value={activitySummary.workflow}
                  subtitle={
                    latestWorkflowCommentItem
                      ? `Dernier: ${formatRelative(latestWorkflowCommentItem.at)}`
                      : 'Aucun commentaire'
                  }
                  detail={latestWorkflowCommentItem?.description}
                  targeted={selectedActivityItemId !== '' && selectedActivityItemId === latestWorkflowCommentItem?.id}
                  tone="violet"
                  active={activityFilter === 'workflow' && !activityFailuresOnly}
                  onClick={() => {
                    setActivityFailuresOnly(false);
                    setActivityFilter('workflow');
                    if (latestWorkflowCommentItem) {
                      handleFocusActivityItem(latestWorkflowCommentItem);
                    }
                  }}
                />
                <ActivityStatCard
                  label="Echecs audit"
                  value={activitySummary.failures}
                  subtitle={latestFailedAuditItem ? `Dernier: ${formatRelative(latestFailedAuditItem.at)}` : 'Aucun echec'}
                  detail={latestFailedAuditItem?.title}
                  targeted={selectedActivityItemId !== '' && selectedActivityItemId === latestFailedAuditItem?.id}
                  tone="rose"
                  active={activityFailuresOnly}
                  onClick={() => {
                    setActivityFilter('audit');
                    setActivityFailuresOnly((prev) => !prev);
                    if (latestFailedAuditItem) {
                      handleFocusActivityItem(latestFailedAuditItem);
                    }
                  }}
                />
              </div>
              <p className="text-xs text-slate-400">
                Resume calcule sur {activityRangeLabel.toLowerCase()}
                {activitySearch.trim() ? ` et la recherche "${activitySearch.trim()}"` : ''}.
              </p>
              {latestFailedAuditItem && (
                <div className="flex flex-col gap-3 rounded-2xl border border-rose-500/20 bg-rose-500/10 px-4 py-3 text-xs text-rose-100 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p>Dernier echec audit: {formatDateTime(latestFailedAuditItem.at)}.</p>
                      {selectedActivityItemId === latestFailedAuditItem.id && (
                        <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white">
                          Evenement cible
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-white">{latestFailedAuditItem.title}</p>
                    <p className="mt-1 text-xs text-rose-100/80">{latestFailedAuditItem.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => {
                        setActivityFilter('audit');
                        setActivityFailuresOnly(true);
                        handleFocusActivityItem(latestFailedAuditItem);
                      }}
                    >
                      Ouvrir le dernier echec
                    </button>
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => void handleCopyActivityItemLink(latestFailedAuditItem)}
                    >
                      Copier le lien
                    </button>
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => void handleCopyActivityItem(latestFailedAuditItem)}
                    >
                      Copier
                    </button>
                  </div>
                </div>
              )}
              {latestWorkflowCommentItem && (
                <div className="flex flex-col gap-3 rounded-2xl border border-violet-500/20 bg-violet-500/10 px-4 py-3 text-xs text-violet-100 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p>Dernier commentaire workflow: {formatDateTime(latestWorkflowCommentItem.at)}.</p>
                      {selectedActivityItemId === latestWorkflowCommentItem.id && (
                        <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] text-white">
                          Evenement cible
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm font-medium text-white">{latestWorkflowCommentItem.title}</p>
                    <p className="mt-1 line-clamp-2 text-xs text-violet-100/80">{latestWorkflowCommentItem.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => {
                        setActivityFailuresOnly(false);
                        setActivityFilter('workflow');
                        handleFocusActivityItem(latestWorkflowCommentItem);
                      }}
                    >
                      Ouvrir le dernier commentaire
                    </button>
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => void handleCopyActivityItemLink(latestWorkflowCommentItem)}
                    >
                      Copier le lien
                    </button>
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => void handleCopyActivityItem(latestWorkflowCommentItem)}
                    >
                      Copier
                    </button>
                  </div>
                </div>
              )}
              {activityBounds.oldest && activityBounds.newest && (
                <div className="flex flex-col gap-2 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
                  <p>
                    Periode visible: de {formatDateTime(activityBounds.oldest.at)} a {formatDateTime(activityBounds.newest.at)}.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => handleFocusActivityItem(activityBounds.oldest)}
                    >
                      Premier evenement
                    </button>
                    <button
                      type="button"
                      className="btn-secondary px-3 py-2 text-xs"
                      onClick={() => handleFocusActivityItem(activityBounds.newest)}
                    >
                      Dernier evenement
                    </button>
                  </div>
                </div>
              )}

              <div className="max-w-md">
                <label className="label">Recherche dans l'activite</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    className="input h-10 pl-9 pr-10"
                    value={activitySearch}
                    onChange={(event) => setActivitySearch(event.target.value)}
                    placeholder="Rechercher une action, un auteur ou un commentaire"
                  />
                  {activitySearch && (
                    <button
                      type="button"
                      onClick={() => setActivitySearch('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                      aria-label="Effacer la recherche"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {activityChips.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {activityChips.map((chip) => (
                    <button
                      key={chip.key}
                      type="button"
                      onClick={chip.clear}
                      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300 transition-colors hover:border-blue-500/30 hover:text-white"
                    >
                      <span>{chip.label}</span>
                      <X className="h-3 w-3" />
                    </button>
                  ))}
                </div>
              )}

              {selectedActivityItemAny && (
                <div className="rounded-2xl border border-blue-500/20 bg-blue-500/10 px-4 py-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-blue-300">Evenement cible</p>
                      <p className="mt-1 text-sm font-medium text-white">{selectedActivityItemAny.title}</p>
                      <p className="mt-1 text-xs text-slate-300">
                        {selectedActivityItemAny.kind === 'audit' ? 'Audit' : 'Workflow'} · {formatDateTime(selectedActivityItemAny.at)}
                      </p>
                      {selectedActivityItemVisible && selectedActivityItemIndex >= 0 && (
                        <p className="mt-1 text-xs text-slate-400">
                          Position {selectedActivityItemIndex + 1} sur {filteredActivityItems.length}
                        </p>
                      )}
                      {selectedActivityItemVisible && (previousActivityItem || nextActivityItem) && (
                        <p className="mt-1 text-xs text-slate-400">Raccourci: `Alt` + `↑` / `↓` pour naviguer.</p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={handleToggleFocusedActivity}
                      >
                        {activityFocusedOnly ? 'Afficher toute la timeline' : "Afficher seulement l'evenement"}
                      </button>
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        disabled={!previousActivityItem}
                        onClick={() => previousActivityItem && handleFocusActivityItem(previousActivityItem)}
                      >
                        Precedent
                      </button>
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        disabled={!nextActivityItem}
                        onClick={() => nextActivityItem && handleFocusActivityItem(nextActivityItem)}
                      >
                        Suivant
                      </button>
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => void handleCopyActivityItemLink(selectedActivityItemAny)}
                      >
                        Copier le lien
                      </button>
                      <button
                        type="button"
                        className="btn-secondary px-3 py-2 text-xs"
                        onClick={() => setSelectedActivityItemId('')}
                      >
                        Retirer le ciblage
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {selectedActivityItemId && !selectedActivityItemVisible && (
                <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-amber-200">
                      L'evenement cible n'est pas visible avec les filtres actuels.
                    </p>
                    <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={handleRevealSelectedActivityItem}>
                      Afficher l'evenement cible
                    </button>
                  </div>
                </div>
              )}

              {(isLoadingAudit || isLoadingWorkflow) && (
                <div className="flex justify-center py-8">
                  <Spinner size="md" className="text-blue-400" />
                </div>
              )}

              {!isLoadingAudit && !isLoadingWorkflow && filteredActivityItems.length === 0 && (
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-8 text-center">
                  <p className="text-sm text-slate-400">
                    Aucun evenement ne correspond aux filtres selectionnes pour {activityRangeLabel.toLowerCase()}.
                  </p>
                </div>
              )}

              {!isLoadingAudit && !isLoadingWorkflow && filteredActivityItems.length > 0 && (
                <div className="space-y-3">
                  {filteredActivityItems.map((item) => (
                    <div
                      key={item.id}
                      id={`activity-item-${item.id}`}
                      className={cn(
                        'rounded-2xl border border-white/8 bg-white/[0.03] p-4',
                        selectedActivityItemId === item.id && 'border-blue-500/40 bg-blue-500/10'
                      )}
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-white">{item.title}</p>
                            <span
                              className={cn(
                                'rounded-full border px-2.5 py-1 text-[11px]',
                                item.kind === 'audit'
                                  ? 'border-blue-500/30 bg-blue-500/10 text-blue-300'
                                  : 'border-violet-500/30 bg-violet-500/10 text-violet-300'
                              )}
                            >
                              {item.kind === 'audit' ? 'Audit' : 'Workflow'}
                            </span>
                            {item.kind === 'audit' && (
                              <span
                                className={cn(
                                  'rounded-full border px-2.5 py-1 text-[11px]',
                                  item.success
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                                )}
                              >
                                {item.success ? 'Succes' : 'Echec'}
                              </span>
                            )}
                          </div>
                          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-400">{item.description}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            onClick={() => handleFocusActivityItem(item)}
                          >
                            Cibler
                          </button>
                          {selectedActivityItemId === item.id && (
                            <button
                              type="button"
                              className="btn-secondary px-3 py-2 text-xs"
                              onClick={() => setSelectedActivityItemId('')}
                            >
                              Retirer le ciblage
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            onClick={() => void handleCopyActivityItemLink(item)}
                          >
                            Copier le lien
                          </button>
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            onClick={() => void handleCopyActivityItem(item)}
                          >
                            Copier
                          </button>
                          <span className="text-xs text-slate-500">{formatDateTime(item.at)}</span>
                        </div>
                      </div>

                      {item.kind === 'audit' && item.details && Object.keys(item.details).length > 0 && (
                        <div className="mt-3">
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            onClick={() => toggleActivityDetails(item.id)}
                          >
                            {expandedActivityIds.includes(item.id) ? 'Masquer les details' : 'Afficher les details'}
                          </button>

                          {expandedActivityIds.includes(item.id) && (
                            <pre className="mt-3 overflow-x-auto rounded-lg border border-white/10 bg-black/10 p-3 text-[11px] text-slate-500">
                              {JSON.stringify(item.details, null, 2)}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      </section>

      <Modal open={showDeleteModal} onClose={() => setShowDeleteModal(false)} title="Confirmer la suppression">
        <p className="mb-5 text-sm text-slate-400">
          Etes-vous sur de vouloir supprimer le document <strong className="text-white">"{doc.title}"</strong> ? Cette action est irreversible.
        </p>
        <div className="flex justify-end gap-2">
          <button className="btn-secondary px-3 py-2 text-xs" onClick={() => setShowDeleteModal(false)}>
            Annuler
          </button>
          <button className="btn-danger px-3 py-2 text-xs" onClick={handleDelete}>
            Supprimer
          </button>
        </div>
      </Modal>

      <Modal
        open={showHardDeleteModal}
        onClose={() => setShowHardDeleteModal(false)}
        title="Confirmer la suppression definitive"
      >
        <p className="mb-5 text-sm text-slate-400">
          Voulez-vous supprimer definitivement le document <strong className="text-white">"{doc.title}"</strong> ?
          Cette action retire le document de la corbeille et ne pourra pas etre annulee.
        </p>
        <div className="flex justify-end gap-2">
          <button className="btn-secondary px-3 py-2 text-xs" onClick={() => setShowHardDeleteModal(false)}>
            Annuler
          </button>
          <button className="btn-danger px-3 py-2 text-xs" onClick={handleHardDelete}>
            Supprimer definitivement
          </button>
        </div>
      </Modal>

      <Modal open={showResetAIModal} onClose={() => setShowResetAIModal(false)} title="Reinitialiser les insights IA">
        <div className="space-y-4">
          <p className="text-sm text-slate-300">
            Cette action supprimera le rapport IA detaille ainsi que les insights IA persistés sur ce document.
          </p>
          <p className="text-xs text-slate-500">
            Le cache local, le resume IA, la categorie IA et le rapport detaille serveur seront retires. Cette action est
            pensee pour un nettoyage complet du contexte IA du document.
          </p>
          <div className="flex justify-end gap-2">
            <button className="btn-secondary px-3 py-2 text-xs" onClick={() => setShowResetAIModal(false)}>
              Annuler
            </button>
            <button className="btn-danger px-3 py-2 text-xs" onClick={() => void handleResetDocumentAIInsights()}>
              Reinitialiser completement
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={showEditModal} onClose={() => setShowEditModal(false)} title="Modifier les metadonnees">
        <div className="space-y-4">
          <div>
            <label className="label">Titre</label>
            <input
              type="text"
              className="input h-10"
              value={metadataForm?.title ?? ''}
              onChange={(event) =>
                setMetadataForm((prev) => ({
                  ...(prev ?? createMetadataForm(doc)),
                  title: event.target.value,
                }))
              }
              placeholder="Titre du document"
            />
          </div>

          <div>
            <label className="label">Description</label>
            <textarea
              rows={4}
              className="input min-h-[112px] resize-y py-3"
              value={metadataForm?.description ?? ''}
              onChange={(event) =>
                setMetadataForm((prev) => ({
                  ...(prev ?? createMetadataForm(doc)),
                  description: event.target.value,
                }))
              }
              placeholder="Ajouter un contexte ou un resume"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Categorie</label>
              <select
                className="select"
                value={metadataForm?.category ?? doc.category}
                onChange={(event) =>
                  setMetadataForm((prev) => ({
                    ...(prev ?? createMetadataForm(doc)),
                    category: event.target.value as DocumentCategory,
                  }))
                }
              >
                {CATEGORY_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Confidentialite</label>
              <select
                className="select"
                value={metadataForm?.confidentialityLevel ?? doc.confidentialityLevel}
                onChange={(event) =>
                  setMetadataForm((prev) => ({
                    ...(prev ?? createMetadataForm(doc)),
                    confidentialityLevel: event.target.value as ConfidentialityLevel,
                  }))
                }
              >
                {CONFIDENTIALITY_OPTIONS.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Tags</label>
            <TagInput
              tags={metadataForm?.tags ?? []}
              onChange={(tags) =>
                setMetadataForm((prev) => ({
                  ...(prev ?? createMetadataForm(doc)),
                  tags,
                }))
              }
              placeholder="Ajouter un tag..."
            />
            <p className="mt-2 text-xs text-slate-500">Appuyez sur Entrer ou une virgule pour ajouter un tag.</p>
          </div>

          <div className="flex justify-end gap-2">
            <button
              className="btn-secondary px-3 py-2 text-xs"
              onClick={() => {
                resetMetadataForm();
                setShowEditModal(false);
              }}
            >
              Annuler
            </button>
            <button className="btn-secondary px-3 py-2 text-xs" onClick={resetMetadataForm} type="button">
              Reinitialiser
            </button>
            <button
              className="btn-primary px-3 py-2 text-xs"
              disabled={isSavingMetadata || !metadataForm?.title?.trim()}
              onClick={handleSaveMetadata}
            >
              {isSavingMetadata ? 'Enregistrement...' : 'Enregistrer'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={showShareModal} onClose={() => setShowShareModal(false)} title="Partager le document">
        <div className="space-y-4">
          {canShareDocument && (
            <div>
              <label className="label">Recherche utilisateur</label>
              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  className="input h-10 pl-9 pr-10"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Rechercher par email ou nom"
                  disabled={isEditingShare}
                />
                {userSearch && !isEditingShare && (
                  <button
                    type="button"
                    onClick={() => setUserSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                    aria-label="Effacer la recherche"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <label className="label">Utilisateur cible</label>
              <select
                className="select"
                value={targetUserId}
                onChange={(e) => {
                  setTargetUserId(e.target.value);
                  if (editingUserId && e.target.value !== editingUserId) {
                    setEditingUserId(null);
                  }
                }}
                disabled={isEditingShare}
              >
                <option value="">Selectionner un utilisateur</option>
                {availableUsers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.email}
                    {user.firstName || user.lastName ? ` - ${`${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()}` : ''}
                  </option>
                ))}
              </select>
              {isEditingShare && (
                <p className="mt-2 text-xs text-slate-500">Mode edition active pour cet acces partage.</p>
              )}
              {!isEditingShare && availableUsers.length > 0 && (
                <p className="mt-2 text-xs text-slate-500">
                  {availableUsers.length} utilisateur(s) actif(s) disponible(s) dans la liste.
                </p>
              )}
              {!isEditingShare && availableUsers.length === 0 && (
                <p className="mt-2 text-xs text-slate-500">Aucun utilisateur actif ne correspond a la recherche.</p>
              )}
            </div>
          )}

          {selectedUser && (
            <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Utilisateur selectionne</p>
              <p className="mt-1 text-sm font-medium text-white">{selectedUser.email}</p>
              {(selectedUser.firstName || selectedUser.lastName) && (
                <p className="mt-1 text-xs text-slate-400">{`${selectedUser.firstName ?? ''} ${selectedUser.lastName ?? ''}`.trim()}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300">
                  Role: {selectedUser.role}
                </span>
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px]',
                    selectedUser.status === 'ACTIVE'
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                  )}
                >
                  Statut: {selectedUser.status}
                </span>
              </div>
            </div>
          )}

          {canShareDocument && (
            <div>
              <label className="label">Expiration du partage</label>
              <input
                type="datetime-local"
                className="input h-10"
                value={shareExpiresAt}
                onChange={(e) => setShareExpiresAt(e.target.value)}
              />
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-xs"
                  onClick={() => setShareExpiresAt(addDaysToLocalDateTime(1))}
                >
                  24h
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-xs"
                  onClick={() => setShareExpiresAt(addDaysToLocalDateTime(7))}
                >
                  7 jours
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-xs"
                  onClick={() => setShareExpiresAt(addDaysToLocalDateTime(30))}
                >
                  30 jours
                </button>
                <button
                  type="button"
                  className="btn-secondary px-3 py-2 text-xs"
                  onClick={() => setShareExpiresAt('')}
                >
                  Illimite
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">Laissez vide pour garder un acces sans date limite.</p>
              {hasExpiredShareDate && (
                <p className="mt-2 text-xs text-rose-300">La date d'expiration doit etre dans le futur.</p>
              )}
            </div>
          )}

          {canShareDocument && (
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Droits a accorder</p>

              <div className="grid gap-2 sm:grid-cols-3">
                <PermissionToggle
                  label="Modification"
                  checked={sharePermissions.canUpdate}
                  onChange={(checked) =>
                    setSharePermissions((prev) => ({
                      ...prev,
                      canUpdate: checked,
                    }))
                  }
                />
                <PermissionToggle
                  label="Suppression"
                  checked={sharePermissions.canDelete}
                  onChange={(checked) =>
                    setSharePermissions((prev) => ({
                      ...prev,
                      canDelete: checked,
                    }))
                  }
                />
                <PermissionToggle
                  label="Partage"
                  checked={sharePermissions.canShare}
                  onChange={(checked) =>
                    setSharePermissions((prev) => ({
                      ...prev,
                      canShare: checked,
                    }))
                  }
                />
              </div>

              <p className="text-xs text-slate-500">La lecture est toujours incluse dans un partage.</p>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Acces deja accordes</p>
            {isLoadingShares ? (
              <p className="text-sm text-slate-500">Chargement des acces...</p>
            ) : sharedAccesses.length > 0 ? (
              <div className="space-y-2">
                {sortedSharedAccesses.map((sharedAccess) => {
                  const sharedUser = users.find((user) => user.id === sharedAccess.userId);
                  const expirationState = getExpirationState(sharedAccess.expiresAt);

                  return (
                    <div
                      key={sharedAccess.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-white">{sharedUser?.email ?? sharedAccess.userId}</p>
                          {expirationState === 'none' && (
                            <span className="rounded-full border border-blue-500/30 bg-blue-500/10 px-2 py-0.5 text-[11px] text-blue-300">
                              Permanent
                            </span>
                          )}
                          {expirationState === 'soon' && (
                            <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                              Expire bientot
                            </span>
                          )}
                          {expirationState === 'expired' && (
                            <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[11px] text-rose-300">
                              Expire
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Lecture
                          {sharedAccess.canUpdate ? ' · Modification' : ''}
                          {sharedAccess.canDelete ? ' · Suppression' : ''}
                          {sharedAccess.canShare ? ' · Partage' : ''}
                        </p>
                        {sharedAccess.expiresAt ? (
                          <p className="mt-1 text-xs text-slate-500">
                            Expire le {new Date(sharedAccess.expiresAt).toLocaleString('fr-FR')}
                          </p>
                        ) : (
                          <p className="mt-1 text-xs text-slate-500">Aucune expiration</p>
                        )}
                      </div>

                      {canShareDocument && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="btn-secondary px-3 py-2 text-xs"
                            onClick={() => handleEditShare(sharedAccess)}
                          >
                            Modifier
                          </button>
                          <button
                            type="button"
                            className="btn-danger px-3 py-2 text-xs"
                            onClick={() => void handleRevokeAccess(sharedAccess.userId)}
                          >
                            Revoquer
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Aucun acces partage pour le moment.</p>
            )}
          </div>

          <div className="flex justify-end gap-2">
            {isEditingShare && (
              <button className="btn-secondary px-3 py-2 text-xs" onClick={resetShareForm}>
                Annuler l'edition
              </button>
            )}
            <button className="btn-secondary px-3 py-2 text-xs" onClick={() => setShowShareModal(false)}>
              Annuler
            </button>
            {canShareDocument && (
              <button
                className="btn-primary px-3 py-2 text-xs"
                disabled={!targetUserId || isSharing || hasExpiredShareDate}
                onClick={handleShare}
              >
                {isSharing ? (isEditingShare ? 'Mise a jour...' : 'Partage...') : isEditingShare ? 'Mettre a jour' : 'Partager'}
              </button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

function PermissionToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-slate-300">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-white/10 bg-transparent text-blue-500 focus:ring-blue-500"
      />
    </label>
  );
}

function WorkflowInfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-white">{value}</span>
    </div>
  );
}

function AccessBadge({
  label,
  enabled,
  hint,
}: {
  label: string;
  enabled: boolean;
  hint: string;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border px-4 py-3',
        enabled ? 'border-emerald-500/25 bg-emerald-500/10' : 'border-white/10 bg-black/10'
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-white">{label}</span>
        <span
          className={cn(
            'rounded-full border px-2.5 py-1 text-[11px]',
            enabled
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
          )}
        >
          {enabled ? 'Autorise' : 'Non autorise'}
        </span>
      </div>
      <p className="mt-2 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

function AIComparisonCard({
  label,
  currentValue,
  nextValue,
  changed,
  multiline = false,
}: {
  label: string;
  currentValue: string;
  nextValue: string;
  changed: boolean;
  multiline?: boolean;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border p-4',
        changed ? 'border-blue-500/25 bg-blue-500/10' : 'border-white/10 bg-black/10'
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
        <span
          className={cn(
            'rounded-full border px-2.5 py-1 text-[11px]',
            changed
              ? 'border-blue-500/30 bg-blue-500/10 text-blue-300'
              : 'border-slate-500/30 bg-slate-500/10 text-slate-400'
          )}
        >
          {changed ? 'Suggestion disponible' : 'Deja coherent'}
        </span>
      </div>

      <div className="space-y-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Etat actuel</p>
          <p className={cn('mt-1 text-sm text-slate-300', multiline && 'whitespace-pre-wrap')}>{currentValue}</p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Suggestion IA</p>
          <p className={cn('mt-1 text-sm text-white', multiline && 'whitespace-pre-wrap')}>{nextValue}</p>
        </div>
      </div>
    </div>
  );
}

function AISelectionChip({
  label,
  checked,
  onClick,
}: {
  label: string;
  checked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-full border px-3 py-1.5 text-xs transition-colors',
        checked
          ? 'border-blue-400/40 bg-blue-500/20 text-blue-100'
          : 'border-white/10 bg-black/10 text-slate-400 hover:text-slate-200'
      )}
    >
      {checked ? 'Inclure' : 'Ignorer'}: {label}
    </button>
  );
}

function ActivityStatCard({
  label,
  value,
  subtitle,
  detail,
  targeted,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: number;
  subtitle?: string;
  detail?: string;
  targeted?: boolean;
  tone: 'blue' | 'cyan' | 'violet' | 'rose';
  active?: boolean;
  onClick?: () => void;
}) {
  const toneClass =
    tone === 'blue'
      ? 'border-blue-500/20 bg-blue-500/10 text-blue-300'
      : tone === 'cyan'
        ? 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300'
        : tone === 'violet'
          ? 'border-violet-500/20 bg-violet-500/10 text-violet-300'
          : 'border-rose-500/20 bg-rose-500/10 text-rose-300';

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'w-full rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-colors',
        active && 'border-blue-500/30 bg-blue-500/10'
      )}
    >
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <div className="mt-3 flex items-center justify-between">
        <p className="text-2xl font-bold text-white">{value}</p>
        <span className={cn('rounded-full border px-2.5 py-1 text-[11px]', toneClass)}>{label}</span>
      </div>
      {targeted && (
        <p className="mt-2 text-xs font-medium text-blue-300">Evenement cible actif</p>
      )}
      {subtitle && <p className="mt-2 text-xs text-slate-400">{subtitle}</p>}
      {detail && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{detail}</p>}
    </button>
  );
}

function formatAuditAction(action: string): string {
  return action
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'border-b-2 px-4 py-3 text-sm font-semibold transition-colors',
        active ? 'border-blue-500 text-blue-300' : 'border-transparent text-slate-500 hover:text-slate-300'
      )}
    >
      {children}
    </button>
  );
}
