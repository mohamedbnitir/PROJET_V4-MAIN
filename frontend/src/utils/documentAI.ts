import type { Document, DocumentCategory } from '../types/document.types.js';

export type AIDocumentState = 'none' | 'enriched' | 'applied' | 'review';
export type WorkflowAIDocumentState = 'none' | 'review' | 'ready';
export type WorkflowAISignal = {
  tone: 'amber' | 'emerald' | 'cyan';
  title: string;
  description: string;
};

function normalizeValue(value?: string | null) {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function inferCategoryFromAIValue(category?: string | null): DocumentCategory | null {
  const normalized = normalizeValue(category);
  if (!normalized) return null;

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

export function hasAIEnrichment(doc: Document) {
  return Boolean(doc.aiSummary?.trim() || doc.aiCategory?.trim());
}

export function isAISummaryApplied(doc: Document) {
  const summary = normalizeValue(doc.aiSummary);
  const description = normalizeValue(doc.description);

  if (!summary || !description) return false;
  return description.includes(summary) || summary.includes(description);
}

export function isAICategoryApplied(doc: Document) {
  const inferredCategory = inferCategoryFromAIValue(doc.aiCategory);
  return Boolean(inferredCategory && inferredCategory === doc.category);
}

export function isAIApplied(doc: Document) {
  if (!hasAIEnrichment(doc)) return false;
  return isAISummaryApplied(doc) || isAICategoryApplied(doc);
}

export function needsAIReview(doc: Document) {
  return hasAIEnrichment(doc) && !isAIApplied(doc);
}

export function getAIDocumentState(doc: Document): AIDocumentState {
  if (!hasAIEnrichment(doc)) return 'none';
  if (needsAIReview(doc)) return 'review';
  if (isAIApplied(doc)) return 'applied';
  return 'enriched';
}

export function getAIDocumentStateLabel(doc: Document) {
  const state = getAIDocumentState(doc);

  if (state === 'review') return 'IA a revoir';
  if (state === 'applied') return 'IA reinjectee';
  if (state === 'enriched') return 'IA enrichie';
  return 'Sans IA';
}

export function getWorkflowAIDocumentState(doc: Document): WorkflowAIDocumentState {
  if (doc.status !== 'EN_ATTENTE') return 'none';
  if (needsAIReview(doc)) return 'review';
  if (isAIApplied(doc)) return 'ready';
  return 'none';
}

export function getWorkflowAIDocumentStateLabel(doc: Document) {
  const state = getWorkflowAIDocumentState(doc);

  if (state === 'review') return 'Validation IA a revoir';
  if (state === 'ready') return 'Validation IA prete';
  return '';
}

export function getWorkflowAISignal(
  doc: Document,
  options?: {
    hasPendingSuggestions?: boolean;
    hasDetailedReport?: boolean;
    hasPersistedInsights?: boolean;
  }
): WorkflowAISignal | null {
  if (doc.status !== 'EN_ATTENTE') return null;

  if (options?.hasPendingSuggestions || needsAIReview(doc)) {
    return {
      tone: 'amber',
      title: 'IA a revoir avant validation',
      description:
        "Ce document est en attente de validation, mais des suggestions IA restent encore a verifier ou a reinjecter.",
    };
  }

  if ((options?.hasDetailedReport && !options?.hasPendingSuggestions) || isAIApplied(doc)) {
    return {
      tone: 'emerald',
      title: 'IA deja exploitee dans le workflow',
      description:
        "Le document est en attente, mais les suggestions IA semblent deja reinjectees ou alignees avec la fiche.",
    };
  }

  if (options?.hasPersistedInsights) {
    return {
      tone: 'cyan',
      title: 'Insights IA disponibles',
      description:
        "Le document a deja recu un enrichissement IA. Pensez a verifier son exploitation avant de finaliser la validation.",
    };
  }

  return null;
}
