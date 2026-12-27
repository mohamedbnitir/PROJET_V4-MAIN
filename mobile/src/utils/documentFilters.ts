import type { DocumentFilterState, GedDocument } from '@/types';

export const DEFAULT_DOCUMENT_FILTERS: DocumentFilterState = {
  search: '',
  category: 'ALL',
  status: 'ALL',
  confidentialityLevel: 'ALL',
  sortBy: 'recent',
};

export function filterAndSortDocuments(
  documents: GedDocument[],
  filters: DocumentFilterState
): GedDocument[] {
  const query = filters.search.trim().toLowerCase();

  const filtered = documents.filter((doc) => {
    if (filters.category !== 'ALL' && doc.category !== filters.category) {
      return false;
    }
    if (filters.status !== 'ALL' && doc.status !== filters.status) {
      return false;
    }
    if (
      filters.confidentialityLevel !== 'ALL' &&
      doc.confidentialityLevel !== filters.confidentialityLevel
    ) {
      return false;
    }
    if (query.length > 0) {
      const haystack = [
        doc.title,
        doc.description ?? '',
        doc.aiSummary ?? '',
        doc.uploaderName,
        doc.originalFilename,
        ...doc.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) {
        return false;
      }
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    if (filters.sortBy === 'title') {
      return a.title.localeCompare(b.title, 'fr');
    }
    const timeA = new Date(a.updatedAt || a.createdAt).getTime();
    const timeB = new Date(b.updatedAt || b.createdAt).getTime();
    return filters.sortBy === 'oldest' ? timeA - timeB : timeB - timeA;
  });
}

export function countActiveFilters(filters: DocumentFilterState): number {
  let count = 0;
  if (filters.category !== 'ALL') count += 1;
  if (filters.status !== 'ALL') count += 1;
  if (filters.confidentialityLevel !== 'ALL') count += 1;
  return count;
}

export function computeDocumentStats(documents: GedDocument[]) {
  return {
    total: documents.length,
    approved: documents.filter((d) => d.status === 'APPROUVE').length,
    pending: documents.filter((d) => d.status === 'EN_ATTENTE').length,
    drafts: documents.filter((d) => d.status === 'BROUILLON').length,
    withAiSummary: documents.filter((d) => Boolean(d.aiSummary?.trim())).length,
  };
}
