import type { AuditLog } from '../types/audit.types.js';

export function isAIAuditLog(log: AuditLog): boolean {
  const action = log.action.toLowerCase();
  const detailsText = JSON.stringify(log.details ?? {}).toLowerCase();

  return (
    action.includes('ai') ||
    detailsText.includes('ai') ||
    detailsText.includes('summary') ||
    detailsText.includes('category') ||
    detailsText.includes('report')
  );
}

export function summarizeAIAuditDetails(details: Record<string, unknown>): string {
  const parts: string[] = [];

  if (details.action === 'reset_ai_insights') {
    parts.push('resume, categorie et rapport IA reinitialises');
  } else if (details.action === 'remove_ai_report') {
    parts.push('rapport IA detaille retire');
  } else if (details.action === 'save_ai_insights') {
    parts.push('insights IA enregistres ou mis a jour');
  }

  if (typeof details.aiSummaryStored === 'boolean') {
    parts.push(details.aiSummaryStored ? 'resume IA enregistre' : 'resume IA non enregistre');
  }
  if (typeof details.aiCategoryStored === 'boolean') {
    parts.push(details.aiCategoryStored ? 'categorie IA enregistree' : 'categorie IA non enregistree');
  }
  if (typeof details.aiReportStored === 'boolean') {
    parts.push(details.aiReportStored ? 'rapport detaille conserve' : 'rapport detaille retire');
  }
  if (typeof details.aiReportRemoved === 'boolean' && details.aiReportRemoved) {
    parts.push('suppression serveur du rapport IA');
  }
  if (typeof details.aiInsightsReset === 'boolean' && details.aiInsightsReset) {
    parts.push('nettoyage complet du contexte IA');
  }

  if (parts.length > 0) {
    return Array.from(new Set(parts)).join(' | ');
  }

  const compact = JSON.stringify(details);
  return compact.length > 160 ? `${compact.slice(0, 157)}...` : compact;
}

export function formatAIAuditTitle(log: AuditLog): string {
  const action = log.details?.action;

  if (action === 'save_ai_insights') return 'Insights IA enregistres';
  if (action === 'remove_ai_report') return 'Rapport IA detaille retire';
  if (action === 'reset_ai_insights') return 'Insights IA reinitialises';

  return log.action
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
