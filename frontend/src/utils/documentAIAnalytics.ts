import type { Document } from '../types/document.types.js';
import { hasAIEnrichment, isAIApplied, needsAIReview } from './documentAI.js';

export type DocumentAICategoryEntry = [string, number];

export type DocumentAIAnalytics = {
  total: number;
  enriched: number;
  applied: number;
  review: number;
  summarized: number;
  categorized: number;
  withoutAI: number;
  reviewToEnrich: number;
  appliedIndexed: number;
  pendingReview: number;
  pendingApplied: number;
  topAICategory: DocumentAICategoryEntry | null;
};

export function buildDocumentAIAnalytics(documents: Document[]): DocumentAIAnalytics {
  const aiCategoryCounts: Record<string, number> = {};

  let enriched = 0;
  let applied = 0;
  let review = 0;
  let summarized = 0;
  let categorized = 0;
  let reviewToEnrich = 0;
  let appliedIndexed = 0;
  let pendingReview = 0;
  let pendingApplied = 0;

  for (const doc of documents) {
    const hasSummary = Boolean(doc.aiSummary?.trim());
    const hasCategory = Boolean(doc.aiCategory?.trim());
    const hasDescription = Boolean(doc.description?.trim());
    const hasTags = doc.tags.length > 0;
    const docEnriched = hasAIEnrichment(doc);
    const docApplied = isAIApplied(doc);
    const docReview = needsAIReview(doc);

    if (hasSummary) {
      summarized += 1;
    }

    if (hasCategory) {
      categorized += 1;
      const value = doc.aiCategory!.trim();
      aiCategoryCounts[value] = (aiCategoryCounts[value] ?? 0) + 1;
    }

    if (docEnriched) {
      enriched += 1;
    }

    if (docApplied) {
      applied += 1;
    }

    if (docReview) {
      review += 1;
    }

    if (docReview && (!hasDescription || !hasTags)) {
      reviewToEnrich += 1;
    }

    if (docApplied && hasDescription && hasTags) {
      appliedIndexed += 1;
    }

    if (doc.status === 'EN_ATTENTE' && docReview) {
      pendingReview += 1;
    }

    if (doc.status === 'EN_ATTENTE' && docApplied) {
      pendingApplied += 1;
    }
  }

  const topAICategory =
    Object.entries(aiCategoryCounts).sort((a, b) => b[1] - a[1])[0] ?? null;

  return {
    total: documents.length,
    enriched,
    applied,
    review,
    summarized,
    categorized,
    withoutAI: Math.max(documents.length - enriched, 0),
    reviewToEnrich,
    appliedIndexed,
    pendingReview,
    pendingApplied,
    topAICategory,
  };
}
