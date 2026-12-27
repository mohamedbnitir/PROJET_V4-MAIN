import { create } from 'zustand';
import type { DocumentFilterState, GedDocument } from '@/types';
import { normalizeApiError } from '@/services/apiClient';
import { documentService } from '@/services/documentService';
import {
  DEFAULT_DOCUMENT_FILTERS,
  filterAndSortDocuments,
} from '@/utils/documentFilters';

interface DocumentStoreState {
  documents: GedDocument[];
  filters: DocumentFilterState;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;

  fetchDocuments: (isDemo: boolean, refresh?: boolean) => Promise<void>;
  setFilter: <K extends keyof DocumentFilterState>(
    key: K,
    value: DocumentFilterState[K]
  ) => void;
  resetFilters: () => void;
  submitDocument: (id: string, isDemo: boolean) => Promise<GedDocument>;
  approveDocument: (id: string, isDemo: boolean) => Promise<GedDocument>;
  rejectDocument: (id: string, reason: string, isDemo: boolean) => Promise<GedDocument>;
  getFilteredDocuments: () => GedDocument[];
  clearError: () => void;
}

export const useDocumentStore = create<DocumentStoreState>((set, get) => ({
  documents: [],
  filters: { ...DEFAULT_DOCUMENT_FILTERS },
  isLoading: false,
  isRefreshing: false,
  error: null,

  fetchDocuments: async (isDemo, refresh = false) => {
    set(refresh ? { isRefreshing: true, error: null } : { isLoading: true, error: null });
    try {
      const documents = await documentService.list(isDemo);
      set({ documents, isLoading: false, isRefreshing: false, error: null });
    } catch (err) {
      set({
        isLoading: false,
        isRefreshing: false,
        error: normalizeApiError(err).message,
      });
    }
  },

  setFilter: (key, value) =>
    set((state) => ({
      filters: {
        ...state.filters,
        [key]: value,
      },
    })),

  resetFilters: () => set({ filters: { ...DEFAULT_DOCUMENT_FILTERS } }),

  submitDocument: async (id, isDemo) => {
    const updated = await documentService.submitForWorkflow(id, isDemo);
    set((state) => ({
      documents: state.documents.map((d) => (d.id === id ? updated : d)),
    }));
    return updated;
  },

  approveDocument: async (id, isDemo) => {
    const updated = await documentService.approve(id, isDemo);
    set((state) => ({
      documents: state.documents.map((d) => (d.id === id ? updated : d)),
    }));
    return updated;
  },

  rejectDocument: async (id, reason, isDemo) => {
    const updated = await documentService.reject(id, reason, isDemo);
    set((state) => ({
      documents: state.documents.map((d) => (d.id === id ? updated : d)),
    }));
    return updated;
  },

  getFilteredDocuments: () => {
    const { documents, filters } = get();
    return filterAndSortDocuments(documents, filters);
  },

  clearError: () => set({ error: null }),
}));
