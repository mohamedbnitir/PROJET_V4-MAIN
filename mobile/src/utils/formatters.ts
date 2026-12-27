import type {
  ConfidentialityLevel,
  DocumentCategory,
  DocumentStatus,
  UserRole,
} from '@/types';

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  DECISION: 'Decision',
  CIRCULAIRE: 'Circulaire',
  RAPPORT: 'Rapport',
  BUDGET: 'Budget',
  RH: 'RH',
  CORRESPONDANCE: 'Correspondance',
  PROJET_PEDAGOGIQUE: 'Pedagogie',
  INSPECTION: 'Inspection',
  ARCHIVE: 'Archive',
  AUTRE: 'Autre',
};

export const STATUS_LABELS: Record<DocumentStatus, string> = {
  BROUILLON: 'Brouillon',
  EN_REVISION: 'En revision',
  EN_ATTENTE: 'En attente',
  APPROUVE: 'Approuve',
  REJETE: 'Rejete',
  ARCHIVE: 'Archive',
};

export const CONFIDENTIALITY_LABELS: Record<ConfidentialityLevel, string> = {
  PUBLIC: 'Public',
  INTERNE: 'Interne',
  CONFIDENTIEL: 'Confidentiel',
  SECRET: 'Secret',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Administrateur',
  CADRE: 'Cadre',
  INSPECTEUR: 'Inspecteur',
  RH: 'Ressources humaines',
  COMPTABLE: 'Comptable',
  CONSULTANT: 'Consultant',
};

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  const units = ['o', 'Ko', 'Mo', 'Go'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
}

export function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getInitials(firstName?: string | null, lastName?: string | null, fallback = 'U'): string {
  const a = firstName?.trim().charAt(0) ?? '';
  const b = lastName?.trim().charAt(0) ?? '';
  const initials = `${a}${b}`.toUpperCase();
  return initials || fallback.charAt(0).toUpperCase();
}

export function getFullName(
  firstName?: string | null,
  lastName?: string | null,
  email?: string
): string {
  const joined = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(' ');
  return joined || email || 'Utilisateur';
}
