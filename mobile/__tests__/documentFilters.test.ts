import { DEMO_DOCUMENTS } from '@/data/demoData';
import {
  DEFAULT_DOCUMENT_FILTERS,
  computeDocumentStats,
  countActiveFilters,
  filterAndSortDocuments,
} from '@/utils/documentFilters';

describe('documentFilters', () => {
  it('retourne tous les documents tries du plus recent au plus ancien par defaut', () => {
    const result = filterAndSortDocuments(DEMO_DOCUMENTS, DEFAULT_DOCUMENT_FILTERS);
    expect(result.length).toBe(DEMO_DOCUMENTS.length);
    const firstDate = new Date(result[0]!.updatedAt).getTime();
    const lastDate = new Date(result[result.length - 1]!.updatedAt).getTime();
    expect(firstDate).toBeGreaterThanOrEqual(lastDate);
  });

  it('filtre par recherche sur le titre, les tags et le resume IA', () => {
    const byTag = filterAndSortDocuments(DEMO_DOCUMENTS, {
      ...DEFAULT_DOCUMENT_FILTERS,
      search: 'cybersecurite',
    });
    expect(byTag.map((d) => d.id)).toContain('doc-104');

    const byAi = filterAndSortDocuments(DEMO_DOCUMENTS, {
      ...DEFAULT_DOCUMENT_FILTERS,
      search: 'AES-256-GCM',
    });
    expect(byAi.map((d) => d.id)).toContain('doc-105');
  });

  it('combine les filtres categorie, statut et confidentialite', () => {
    const result = filterAndSortDocuments(DEMO_DOCUMENTS, {
      ...DEFAULT_DOCUMENT_FILTERS,
      category: 'INSPECTION',
      status: 'EN_ATTENTE',
      confidentialityLevel: 'CONFIDENTIEL',
    });
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe('doc-102');
  });

  it('trie par ordre alphabetique francais', () => {
    const result = filterAndSortDocuments(DEMO_DOCUMENTS, {
      ...DEFAULT_DOCUMENT_FILTERS,
      sortBy: 'title',
    });
    expect(result[0]!.title.localeCompare(result[1]!.title, 'fr')).toBeLessThanOrEqual(0);
  });

  it('compte les filtres actifs et calcule les KPI documentaires', () => {
    expect(countActiveFilters(DEFAULT_DOCUMENT_FILTERS)).toBe(0);
    expect(
      countActiveFilters({
        ...DEFAULT_DOCUMENT_FILTERS,
        category: 'RH',
        status: 'APPROUVE',
      })
    ).toBe(2);

    const stats = computeDocumentStats(DEMO_DOCUMENTS);
    expect(stats.total).toBe(6);
    expect(stats.approved).toBe(2);
    expect(stats.pending).toBe(2);
    expect(stats.drafts).toBe(1);
    expect(stats.withAiSummary).toBe(5);
  });
});
