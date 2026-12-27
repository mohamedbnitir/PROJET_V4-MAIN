import type { Document } from '../types/document.types.js';

export type DocumentQualityKey = 'described' | 'tagged' | 'versioned' | 'indexed' | 'to-enrich';

export type DocumentQualityAnalytics = {
  total: number;
  counts: Record<DocumentQualityKey, number>;
  percents: Record<DocumentQualityKey, number>;
  bridge: {
    withDescription: number;
    withoutDescription: number;
    withTags: number;
    withoutTags: number;
    withBoth: number;
  };
};

const EMPTY_COUNTS: Record<DocumentQualityKey, number> = {
  described: 0,
  tagged: 0,
  versioned: 0,
  indexed: 0,
  'to-enrich': 0,
};

export function buildDocumentQualityAnalytics(documents: Document[]): DocumentQualityAnalytics {
  const counts = documents.reduce<Record<DocumentQualityKey, number>>((acc, doc) => {
    const hasDescription = Boolean(doc.description?.trim());
    const hasTags = doc.tags.length > 0;
    const isVersioned = doc.currentVersion > 1;

    if (hasDescription) acc.described += 1;
    if (hasTags) acc.tagged += 1;
    if (isVersioned) acc.versioned += 1;
    if (hasDescription && hasTags) acc.indexed += 1;
    if (!hasDescription || !hasTags) acc['to-enrich'] += 1;

    return acc;
  }, { ...EMPTY_COUNTS });

  const total = documents.length;
  const safeTotal = Math.max(total, 1);

  const percents = (Object.keys(counts) as DocumentQualityKey[]).reduce<Record<DocumentQualityKey, number>>(
    (acc, key) => {
      acc[key] = Math.round((counts[key] / safeTotal) * 100);
      return acc;
    },
    { ...EMPTY_COUNTS }
  );

  return {
    total,
    counts,
    percents,
    bridge: {
      withDescription: counts.described,
      withoutDescription: Math.max(total - counts.described, 0),
      withTags: counts.tagged,
      withoutTags: Math.max(total - counts.tagged, 0),
      withBoth: counts.indexed,
    },
  };
}
