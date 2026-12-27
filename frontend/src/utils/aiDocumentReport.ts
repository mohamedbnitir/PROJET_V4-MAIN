import type { ClassificationResult, ExtractionResult, SummarizationResult } from '@/services/aiService';

const STORAGE_PREFIX = 'ged:document-ai-report:';

export interface StoredDocumentAIReport {
  documentId: string;
  documentTitle?: string;
  generatedAt: string;
  inputText: string;
  reportText: string;
  classification: ClassificationResult | null;
  summary: SummarizationResult | null;
  extraction: ExtractionResult | null;
}

function getStorageKey(documentId: string) {
  return `${STORAGE_PREFIX}${documentId}`;
}

export function getStoredDocumentAIReport(documentId: string): StoredDocumentAIReport | null {
  if (typeof window === 'undefined') return null;

  try {
    const rawValue = window.localStorage.getItem(getStorageKey(documentId));
    if (!rawValue) return null;
    return JSON.parse(rawValue) as StoredDocumentAIReport;
  } catch {
    return null;
  }
}

export function saveStoredDocumentAIReport(report: StoredDocumentAIReport) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(getStorageKey(report.documentId), JSON.stringify(report));
  } catch {
    // Ignore storage failures and keep the IA workflow usable.
  }
}

export function clearStoredDocumentAIReport(documentId: string) {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.removeItem(getStorageKey(documentId));
  } catch {
    // Ignore storage failures and keep the document view usable.
  }
}
