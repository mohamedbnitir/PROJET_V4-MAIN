import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Grid3X3, List, Upload, Filter, Search, X, Dot, RotateCcw, Trash2 } from 'lucide-react';

import { Pagination } from '@/components/common/Pagination';
import { DocumentTable } from '@/components/documents/DocumentTable';
import { DocumentCard } from '@/components/documents/DocumentCard';

import { useDocuments } from '@/hooks/useDocuments';
import { usePermissions } from '@/hooks/usePermissions';
import { documentService } from '@/services/documentService';
import type { Document } from '@/types/document.types';

import { CATEGORY_LABELS, STATUS_LABELS, CONFIDENTIALITY_LABELS } from '@/utils/constants';
import type { DocumentCategory, DocumentStatus, ConfidentialityLevel } from '@/types/document.types';
import { cn } from '@/utils/helpers';
import { hasAIEnrichment, isAIApplied, needsAIReview } from '@/utils/documentAI';
import { buildDocumentAIAnalytics } from '@/utils/documentAIAnalytics';
import { buildDocumentDistributionAnalytics } from '@/utils/documentDistributionAnalytics';
import { buildDocumentQualityAnalytics } from '@/utils/documentQualityAnalytics';
import toast from 'react-hot-toast';

type ViewMode = 'table' | 'grid';
type DocumentsMode = 'all' | 'shared' | 'trash';
type QualityFilter = 'described' | 'tagged' | 'versioned' | 'indexed' | 'to-enrich';
type AIFilter = 'enriched' | 'applied' | 'to-review';
type AIDetailFilter = 'summary' | 'category';

const DOCUMENT_CATEGORIES = Object.keys(CATEGORY_LABELS) as DocumentCategory[];
const DOCUMENT_STATUSES = Object.keys(STATUS_LABELS) as DocumentStatus[];
const DOCUMENT_CONFIDENTIALITIES = Object.keys(CONFIDENTIALITY_LABELS) as ConfidentialityLevel[];
const DOCUMENT_QUALITY_FILTERS: QualityFilter[] = ['described', 'tagged', 'versioned', 'indexed', 'to-enrich'];

const QUALITY_LABELS: Record<QualityFilter, string> = {
  described: 'Avec description',
  tagged: 'Avec tags',
  versioned: 'Multiversions',
  indexed: 'Bien indexes',
  'to-enrich': 'A enrichir',
};

const QUALITY_DESCRIPTIONS: Record<QualityFilter, string> = {
  described: 'Documents avec une description renseignee',
  tagged: 'Documents avec un ou plusieurs tags',
  versioned: 'Documents ayant deja connu plusieurs versions',
  indexed: 'Documents avec description et tags',
  'to-enrich': 'Documents a enrichir sur la qualite des metadonnees',
};

const QUALITY_SORT_HINTS: Record<QualityFilter, string> = {
  described: 'Tri par descriptions les plus riches puis mise a jour recente',
  tagged: 'Tri par nombre de tags puis mise a jour recente',
  versioned: 'Tri par version la pluqs elevee puis mise a jour recente',
  indexed: 'Tri par niveau d indexation puis mise a jour recente',
  'to-enrich': 'Tri par dossiers les moins complets en premier',
};

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="badge-gray inline-flex items-center gap-1.5">
      {label}
      <button
        type="button"
        onClick={onClear}
        className="rounded-full p-0.5 hover:bg-white/10"
        aria-label="Supprimer filtre"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function setQualityParam(searchParams: URLSearchParams, setSearchParams: ReturnType<typeof useSearchParams>[1], quality?: QualityFilter) {
  const nextParams = new URLSearchParams(searchParams);

  if (quality) {
    nextParams.set('quality', quality);
  } else {
    nextParams.delete('quality');
  }

  setSearchParams(nextParams, { replace: true });
}

function setAIQualityParams(
  searchParams: URLSearchParams,
  setSearchParams: ReturnType<typeof useSearchParams>[1],
  ai?: AIFilter,
  quality?: QualityFilter
) {
  const nextParams = new URLSearchParams(searchParams);

  if (ai) {
    nextParams.set('ai', ai);
  } else {
    nextParams.delete('ai');
  }

  if (quality) {
    nextParams.set('quality', quality);
  } else {
    nextParams.delete('quality');
  }

  setSearchParams(nextParams, { replace: true });
}

