import type { ConfidentialityLevel, Document, DocumentCategory, DocumentStatus } from '../types/document.types.js';

export type DocumentDistributionEntry = [string, number];

export type DocumentDistributionAnalytics = {
  topCategory: DocumentDistributionEntry | null;
  topStatus: DocumentDistributionEntry | null;
  topConfidentiality: DocumentDistributionEntry | null;
  topUploader: DocumentDistributionEntry | null;
};

function countOccurrences(values: string[]) {
  return values.reduce<Record<string, number>>((acc, value) => {
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
}

function topEntry(entries: Record<string, number>): DocumentDistributionEntry | null {
  return Object.entries(entries).sort((a, b) => b[1] - a[1])[0] ?? null;
}

export function buildDocumentDistributionAnalytics(documents: Document[]): DocumentDistributionAnalytics {
  return {
    topCategory: topEntry(countOccurrences(documents.map((doc) => doc.category as DocumentCategory))),
    topStatus: topEntry(countOccurrences(documents.map((doc) => doc.status as DocumentStatus))),
    topConfidentiality: topEntry(countOccurrences(documents.map((doc) => doc.confidentialityLevel as ConfidentialityLevel))),
    topUploader: topEntry(
      countOccurrences(documents.map((doc) => doc.uploaderName?.trim() || doc.uploadedBy || 'Auteur non renseigne'))
    ),
  };
}