export function DocumentsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canUpload } = usePermissions();
  const initialMode = searchParams.get('mode');

  const {
    documents,
    total,
    filters,
    isLoading,
    search,
    changePage,
    applyFilters,
    resetFilters,
  } = useDocuments();

  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [showFilters, setShowFilters] = useState(false);
  const [mode, setMode] = useState<DocumentsMode>(
    initialMode === 'shared' || initialMode === 'trash' ? initialMode : 'all'
  );
  const [sharedDocuments, setSharedDocuments] = useState<Document[]>([]);
  const [sharedLoading, setSharedLoading] = useState(false);
  const [deletedDocuments, setDeletedDocuments] = useState<Document[]>([]);
  const [deletedLoading, setDeletedLoading] = useState(false);

  const urlSearch = searchParams.get('search') ?? '';
  const urlCategory = searchParams.get('category');
  const urlStatus = searchParams.get('status');
  const urlConfidentiality = searchParams.get('confidentiality');
  const urlQuality = searchParams.get('quality');
  const urlAI = searchParams.get('ai');
  const urlAIDetail = searchParams.get('aiDetail');
  const qualityFilter = DOCUMENT_QUALITY_FILTERS.includes(urlQuality as QualityFilter) ? (urlQuality as QualityFilter) : undefined;
  const aiFilter: AIFilter | undefined =
    urlAI === 'enriched' || urlAI === 'applied' || urlAI === 'to-review' ? urlAI : undefined;
  const aiDetailFilter: AIDetailFilter | undefined =
    urlAIDetail === 'summary' || urlAIDetail === 'category' ? urlAIDetail : undefined;
  const [searchValue, setSearchValue] = useState(urlSearch);

  useEffect(() => {
    setSearchValue(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    const nextMode = searchParams.get('mode');
    setMode(nextMode === 'shared' || nextMode === 'trash' ? nextMode : 'all');
  }, [searchParams]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      const normalized = searchValue.trim();
      const current = filters.search ?? '';

      if (normalized === current) return;

      search(normalized);

      const nextParams = new URLSearchParams(searchParams);

      if (normalized) {
        nextParams.set('search', normalized);
      } else {
        nextParams.delete('search');
      }

      setSearchParams(nextParams, { replace: true });
    }, 250);

    return () => window.clearTimeout(t);
  }, [searchValue, search, filters.search, searchParams, setSearchParams]);

  useEffect(() => {
    const normalized = urlSearch.trim();
    const current = filters.search ?? '';

    if (normalized !== current) {
      search(normalized);
    }
  }, [urlSearch, filters.search, search]);

  useEffect(() => {
    const nextCategory = DOCUMENT_CATEGORIES.includes(urlCategory as DocumentCategory)
      ? (urlCategory as DocumentCategory)
      : undefined;
    const nextStatus = DOCUMENT_STATUSES.includes(urlStatus as DocumentStatus)
      ? (urlStatus as DocumentStatus)
      : undefined;
    const nextConfidentiality = DOCUMENT_CONFIDENTIALITIES.includes(urlConfidentiality as ConfidentialityLevel)
      ? (urlConfidentiality as ConfidentialityLevel)
      : undefined;

    if (
      nextCategory !== filters.category ||
      nextStatus !== filters.status ||
      nextConfidentiality !== filters.confidentialityLevel
    ) {
      applyFilters({
        category: nextCategory,
        status: nextStatus,
        confidentialityLevel: nextConfidentiality,
      });
    }
  }, [applyFilters, filters.category, filters.confidentialityLevel, filters.status, urlCategory, urlConfidentiality, urlStatus]);

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams);

    if (mode !== 'all') {
      nextParams.set('mode', mode);
    } else {
      nextParams.delete('mode');
    }

    if (filters.category) {
      nextParams.set('category', filters.category);
    } else {
      nextParams.delete('category');
    }

    if (filters.status) {
      nextParams.set('status', filters.status);
    } else {
      nextParams.delete('status');
    }

    if (filters.confidentialityLevel) {
      nextParams.set('confidentiality', filters.confidentialityLevel);
    } else {
      nextParams.delete('confidentiality');
    }

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [filters.category, filters.confidentialityLevel, filters.status, mode, searchParams, setSearchParams]);

  useEffect(() => {
    if (mode !== 'shared') return;
    setSharedLoading(true);
    documentService
      .listSharedWithMe()
      .then(setSharedDocuments)
      .finally(() => setSharedLoading(false));
  }, [mode]);

  useEffect(() => {
    if (mode !== 'trash') return;
    setDeletedLoading(true);
    documentService
      .list({ deletedOnly: true, page: 1, limit: 100 })
      .then((res) => setDeletedDocuments(res.data))
      .finally(() => setDeletedLoading(false));
  }, [mode]);

  const limit = filters.limit ?? 20;
  const page = filters.page ?? 1;
  const uploadHref = useMemo(() => {
    const params = new URLSearchParams();
    const returnTo = searchParams.toString() ? `/documents?${searchParams.toString()}` : '/documents';

    params.set('returnTo', returnTo);

    if (filters.category) {
      params.set('category', filters.category);
    }

    if (filters.confidentialityLevel) {
      params.set('confidentiality', filters.confidentialityLevel);
    }

    if (mode === 'shared') {
      params.set('description', 'Import prepare depuis la vue des documents partages.');
    } else if (mode === 'trash') {
      params.set('description', 'Import prepare depuis la corbeille documentaire.');
    } else if (qualityFilter) {
      params.set('description', `Import prepare depuis la vue qualite "${QUALITY_LABELS[qualityFilter]}".`);
    } else if (aiFilter) {
      const aiContext =
        aiFilter === 'enriched' ? 'documents enrichis par IA' : aiFilter === 'applied' ? 'documents IA reinjectes' : 'documents IA a revoir';
      params.set('description', `Import prepare depuis la vue ${aiContext}.`);
    }

    return `/upload?${params.toString()}`;
  }, [aiFilter, filters.category, filters.confidentialityLevel, mode, qualityFilter, searchParams]);

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.category) ||
    Boolean(filters.status) ||
    Boolean(filters.confidentialityLevel) ||
    Boolean(qualityFilter) ||
    Boolean(aiFilter) ||
    Boolean(aiDetailFilter);

  const clearSearch = () => {
    setSearchValue('');
    search('');

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('search');
    setSearchParams(nextParams, { replace: true });
  };

  const handleResetFilters = () => {
    resetFilters();
    setSearchValue('');

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('search');
    nextParams.delete('ai');
    nextParams.delete('aiDetail');
    nextParams.delete('quality');
    setSearchParams(nextParams, { replace: true });
  };

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];

    if (filters.search) {
      chips.push({
        key: 'search',
        label: `Recherche: "${filters.search}"`,
        clear: clearSearch,
      });
    }

    if (filters.category) {
      chips.push({
        key: 'category',
        label: `Categorie: ${CATEGORY_LABELS[filters.category] ?? filters.category}`,
        clear: () => applyFilters({ category: undefined }),
      });
    }

    if (filters.status) {
      chips.push({
        key: 'status',
        label: `Statut: ${STATUS_LABELS[filters.status] ?? filters.status}`,
        clear: () => applyFilters({ status: undefined }),
      });
    }

    if (filters.confidentialityLevel) {
      chips.push({
        key: 'conf',
        label: `Confidentialite: ${CONFIDENTIALITY_LABELS[filters.confidentialityLevel] ?? filters.confidentialityLevel}`,
        clear: () => applyFilters({ confidentialityLevel: undefined }),
      });
    }

    if (qualityFilter) {
      const qualityLabel =
        qualityFilter === 'described'
          ? 'Avec description'
          : qualityFilter === 'tagged'
            ? 'Avec tags'
            : qualityFilter === 'versioned'
              ? 'Multiversions'
              : qualityFilter === 'indexed'
                ? 'Bien indexes'
                : 'A enrichir';

      chips.push({
        key: 'quality',
        label: `Qualite: ${qualityLabel}`,
        clear: () => {
          const nextParams = new URLSearchParams(searchParams);
          nextParams.delete('quality');
          setSearchParams(nextParams, { replace: true });
        },
      });
    }

    if (aiFilter) {
      const aiLabel =
        aiFilter === 'enriched'
          ? 'Enrichis'
          : aiFilter === 'applied'
            ? 'Reinjectes'
            : 'A revoir';

      chips.push({
        key: 'ai',
        label: `IA: ${aiLabel}`,
        clear: () => {
          const nextParams = new URLSearchParams(searchParams);
          nextParams.delete('ai');
          setSearchParams(nextParams, { replace: true });
        },
      });
    }

    if (aiDetailFilter) {
      chips.push({
        key: 'ai-detail',
        label: `Detail IA: ${aiDetailFilter === 'summary' ? 'Resumes IA' : 'Categories IA'}`,
        clear: () => {
          const nextParams = new URLSearchParams(searchParams);
          nextParams.delete('aiDetail');
          setSearchParams(nextParams, { replace: true });
        },
      });
    }

    return chips;
  }, [aiDetailFilter, aiFilter, filters, applyFilters, qualityFilter, searchParams, setSearchParams]);

  const sourceDocuments =
    mode === 'shared' ? sharedDocuments : mode === 'trash' ? deletedDocuments : documents;
  const aiScopedDocuments = useMemo(() => {
    return sourceDocuments.filter((doc) => {
      const matchesAIFilter = !aiFilter
        ? true
        : aiFilter === 'enriched'
          ? hasAIEnrichment(doc)
          : aiFilter === 'applied'
            ? isAIApplied(doc)
            : needsAIReview(doc);

      const matchesAIDetail =
        !aiDetailFilter ||
        (aiDetailFilter === 'summary' ? Boolean(doc.aiSummary?.trim()) : Boolean(doc.aiCategory?.trim()));

      return matchesAIFilter && matchesAIDetail;
    });
  }, [aiDetailFilter, aiFilter, sourceDocuments]);
  const visibleDocuments = useMemo(() => {
    if (!qualityFilter || mode !== 'all') {
      return aiScopedDocuments;
    }

    const filteredDocuments = aiScopedDocuments.filter((doc) => {
      if (qualityFilter === 'described') {
        return Boolean(doc.description?.trim());
      }

      if (qualityFilter === 'tagged') {
        return doc.tags.length > 0;
      }

      if (qualityFilter === 'versioned') {
        return doc.currentVersion > 1;
      }

      if (qualityFilter === 'indexed') {
        return Boolean(doc.description?.trim()) && doc.tags.length > 0;
      }

      return !doc.description?.trim() || doc.tags.length === 0;
    });

    const qualityScore = (doc: Document) => {
      const hasDescription = Boolean(doc.description?.trim()) ? 1 : 0;
      const hasTags = doc.tags.length > 0 ? 1 : 0;
      const versionBonus = doc.currentVersion > 1 ? 1 : 0;
      return hasDescription + hasTags + versionBonus;
    };

    const byRecentUpdate = (a: Document, b: Document) =>
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();

    return [...filteredDocuments].sort((a, b) => {
      if (qualityFilter === 'described') {
        const descriptionDelta = (b.description?.trim().length ?? 0) - (a.description?.trim().length ?? 0);
        return descriptionDelta !== 0 ? descriptionDelta : byRecentUpdate(a, b);
      }

      if (qualityFilter === 'tagged') {
        const tagsDelta = b.tags.length - a.tags.length;
        return tagsDelta !== 0 ? tagsDelta : byRecentUpdate(a, b);
      }

      if (qualityFilter === 'versioned') {
        const versionDelta = b.currentVersion - a.currentVersion;
        return versionDelta !== 0 ? versionDelta : byRecentUpdate(a, b);
      }

      if (qualityFilter === 'indexed') {
        const indexedDelta = qualityScore(b) - qualityScore(a);
        return indexedDelta !== 0 ? indexedDelta : byRecentUpdate(a, b);
      }

      const enrichDelta = qualityScore(a) - qualityScore(b);
      return enrichDelta !== 0 ? enrichDelta : byRecentUpdate(a, b);
    });
  }, [aiScopedDocuments, mode, qualityFilter]);
  const sourceAIAnalytics = useMemo(() => buildDocumentAIAnalytics(sourceDocuments), [sourceDocuments]);
  const visibleAIAnalytics = useMemo(() => buildDocumentAIAnalytics(visibleDocuments), [visibleDocuments]);
  const visibleDistributionAnalytics = useMemo(
    () => buildDocumentDistributionAnalytics(visibleDocuments),
    [visibleDocuments]
  );
  const sourceQualityAnalytics = useMemo(() => buildDocumentQualityAnalytics(sourceDocuments), [sourceDocuments]);
  const visibleQualityAnalytics = useMemo(() => buildDocumentQualityAnalytics(visibleDocuments), [visibleDocuments]);

  const aiEnrichedCount = useMemo(
    () => sourceAIAnalytics.enriched,
    [sourceAIAnalytics]
  );
  const aiAppliedCount = useMemo(() => sourceAIAnalytics.applied, [sourceAIAnalytics]);
  const aiReviewCount = useMemo(() => sourceAIAnalytics.review, [sourceAIAnalytics]);
  const aiReviewToEnrichCount = useMemo(
    () => sourceAIAnalytics.reviewToEnrich,
    [sourceAIAnalytics]
  );
  const aiAppliedIndexedCount = useMemo(
    () => sourceAIAnalytics.appliedIndexed,
    [sourceAIAnalytics]
  );
  const isAIQualityBridgeActive =
    mode === 'all' &&
    ((aiFilter === 'to-review' && qualityFilter === 'to-enrich') ||
      (aiFilter === 'applied' && qualityFilter === 'indexed'));
  const visibleLoading =
    mode === 'shared' ? sharedLoading : mode === 'trash' ? deletedLoading : isLoading;
  const visibleTotal =
    qualityFilter && mode === 'all'
      ? visibleDocuments.length
      : mode === 'shared'
        ? sharedDocuments.length
        : mode === 'trash'
          ? deletedDocuments.length
          : total;
  const qualityCoverage =
    mode === 'all' && qualityFilter && sourceDocuments.length > 0
      ? Math.round((visibleDocuments.length / sourceDocuments.length) * 100)
      : 0;
  const excludedQualityCount =
    mode === 'all' && qualityFilter ? Math.max(sourceDocuments.length - visibleDocuments.length, 0) : 0;
  const qualityCounts = useMemo(() => {
    if (mode !== 'all') {
      return sourceQualityAnalytics.counts as Record<QualityFilter, number>;
    }

    return sourceQualityAnalytics.counts as Record<QualityFilter, number>;
  }, [mode, sourceQualityAnalytics]);
  const qualityPercents = useMemo(() => {
    return sourceQualityAnalytics.percents as Record<QualityFilter, number>;
  }, [sourceQualityAnalytics]);
  const weakestQualityFocus = useMemo(() => {
    if (mode !== 'all' || sourceDocuments.length === 0) {
      return null;
    }

    const focusCandidates: QualityFilter[] = ['described', 'tagged', 'versioned', 'indexed'];

    return focusCandidates.reduce((weakest, quality) => {
      if (!weakest) {
        return quality;
      }

      return qualityPercents[quality] < qualityPercents[weakest] ? quality : weakest;
    }, focusCandidates[0]);
  }, [mode, qualityPercents, sourceDocuments.length]);
  const strongestQualityFocus = useMemo(() => {
    if (mode !== 'all' || sourceDocuments.length === 0) {
      return null;
    }

    const focusCandidates: QualityFilter[] = ['described', 'tagged', 'versioned', 'indexed'];

    return focusCandidates.reduce((strongest, quality) => {
      if (!strongest) {
        return quality;
      }

      return qualityPercents[quality] > qualityPercents[strongest] ? quality : strongest;
    }, focusCandidates[0]);
  }, [mode, qualityPercents, sourceDocuments.length]);
  const orderedQualityFocuses = useMemo(() => {
    if (mode !== 'all' || sourceDocuments.length === 0) {
      return [] as QualityFilter[];
    }

    const focusCandidates: QualityFilter[] = ['described', 'tagged', 'versioned', 'indexed'];
    return [...focusCandidates].sort((a, b) => qualityPercents[a] - qualityPercents[b]);
  }, [mode, qualityPercents, sourceDocuments.length]);
  const activeQualityIndex = qualityFilter ? orderedQualityFocuses.indexOf(qualityFilter) : -1;
  const previousQualityFocus = activeQualityIndex > 0 ? orderedQualityFocuses[activeQualityIndex - 1] : null;
  const nextQualityFocus =
    activeQualityIndex >= 0 && activeQualityIndex < orderedQualityFocuses.length - 1
      ? orderedQualityFocuses[activeQualityIndex + 1]
      : null;
  const activeQualityGapToBest =
    qualityFilter && strongestQualityFocus
      ? qualityPercents[strongestQualityFocus] - qualityPercents[qualityFilter]
      : 0;
  const activeQualityGapToNext =
    qualityFilter && nextQualityFocus
      ? qualityPercents[nextQualityFocus] - qualityPercents[qualityFilter]
      : 0;
  const activeQualityBreakdown = useMemo(() => {
    if (!qualityFilter || mode !== 'all' || visibleDocuments.length === 0) {
      return null;
    }

    return {
      topCategory: visibleDistributionAnalytics.topCategory,
      topStatus: visibleDistributionAnalytics.topStatus,
      topConfidentiality: visibleDistributionAnalytics.topConfidentiality,
      topUploader: visibleDistributionAnalytics.topUploader,
    };
  }, [mode, qualityFilter, visibleDistributionAnalytics, visibleDocuments.length]);
  const activeAIQualityBridgeStats = useMemo(() => {
    if (!isAIQualityBridgeActive || visibleDocuments.length === 0) {
      return null;
    }

    return {
      total: visibleQualityAnalytics.total,
      withDescription: visibleQualityAnalytics.bridge.withDescription,
      withoutDescription: visibleQualityAnalytics.bridge.withoutDescription,
      withTags: visibleQualityAnalytics.bridge.withTags,
      withoutTags: visibleQualityAnalytics.bridge.withoutTags,
      withBoth: visibleQualityAnalytics.bridge.withBoth,
    };
  }, [isAIQualityBridgeActive, visibleDocuments.length, visibleQualityAnalytics]);
  const activeAIVisibleBreakdown = useMemo(() => {
    if (mode !== 'all' || visibleDocuments.length === 0) {
      return null;
    }

    return {
      total: visibleAIAnalytics.total,
      enriched: visibleAIAnalytics.enriched,
      applied: visibleAIAnalytics.applied,
      review: visibleAIAnalytics.review,
      summarized: visibleAIAnalytics.summarized,
      categorized: visibleAIAnalytics.categorized,
      topAICategory: visibleAIAnalytics.topAICategory,
    };
  }, [mode, visibleAIAnalytics, visibleDocuments.length]);
  const workflowAIVisibleStats = useMemo(() => {
    if (mode !== 'all' || filters.status !== 'EN_ATTENTE') {
      return null;
    }

    return {
      total: visibleAIAnalytics.total,
      enriched: visibleAIAnalytics.enriched,
      applied: visibleAIAnalytics.applied,
      review: visibleAIAnalytics.review,
      withoutAI: visibleAIAnalytics.withoutAI,
    };
  }, [filters.status, mode, visibleAIAnalytics]);

  const handleRestore = async (id: string) => {
    try {
      await documentService.restore(id);
      setDeletedDocuments((prev) => prev.filter((doc) => doc.id !== id));
      toast.success('Document restaure');
    } catch {
      toast.error('Erreur lors de la restauration');
    }
  };

  const handleHardDelete = async (id: string) => {
    try {
      await documentService.hardDelete(id);
      setDeletedDocuments((prev) => prev.filter((doc) => doc.id !== id));
      toast.success('Document supprime definitivement');
    } catch {
      toast.error('Erreur lors de la suppression definitive');
    }
  };

  const handleDownload = async (id: string) => {
    try {
      const file = await documentService.getContentFile(id, 'attachment');
      const objectUrl = URL.createObjectURL(file.blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = file.filename ?? `document-${id}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      toast.error('Erreur lors du telechargement');
    }
  };

  const handleCopyCurrentViewLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien de la vue copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleCopyQualitySummary = async () => {
    if (!qualityFilter) return;

    const summaryLines = [
      `Vue qualite: ${QUALITY_LABELS[qualityFilter]}`,
      aiFilter ? `Vue IA: ${aiFilter === 'enriched' ? 'Enrichis' : aiFilter === 'applied' ? 'Reinjectes' : 'A revoir'}` : null,
      `Perimetre: ${visibleDocuments.length.toLocaleString('fr-FR')} document(s) affiches`,
      `Couverture: ${qualityCoverage}% du perimetre courant`,
      `Lecture: ${QUALITY_DESCRIPTIONS[qualityFilter]}`,
      strongestQualityFocus
        ? `Meilleure couverture: ${QUALITY_LABELS[strongestQualityFocus]} (${qualityPercents[strongestQualityFocus]}%)`
        : null,
      weakestQualityFocus
        ? `Couverture la plus faible: ${QUALITY_LABELS[weakestQualityFocus]} (${qualityPercents[weakestQualityFocus]}%)`
        : null,
      activeQualityBreakdown?.topCategory
        ? `Categorie dominante: ${CATEGORY_LABELS[activeQualityBreakdown.topCategory[0] as DocumentCategory] ?? activeQualityBreakdown.topCategory[0]}`
        : null,
      activeQualityBreakdown?.topStatus
        ? `Statut dominant: ${STATUS_LABELS[activeQualityBreakdown.topStatus[0] as DocumentStatus] ?? activeQualityBreakdown.topStatus[0]}`
        : null,
      activeQualityBreakdown?.topConfidentiality
        ? `Confidentialite dominante: ${CONFIDENTIALITY_LABELS[activeQualityBreakdown.topConfidentiality[0] as ConfidentialityLevel] ?? activeQualityBreakdown.topConfidentiality[0]}`
        : null,
      activeAIQualityBridgeStats
        ? `Documents avec description: ${activeAIQualityBridgeStats.withDescription.toLocaleString('fr-FR')}`
        : null,
      activeAIQualityBridgeStats
        ? `Documents avec tags: ${activeAIQualityBridgeStats.withTags.toLocaleString('fr-FR')}`
        : null,
      `Lien: ${window.location.href}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(summaryLines.join('\n'));
      toast.success('Resume de la vue copie');
    } catch {
      toast.error('Impossible de copier le resume');
    }
  };

  const applyContextualDocumentFilters = (nextFilters: {
    category?: DocumentCategory;
    status?: DocumentStatus;
    confidentiality?: ConfidentialityLevel;
  }) => {
    const nextParams = new URLSearchParams(searchParams);

    if (nextFilters.category) {
      nextParams.set('category', nextFilters.category);
    }

    if (nextFilters.status) {
      nextParams.set('status', nextFilters.status);
    }

    if (nextFilters.confidentiality) {
      nextParams.set('confidentiality', nextFilters.confidentiality);
    }

    setSearchParams(nextParams, { replace: true });
  };

  const handleCopyVisibleTitles = async () => {
    if (!qualityFilter || visibleDocuments.length === 0) return;

    const lines = visibleDocuments.map((doc, index) => `${index + 1}. ${doc.title}`);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Titres visibles copies');
    } catch {
      toast.error('Impossible de copier les titres');
    }
  };

  const handleCopyVisibleDetails = async () => {
    if (!qualityFilter || visibleDocuments.length === 0) return;

    const lines = visibleDocuments.map((doc, index) => {
      const author = doc.uploaderName || 'Auteur non renseigne';
      const category = CATEGORY_LABELS[doc.category] ?? doc.category;
      return `${index + 1}. ${doc.title} | ${category} | ${author} | v${doc.currentVersion}`;
    });

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Details visibles copies');
    } catch {
      toast.error('Impossible de copier les details');
    }
  };

  const handleExportVisibleCsv = () => {
    if (!qualityFilter || visibleDocuments.length === 0) return;

    const escapeCsv = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const header = ['Titre', 'Categorie', 'Auteur', 'Version', 'Statut', 'Confidentialite'];
    const rows = visibleDocuments.map((doc) => [
      doc.title,
      CATEGORY_LABELS[doc.category] ?? doc.category,
      doc.uploaderName || 'Auteur non renseigne',
      `v${doc.currentVersion}`,
      STATUS_LABELS[doc.status] ?? doc.status,
      CONFIDENTIALITY_LABELS[doc.confidentialityLevel] ?? doc.confidentialityLevel,
    ]);

    const csvContent = [header, ...rows]
      .map((row) => row.map((cell) => escapeCsv(cell)).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = `documents-${qualityFilter}-${stamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Export CSV genere');
  };

  const handleExportVisibleJson = () => {
    if (!qualityFilter || visibleDocuments.length === 0) return;

    const payload = {
      qualityView: qualityFilter,
      label: QUALITY_LABELS[qualityFilter],
      generatedAt: new Date().toISOString(),
      total: visibleDocuments.length,
      documents: visibleDocuments.map((doc) => ({
        id: doc.id,
        title: doc.title,
        category: CATEGORY_LABELS[doc.category] ?? doc.category,
        uploader: doc.uploaderName || 'Auteur non renseigne',
        version: doc.currentVersion,
        status: STATUS_LABELS[doc.status] ?? doc.status,
        confidentiality: CONFIDENTIALITY_LABELS[doc.confidentialityLevel] ?? doc.confidentialityLevel,
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);

    link.href = url;
    link.download = `documents-${qualityFilter}-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Export JSON genere');
  };

  const handleCopyVisibleIds = async () => {
    if (!qualityFilter || visibleDocuments.length === 0) return;

    const lines = visibleDocuments.map((doc) => doc.id);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Identifiants visibles copies');
    } catch {
      toast.error('Impossible de copier les identifiants');
    }
  };

  const renderTrashActions = (doc: Document) => (
    <>
      <button
        type="button"
        onClick={() => void handleRestore(doc.id)}
        className="flex h-8 items-center justify-center rounded-lg px-2 text-slate-400 transition-colors hover:bg-emerald-500/10 hover:text-emerald-400"
        title="Restaurer"
        aria-label="Restaurer"
      >
        <RotateCcw className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => void handleHardDelete(doc.id)}
        className="flex h-8 items-center justify-center rounded-lg px-2 text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-400"
        title="Suppression definitive"
        aria-label="Suppression definitive"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </>
  );

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title">Documents</h1>
          <p className="page-sub">{visibleTotal.toLocaleString()} document(s)</p>
          <p className="mt-1 text-sm text-slate-500">
            {mode === 'all' && 'Vue generale des documents accessibles'}
            {mode === 'shared' && 'Documents partages avec vous'}
            {mode === 'trash' && 'Documents supprimes encore recuperables'}
          </p>
          {mode === 'all' && qualityFilter && (
            <p className="mt-1 text-sm text-blue-300">
              Qualite active: {QUALITY_DESCRIPTIONS[qualityFilter]}
            </p>
          )}
          {isAIQualityBridgeActive && (
            <p className="mt-1 text-sm text-cyan-300">
              Vue croisee active: {aiFilter === 'to-review' ? 'IA a revoir + A enrichir' : 'IA reinjectee + Bien indexes'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={cn(
              'btn-secondary relative h-9 px-3 text-xs',
              showFilters && 'border-blue-500/50 text-blue-300'
            )}
          >
            <Filter className="h-3.5 w-3.5" />
            Filtres
            {hasActiveFilters && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-blue-600 text-white">
                <Dot className="h-5 w-5" />
              </span>
            )}
          </button>

          <div className="flex overflow-hidden rounded-xl" style={{ border: '1px solid rgba(255,255,255,0.10)' }}>
            <button
              onClick={() => setViewMode('table')}
              className={cn(
                'flex h-9 w-9 items-center justify-center transition-colors',
                viewMode === 'table' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              )}
              title="Vue tableau"
              type="button"
            >
              <List className="h-4 w-4" />
            </button>

            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                'flex h-9 w-9 items-center justify-center transition-colors',
                viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-200'
              )}
              title="Vue grille"
              type="button"
            >
              <Grid3X3 className="h-4 w-4" />
            </button>
          </div>

          {canUpload && (
            <button onClick={() => navigate(uploadHref)} className="btn-primary h-9 px-3 text-xs">
              <Upload className="h-4 w-4" />
              Importer dans ce contexte
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <button className={cn('btn-secondary h-9 px-3 text-xs', mode === 'all' && 'border-blue-500/50 text-blue-300')} onClick={() => setMode('all')}>
          Tous les documents
        </button>
        <button className={cn('btn-secondary h-9 px-3 text-xs', mode === 'shared' && 'border-blue-500/50 text-blue-300')} onClick={() => setMode('shared')}>
          Documents partages
        </button>
        <button className={cn('btn-secondary h-9 px-3 text-xs', mode === 'trash' && 'border-blue-500/50 text-blue-300')} onClick={() => setMode('trash')}>
          Corbeille
        </button>
      </div>

      <div className="card p-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              placeholder="Rechercher par titre, categorie..."
              className="input h-9 pl-9 pr-10"
            />
            {searchValue && (
              <button
                onClick={clearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                aria-label="Effacer la recherche"
                type="button"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button onClick={handleResetFilters} className="btn-ghost h-9 px-3 text-xs" type="button">
              <X className="h-3.5 w-3.5" />
              Reinitialiser
            </button>
          )}
        </div>

        {activeChips.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {activeChips.map((c) => (
              <Chip key={c.key} label={c.label} onClear={c.clear} />
            ))}
          </div>
        )}

        {mode === 'all' && (
          <div className="mt-3 space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.delete('ai');
                  nextParams.delete('aiDetail');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'btn-secondary h-8 px-3 text-xs',
                  !aiFilter && !aiDetailFilter && 'border-blue-500/50 text-blue-300'
                )}
              >
                Toutes vues IA
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('ai', 'enriched');
                  nextParams.delete('aiDetail');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'btn-secondary inline-flex h-8 items-center gap-2 px-3 text-xs',
                  aiFilter === 'enriched' && 'border-blue-500/50 text-blue-300'
                )}
                title={`${aiEnrichedCount.toLocaleString('fr-FR')} document(s) enrichi(s) par l'IA`}
              >
                IA enrichis
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-300">
                  {aiEnrichedCount.toLocaleString('fr-FR')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('ai', 'applied');
                  nextParams.delete('aiDetail');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'btn-secondary inline-flex h-8 items-center gap-2 px-3 text-xs',
                  aiFilter === 'applied' && 'border-blue-500/50 text-blue-300'
                )}
                title={`${aiAppliedCount.toLocaleString('fr-FR')} document(s) avec suggestions IA deja reinjectees`}
              >
                IA reinjectes
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-300">
                  {aiAppliedCount.toLocaleString('fr-FR')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('ai', 'to-review');
                  nextParams.delete('aiDetail');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'btn-secondary inline-flex h-8 items-center gap-2 px-3 text-xs',
                  aiFilter === 'to-review' && 'border-blue-500/50 text-blue-300'
                )}
                title={`${aiReviewCount.toLocaleString('fr-FR')} document(s) enrichi(s) par l'IA restant a revoir`}
              >
                IA a revoir
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-300">
                  {aiReviewCount.toLocaleString('fr-FR')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('ai', 'enriched');
                  nextParams.set('aiDetail', 'summary');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'btn-secondary inline-flex h-8 items-center gap-2 px-3 text-xs',
                  aiDetailFilter === 'summary' && 'border-blue-500/50 text-blue-300'
                )}
                title={`${sourceDocuments.filter((doc) => Boolean(doc.aiSummary?.trim())).length.toLocaleString('fr-FR')} document(s) avec resume IA`}
              >
                Resumes IA
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-300">
                  {sourceDocuments.filter((doc) => Boolean(doc.aiSummary?.trim())).length.toLocaleString('fr-FR')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('ai', 'enriched');
                  nextParams.set('aiDetail', 'category');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'btn-secondary inline-flex h-8 items-center gap-2 px-3 text-xs',
                  aiDetailFilter === 'category' && 'border-blue-500/50 text-blue-300'
                )}
                title={`${sourceDocuments.filter((doc) => Boolean(doc.aiCategory?.trim())).length.toLocaleString('fr-FR')} document(s) avec categorie IA`}
              >
                Categories IA
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-300">
                  {sourceDocuments.filter((doc) => Boolean(doc.aiCategory?.trim())).length.toLocaleString('fr-FR')}
                </span>
              </button>
            </div>

            {(aiFilter || aiDetailFilter) && (
              <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-3">
                <p className="text-sm font-medium text-cyan-50">Vue IA active</p>
                <p className="mt-1 text-xs text-cyan-100/80">
                  {aiDetailFilter === 'summary'
                    ? "Affiche les documents disposant d'un resume IA persiste."
                    : aiDetailFilter === 'category'
                      ? "Affiche les documents disposant d'une categorie IA persistee."
                      : aiFilter === 'enriched'
                        ? "Affiche les documents ayant deja recu un enrichissement IA via un resume ou une categorie persistee."
                        : aiFilter === 'applied'
                          ? "Affiche les documents dont les suggestions IA semblent deja reinjectees dans les metadonnees."
                          : "Affiche les documents enrichis par l'IA qui meritent encore une revue ou une reinjection manuelle."}
                </p>
              </div>
            )}

            {workflowAIVisibleStats && (
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Workflow + IA</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {workflowAIVisibleStats.total.toLocaleString('fr-FR')} document(s) en attente dans le perimetre courant.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Reperez tout de suite ceux qui ont deja une aide IA, et surtout ceux qui restent encore a revoir avant validation.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextParams = new URLSearchParams(searchParams);
                        nextParams.set('status', 'EN_ATTENTE');
                        nextParams.set('ai', 'to-review');
                        nextParams.delete('aiDetail');
                        setSearchParams(nextParams, { replace: true });
                      }}
                      className="btn-secondary h-8 px-3 text-xs"
                    >
                      Ouvrir IA a revoir
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextParams = new URLSearchParams(searchParams);
                        nextParams.set('status', 'EN_ATTENTE');
                        nextParams.set('ai', 'applied');
                        nextParams.delete('aiDetail');
                        setSearchParams(nextParams, { replace: true });
                      }}
                      className="btn-ghost h-8 px-3 text-xs"
                    >
                      Ouvrir IA exploitee
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Enrichis par l IA</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {workflowAIVisibleStats.enriched.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">IA a revoir</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {workflowAIVisibleStats.review.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">IA deja exploitee</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {workflowAIVisibleStats.applied.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Sans IA</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {workflowAIVisibleStats.withoutAI.toLocaleString('fr-FR')}
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('ai', 'to-review');
                  nextParams.set('quality', 'to-enrich');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]',
                  aiFilter === 'to-review' &&
                    qualityFilter === 'to-enrich' &&
                    'border-blue-500/40 bg-blue-500/[0.08]'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Croisement IA + qualite</p>
                    <p className="mt-2 text-sm font-semibold text-white">IA a revoir et a enrichir</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Suggestions IA presentes, mais description ou tags restent incomplets.
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] text-amber-300 ring-1 ring-amber-500/25">
                    {aiReviewToEnrichCount.toLocaleString('fr-FR')}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('ai', 'applied');
                  nextParams.set('quality', 'indexed');
                  setSearchParams(nextParams, { replace: true });
                }}
                className={cn(
                  'rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]',
                  aiFilter === 'applied' &&
                    qualityFilter === 'indexed' &&
                    'border-blue-500/40 bg-blue-500/[0.08]'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Croisement IA + qualite</p>
                    <p className="mt-2 text-sm font-semibold text-white">IA exploitee et bien indexee</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Suggestions IA deja reprises avec description et tags en place.
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-300 ring-1 ring-emerald-500/25">
                    {aiAppliedIndexedCount.toLocaleString('fr-FR')}
                  </span>
                </div>
              </button>
            </div>

            {activeAIVisibleBreakdown && (
              <div className="rounded-2xl border border-cyan-500/20 bg-cyan-500/10 px-4 py-3">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture activite IA</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIVisibleBreakdown.enriched.toLocaleString('fr-FR')} document(s) enrichi(s) par l IA dans la selection visible.
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {aiFilter
                        ? "La lecture suit la vue IA active et aide a situer rapidement ce qui est deja exploite ou encore a revoir."
                        : "La lecture porte sur les documents actuellement visibles et permet d'identifier les sous-ensembles IA les plus utiles a ouvrir."}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextParams = new URLSearchParams(searchParams);
                        nextParams.set('ai', 'enriched');
                        setSearchParams(nextParams, { replace: true });
                      }}
                      className="btn-secondary h-8 px-3 text-xs"
                    >
                      Ouvrir les enrichis
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/dashboard#ai-overview')}
                      className="btn-ghost h-8 px-3 text-xs"
                    >
                      Aller au dashboard IA
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/reports')}
                      className="btn-ghost h-8 px-3 text-xs"
                    >
                      Ouvrir les rapports IA
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">IA reinjectee</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIVisibleBreakdown.applied.toLocaleString('fr-FR')}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">Suggestions deja exploitees dans la selection</p>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">IA a revoir</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIVisibleBreakdown.review.toLocaleString('fr-FR')}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">Documents encore en attente de validation ou d'application</p>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Resumes IA</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIVisibleBreakdown.summarized.toLocaleString('fr-FR')}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {activeAIVisibleBreakdown.categorized.toLocaleString('fr-FR')} avec categorie IA
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Categorie IA dominante</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIVisibleBreakdown.topAICategory?.[0] ?? 'Aucune'}
                    </p>
                    {activeAIVisibleBreakdown.topAICategory && (
                      <p className="mt-1 text-xs text-slate-400">
                        {activeAIVisibleBreakdown.topAICategory[1].toLocaleString('fr-FR')} document(s)
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setQualityParam(searchParams, setSearchParams, undefined)}
              className={cn(
                'btn-secondary h-8 px-3 text-xs',
                !qualityFilter && 'border-blue-500/50 text-blue-300'
              )}
            >
              Toutes qualites
            </button>
            {DOCUMENT_QUALITY_FILTERS.map((quality) => (
              <button
                key={quality}
                type="button"
                onClick={() => setQualityParam(searchParams, setSearchParams, quality)}
                className={cn(
                  'btn-secondary inline-flex h-8 items-center gap-2 px-3 text-xs',
                  qualityFilter === quality && 'border-blue-500/50 text-blue-300'
                )}
                title={`${qualityCounts[quality].toLocaleString('fr-FR')} document(s) - ${qualityPercents[quality]}% du perimetre`}
              >
                {QUALITY_LABELS[quality]}
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-300">
                  {qualityCounts[quality].toLocaleString('fr-FR')}
                </span>
                <span className="rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-400">
                  {qualityPercents[quality]}%
                </span>
              </button>
            ))}
            </div>
          </div>
        )}

        {mode === 'all' && orderedQualityFocuses.length > 1 && (
          <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Classement qualite</p>
                <p className="mt-1 text-sm font-semibold text-white">Ordre des couvertures du plus faible au plus fort</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {orderedQualityFocuses.map((quality, index) => (
                  <button
                    key={quality}
                    type="button"
                    onClick={() => setQualityParam(searchParams, setSearchParams, quality)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.07] hover:text-white',
                      qualityFilter === quality && 'border-blue-500/50 text-blue-300'
                    )}
                  >
                    <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                      {index + 1}
                    </span>
                    <span>{QUALITY_LABELS[quality]}</span>
                    <span className="rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-400">
                      {qualityPercents[quality]}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {mode === 'all' && weakestQualityFocus && !qualityFilter && (
          <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Priorite qualite</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {QUALITY_LABELS[weakestQualityFocus]} est actuellement la couverture la plus faible.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {qualityCounts[weakestQualityFocus].toLocaleString('fr-FR')} document(s), soit {qualityPercents[weakestQualityFocus]}% du perimetre courant.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQualityParam(searchParams, setSearchParams, weakestQualityFocus)}
              className="btn-secondary h-9 px-3 text-xs"
            >
              Ouvrir cette vue
            </button>
          </div>
        )}

        {mode === 'all' && qualityFilter && (
          <div className="mt-3 grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setQualityParam(searchParams, setSearchParams, undefined)}
                  className="btn-secondary h-8 px-3 text-xs"
                >
                  Revenir a toutes qualites
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyCurrentViewLink()}
                  className="btn-ghost h-8 px-3 text-xs"
                >
                  Copier le lien
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyQualitySummary()}
                  className="btn-ghost h-8 px-3 text-xs"
                >
                  Copier le resume
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyVisibleTitles()}
                  className="btn-ghost h-8 px-3 text-xs"
                  disabled={visibleDocuments.length === 0}
                >
                  Copier les titres
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyVisibleDetails()}
                  className="btn-ghost h-8 px-3 text-xs"
                  disabled={visibleDocuments.length === 0}
                >
                  Copier les details
                </button>
                <button
                  type="button"
                  onClick={handleExportVisibleCsv}
                  className="btn-ghost h-8 px-3 text-xs"
                  disabled={visibleDocuments.length === 0}
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportVisibleJson}
                  className="btn-ghost h-8 px-3 text-xs"
                  disabled={visibleDocuments.length === 0}
                >
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyVisibleIds()}
                  className="btn-ghost h-8 px-3 text-xs"
                  disabled={visibleDocuments.length === 0}
                >
                  Copier les IDs
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/dashboard#quality-overview')}
                  className="btn-ghost h-8 px-3 text-xs"
                >
                  Retour au dashboard
                </button>
                {weakestQualityFocus && qualityFilter !== weakestQualityFocus && (
                  <button
                    type="button"
                    onClick={() => setQualityParam(searchParams, setSearchParams, weakestQualityFocus)}
                    className="btn-ghost h-8 px-3 text-xs"
                  >
                    Ouvrir la priorite faible
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate('/reports#reports-quality')}
                  className="btn-ghost h-8 px-3 text-xs"
                >
                  Retour aux rapports
                </button>
              </div>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Apercu export</p>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {visibleDocuments.length.toLocaleString('fr-FR')} ligne(s) seront incluses dans les exports CSV et JSON.
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Champs inclus: titre, categorie, auteur, version, statut et confidentialite.
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">
                  Vue: {QUALITY_LABELS[qualityFilter]}
                </span>
              </div>
            </div>
            {activeQualityBreakdown && (
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Repartition visible</p>
                <p className="mt-1 text-sm text-slate-300">
                  Lecture rapide du contenu actuellement affiche dans cette vue qualite.
                </p>
                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Categorie dominante</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeQualityBreakdown.topCategory
                        ? CATEGORY_LABELS[activeQualityBreakdown.topCategory[0] as DocumentCategory] ?? activeQualityBreakdown.topCategory[0]
                        : 'Aucune'}
                    </p>
                    {activeQualityBreakdown.topCategory && (
                      <p className="mt-1 text-xs text-slate-400">
                        {activeQualityBreakdown.topCategory[1].toLocaleString('fr-FR')} document(s)
                      </p>
                    )}
                    {activeQualityBreakdown.topCategory && (
                      <button
                        type="button"
                        onClick={() =>
                          applyContextualDocumentFilters({
                            category: activeQualityBreakdown.topCategory?.[0] as DocumentCategory,
                          })
                        }
                        className="btn-ghost mt-3 h-8 px-3 text-xs"
                      >
                        Filtrer cette categorie
                      </button>
                    )}
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Statut dominant</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeQualityBreakdown.topStatus
                        ? STATUS_LABELS[activeQualityBreakdown.topStatus[0] as DocumentStatus] ?? activeQualityBreakdown.topStatus[0]
                        : 'Aucun'}
                    </p>
                    {activeQualityBreakdown.topStatus && (
                      <p className="mt-1 text-xs text-slate-400">
                        {activeQualityBreakdown.topStatus[1].toLocaleString('fr-FR')} document(s)
                      </p>
                    )}
                    {activeQualityBreakdown.topStatus && (
                      <button
                        type="button"
                        onClick={() =>
                          applyContextualDocumentFilters({
                            status: activeQualityBreakdown.topStatus?.[0] as DocumentStatus,
                          })
                        }
                        className="btn-ghost mt-3 h-8 px-3 text-xs"
                      >
                        Filtrer ce statut
                      </button>
                    )}
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Confidentialite dominante</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeQualityBreakdown.topConfidentiality
                        ? CONFIDENTIALITY_LABELS[activeQualityBreakdown.topConfidentiality[0] as ConfidentialityLevel] ?? activeQualityBreakdown.topConfidentiality[0]
                        : 'Aucune'}
                    </p>
                    {activeQualityBreakdown.topConfidentiality && (
                      <p className="mt-1 text-xs text-slate-400">
                        {activeQualityBreakdown.topConfidentiality[1].toLocaleString('fr-FR')} document(s)
                      </p>
                    )}
                    {activeQualityBreakdown.topConfidentiality && (
                      <button
                        type="button"
                        onClick={() =>
                          applyContextualDocumentFilters({
                            confidentiality: activeQualityBreakdown.topConfidentiality?.[0] as ConfidentialityLevel,
                          })
                        }
                        className="btn-ghost mt-3 h-8 px-3 text-xs"
                      >
                        Filtrer ce niveau
                      </button>
                    )}
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Contributeur principal</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeQualityBreakdown.topUploader?.[0] ?? 'Auteur non renseigne'}
                    </p>
                    {activeQualityBreakdown.topUploader && (
                      <p className="mt-1 text-xs text-slate-400">
                        {activeQualityBreakdown.topUploader[1].toLocaleString('fr-FR')} document(s)
                      </p>
                    )}
                    <p className="mt-3 text-xs text-slate-500">
                      Repere utile pour partager ou suivre cette selection qualite.
                    </p>
                  </div>
                </div>
              </div>
            )}
            {activeAIQualityBridgeStats && (
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture IA + qualite</p>
                <p className="mt-1 text-sm text-slate-300">
                  {aiFilter === 'to-review'
                    ? "Vue ciblee sur les documents ou l'IA a deja aide, mais ou l'enrichissement documentaire reste incomplet."
                    : "Vue ciblee sur les documents ou l'IA a deja ete exploitee et ou la qualite documentaire semble bien consolidee."}
                </p>
                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Documents visibles</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIQualityBridgeStats.total.toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Avec description</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIQualityBridgeStats.withDescription.toLocaleString('fr-FR')}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {activeAIQualityBridgeStats.withoutDescription.toLocaleString('fr-FR')} sans description
                    </p>
                    {aiFilter === 'to-review' && (
                      <button
                        type="button"
                        onClick={() => setAIQualityParams(searchParams, setSearchParams, 'to-review', 'described')}
                        className="btn-ghost mt-3 h-8 px-3 text-xs"
                      >
                        Voir ceux avec description
                      </button>
                    )}
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Avec tags</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIQualityBridgeStats.withTags.toLocaleString('fr-FR')}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {activeAIQualityBridgeStats.withoutTags.toLocaleString('fr-FR')} sans tags
                    </p>
                    {aiFilter === 'to-review' && (
                      <button
                        type="button"
                        onClick={() => setAIQualityParams(searchParams, setSearchParams, 'to-review', 'tagged')}
                        className="btn-ghost mt-3 h-8 px-3 text-xs"
                      >
                        Voir ceux avec tags
                      </button>
                    )}
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs text-slate-500">Description + tags</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeAIQualityBridgeStats.withBoth.toLocaleString('fr-FR')}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">Documents deja les plus complets</p>
                    <button
                      type="button"
                      onClick={() => setAIQualityParams(searchParams, setSearchParams, aiFilter, 'indexed')}
                      className="btn-ghost mt-3 h-8 px-3 text-xs"
                    >
                      Voir les dossiers complets
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {aiFilter === 'to-review' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAIQualityParams(searchParams, setSearchParams, 'to-review', 'to-enrich')}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Revenir aux incomplets
                      </button>
                      <button
                        type="button"
                        onClick={() => setAIQualityParams(searchParams, setSearchParams, 'to-review', undefined)}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Ouvrir toute la revue IA
                      </button>
                    </>
                  )}
                  {aiFilter === 'applied' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setAIQualityParams(searchParams, setSearchParams, 'applied', 'indexed')}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Garder seulement les complets
                      </button>
                      <button
                        type="button"
                        onClick={() => setAIQualityParams(searchParams, setSearchParams, 'applied', undefined)}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Ouvrir toute l IA reinjectee
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Vue qualite</p>
              <p className="mt-1 text-sm font-semibold text-white">{QUALITY_LABELS[qualityFilter]}</p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Perimetre visible</p>
              <p className="mt-1 text-sm font-semibold text-white">{visibleTotal.toLocaleString('fr-FR')} document(s)</p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture</p>
              <p className="mt-1 text-sm font-semibold text-white">{QUALITY_DESCRIPTIONS[qualityFilter]}</p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tri applique</p>
              <p className="mt-1 text-sm font-semibold text-white">{QUALITY_SORT_HINTS[qualityFilter]}</p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Couverture de la vue</p>
                  <p className="mt-1 text-sm font-semibold text-white">
                    {visibleDocuments.length.toLocaleString('fr-FR')} document(s) affiches, {excludedQualityCount.toLocaleString('fr-FR')} hors vue
                  </p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">
                  {qualityCoverage}% du perimetre courant
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/8">
                <div className="h-full rounded-full bg-blue-500/70" style={{ width: `${Math.min(qualityCoverage, 100)}%` }} />
              </div>
            </div>
            {strongestQualityFocus && weakestQualityFocus && (
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Comparaison rapide</p>
                <div className="mt-2 grid gap-3 md:grid-cols-3">
                  <div>
                    <p className="text-xs text-slate-500">Vue active</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {QUALITY_LABELS[qualityFilter]}: {qualityPercents[qualityFilter]}%
                    </p>
                    {qualityFilter !== strongestQualityFocus && (
                      <button
                        type="button"
                        onClick={() => setQualityParam(searchParams, setSearchParams, strongestQualityFocus)}
                        className="btn-ghost mt-2 h-8 px-2 text-[11px]"
                      >
                        Aller vers la meilleure
                      </button>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Meilleure couverture</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {QUALITY_LABELS[strongestQualityFocus]}: {qualityPercents[strongestQualityFocus]}%
                    </p>
                    {qualityFilter !== strongestQualityFocus && (
                      <button
                        type="button"
                        onClick={() => setQualityParam(searchParams, setSearchParams, strongestQualityFocus)}
                        className="btn-ghost mt-2 h-8 px-2 text-[11px]"
                      >
                        Ouvrir cette vue
                      </button>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Couverture la plus faible</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {QUALITY_LABELS[weakestQualityFocus]}: {qualityPercents[weakestQualityFocus]}%
                    </p>
                    {qualityFilter !== weakestQualityFocus && (
                      <button
                        type="button"
                        onClick={() => setQualityParam(searchParams, setSearchParams, weakestQualityFocus)}
                        className="btn-ghost mt-2 h-8 px-2 text-[11px]"
                      >
                        Ouvrir cette vue
                      </button>
                    )}
                  </div>
                </div>
                {qualityFilter !== strongestQualityFocus && (
                  <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ecart a la meilleure couverture</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {activeQualityGapToBest}% de moins que {QUALITY_LABELS[strongestQualityFocus]}.
                    </p>
                  </div>
                )}
                {nextQualityFocus && (
                  <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Prochain palier</p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {QUALITY_LABELS[nextQualityFocus]} se situe a {qualityPercents[nextQualityFocus]}%, soit {activeQualityGapToNext}% au-dessus.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setQualityParam(searchParams, setSearchParams, nextQualityFocus)}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Ouvrir ce palier
                      </button>
                    </div>
                  </div>
                )}
                {qualityFilter && strongestQualityFocus && (
                  <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Objectif d amelioration</p>
                    <div className="mt-2 grid gap-3 md:grid-cols-3">
                      <div>
                        <p className="text-xs text-slate-500">Vue active</p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {QUALITY_LABELS[qualityFilter]}: {qualityPercents[qualityFilter]}%
                        </p>
                      </div>
                      {nextQualityFocus ? (
                        <div>
                          <p className="text-xs text-slate-500">Palier suivant</p>
                          <p className="mt-1 text-sm font-semibold text-white">
                            {QUALITY_LABELS[nextQualityFocus]}: {qualityPercents[nextQualityFocus]}%
                          </p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs text-slate-500">Palier suivant</p>
                          <p className="mt-1 text-sm font-semibold text-white">Deja au plus haut niveau</p>
                        </div>
                      )}
                      <div>
                        <p className="text-xs text-slate-500">Reference haute</p>
                        <p className="mt-1 text-sm font-semibold text-white">
                          {QUALITY_LABELS[strongestQualityFocus]}: {qualityPercents[strongestQualityFocus]}%
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full bg-blue-500/70"
                        style={{ width: `${Math.min(qualityPercents[qualityFilter], 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
            {orderedQualityFocuses.length > 1 && (
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 md:col-span-3">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Parcours qualite</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      Position {activeQualityIndex + 1} sur {orderedQualityFocuses.length} dans l ordre de couverture.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {previousQualityFocus && (
                      <button
                        type="button"
                        onClick={() => setQualityParam(searchParams, setSearchParams, previousQualityFocus)}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Vue precedente: {QUALITY_LABELS[previousQualityFocus]}
                      </button>
                    )}
                    {nextQualityFocus && (
                      <button
                        type="button"
                        onClick={() => setQualityParam(searchParams, setSearchParams, nextQualityFocus)}
                        className="btn-ghost h-8 px-3 text-xs"
                      >
                        Vue suivante: {QUALITY_LABELS[nextQualityFocus]}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {showFilters && mode === 'all' && (
          <div
            className="mt-3 grid grid-cols-1 gap-3 pt-3 animate-fade-in sm:grid-cols-3"
            style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}
          >
            <div>
              <label className="label">Categorie</label>
              <select
                className="select"
                value={filters.category ?? ''}
                onChange={(e) => applyFilters({ category: (e.target.value as DocumentCategory) || undefined })}
              >
                <option value="">Toutes</option>
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Statut</label>
              <select
                className="select"
                value={filters.status ?? ''}
                onChange={(e) => applyFilters({ status: (e.target.value as DocumentStatus) || undefined })}
              >
                <option value="">Tous</option>
                {Object.entries(STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="label">Confidentialite</label>
              <select
                className="select"
                value={filters.confidentialityLevel ?? ''}
                onChange={(e) =>
                  applyFilters({
                    confidentialityLevel: (e.target.value as ConfidentialityLevel) || undefined,
                  })
                }
              >
                <option value="">Tous niveaux</option>
                {Object.entries(CONFIDENTIALITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {viewMode === 'table' ? (
        <div className="table-wrapper animate-fade-in">
          <DocumentTable
            documents={visibleDocuments}
            isLoading={visibleLoading}
            onDownload={mode === 'trash' ? undefined : handleDownload}
            emptyMessage={
              mode === 'trash'
                ? 'Aucun document supprime'
                : qualityFilter && mode === 'all'
                  ? `Aucun document dans la vue qualite "${QUALITY_LABELS[qualityFilter]}"`
                  : 'Aucun document trouve'
            }
            renderActions={mode === 'trash' ? renderTrashActions : undefined}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 animate-fade-in sm:grid-cols-2 xl:grid-cols-3">
          {visibleDocuments.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              onDownload={mode === 'trash' ? undefined : handleDownload}
              renderActions={mode === 'trash' ? renderTrashActions : undefined}
            />
          ))}
        </div>
      )}

      {viewMode === 'grid' && !visibleLoading && visibleDocuments.length === 0 && (
        <div className="card p-8 text-center text-sm text-slate-500">
          {mode === 'trash'
            ? 'Aucun document supprime'
            : qualityFilter && mode === 'all'
              ? `Aucun document dans la vue qualite "${QUALITY_LABELS[qualityFilter]}".`
              : 'Aucun document trouve'}
        </div>
      )}

      {mode === 'all' && total > limit && (
        <div className="flex justify-center">
          <Pagination page={page} total={total} limit={limit} onPageChange={changePage} />
        </div>
      )}
    </div>
  );
}
