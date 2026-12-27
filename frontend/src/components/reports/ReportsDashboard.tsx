import { useEffect, useMemo, useState } from 'react';
import { FileText, Users, Clock, TrendingUp, ArrowRight, Upload } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Spinner } from '@/components/common/Spinner';
import { BarChart } from './BarChart';
import { PieChart } from './PieChart';
import { usePermissions } from '@/hooks/usePermissions';
import { auditService } from '@/services/auditService';
import { reportService, type DashboardStats } from '@/services/reportService';
import type { AuditLog } from '@/types/audit.types';
import { CATEGORY_LABELS, CONFIDENTIALITY_LABELS, ROLE_LABELS, STATUS_LABELS } from '@/utils/constants';
import { formatDateTime, formatRelative } from '@/utils/formatters';
import { formatAIAuditTitle, isAIAuditLog, summarizeAIAuditDetails } from '@/utils/auditAI';
import { cn } from '@/utils/helpers';

export function ReportsDashboard() {
  const navigate = useNavigate();
  const { canManageUsers, canApproveWorkflow, canViewAudit, canUpload } = usePermissions();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentAIAuditLogs, setRecentAIAuditLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      reportService.getDashboardStats(),
      canViewAudit ? auditService.list({ page: 1, limit: 10 }).then((response) => response.data) : Promise.resolve([]),
    ])
      .then(([dashboardStats, auditLogs]) => {
        setStats(dashboardStats);
        setRecentAIAuditLogs((auditLogs as AuditLog[]).filter(isAIAuditLog).slice(0, 4));
      })
      .finally(() => setIsLoading(false));
  }, [canViewAudit]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spinner size="lg" className="text-blue-400" />
      </div>
    );
  }

  if (!stats) {
    return <p className="py-12 text-center text-sm text-slate-500">Donnees indisponibles</p>;
  }

  const statCards = [
    {
      label: 'Total documents',
      value: stats.totalDocuments,
      icon: FileText,
      iconBg: 'rgba(37,99,235,0.20)',
      helper: 'Ouvrir la base documentaire',
      to: '/documents',
    },
    {
      label: 'Utilisateurs',
      value: stats.totalUsers,
      icon: Users,
      iconBg: 'rgba(16,185,129,0.20)',
      helper: canManageUsers ? 'Acceder a la gestion des comptes' : 'Synthese des comptes actifs',
      to: canManageUsers ? '/users' : '/reports',
    },
    {
      label: 'En attente',
      value: stats.pendingWorkflows,
      icon: Clock,
      iconBg: 'rgba(245,158,11,0.20)',
      helper: canApproveWorkflow ? 'Traiter les workflows en attente' : 'Suivi analytique des validations',
      to: canApproveWorkflow ? '/workflow?filter=all' : '/reports',
    },
    {
      label: 'Ce mois',
      value: stats.documentsThisMonth,
      icon: TrendingUp,
      iconBg: 'rgba(139,92,246,0.20)',
      helper: 'Voir les ajouts recents',
      to: '/documents',
    },
  ];
  const topCategory = stats.byCategory[0] ?? null;
  const topStatus = stats.byStatus[0] ?? null;
  const topConfidentiality = stats.byConfidentiality[0] ?? null;
  const reportsUploadHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set('returnTo', '/reports');

    if (topCategory?.label && topCategory.label in CATEGORY_LABELS) {
      params.set('category', topCategory.label);
    }

    if (topConfidentiality?.label && topConfidentiality.label in CONFIDENTIALITY_LABELS) {
      params.set('confidentiality', topConfidentiality.label);
    }

    params.set('description', 'Import prepare depuis les rapports avec le contexte documentaire dominant.');
    return `/upload?${params.toString()}`;
  }, [topCategory, topConfidentiality]);
  const topCategories = stats.byCategory.slice(0, 3);
  const topStatuses = stats.byStatus.slice(0, 3);
  const topConfidentialities = stats.byConfidentiality.slice(0, 3);
  const topUploaders = stats.byUploader.slice(0, 5);
  const topRoles = stats.byRole.slice(0, 3);
  const topUserStatuses = stats.byUserStatus.slice(0, 4);
  const statusOrder = ['BROUILLON', 'EN_REVISION', 'EN_ATTENTE', 'APPROUVE', 'REJETE', 'ARCHIVE'] as const;
  const confidentialityOrder = ['PUBLIC', 'INTERNE', 'CONFIDENTIEL', 'SECRET'] as const;
  const orderedStatuses = statusOrder
    .map((status) => stats.byStatus.find((item) => item.label === status))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const orderedConfidentialities = confidentialityOrder
    .map((level) => stats.byConfidentiality.find((item) => item.label === level))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));
  const recentMonthlyActivity = [...stats.monthly].slice(-3).reverse();
  const latestMonth = stats.monthly.length > 0 ? stats.monthly[stats.monthly.length - 1] : null;
  const previousMonth = stats.monthly.length > 1 ? stats.monthly[stats.monthly.length - 2] : null;
  const topRecentMonth =
    recentMonthlyActivity.length > 0
      ? recentMonthlyActivity.reduce((top, item) => (item.value > top.value ? item : top))
      : null;
  const monthlyDelta = latestMonth && previousMonth ? latestMonth.value - previousMonth.value : 0;
  const monthlyDeltaPercent =
    latestMonth && previousMonth
      ? previousMonth.value === 0
        ? latestMonth.value > 0
          ? 100
          : 0
        : Math.round((monthlyDelta / previousMonth.value) * 100)
      : 0;
  const sensitiveDocuments =
    (stats.byConfidentiality.find((item) => item.label === 'CONFIDENTIEL')?.value ?? 0) +
    (stats.byConfidentiality.find((item) => item.label === 'SECRET')?.value ?? 0);
  const waitingDocuments = stats.byStatus.find((item) => item.label === 'EN_ATTENTE')?.value ?? 0;
  const inProgressDocuments =
    (stats.byStatus.find((item) => item.label === 'BROUILLON')?.value ?? 0) +
    (stats.byStatus.find((item) => item.label === 'EN_REVISION')?.value ?? 0) +
    waitingDocuments;
  const completedDocuments =
    (stats.byStatus.find((item) => item.label === 'APPROUVE')?.value ?? 0) +
    (stats.byStatus.find((item) => item.label === 'ARCHIVE')?.value ?? 0);
  const rejectedDocuments = stats.byStatus.find((item) => item.label === 'REJETE')?.value ?? 0;
  const suspendedUsers = stats.byUserStatus.find((item) => item.label === 'SUSPENDED')?.value ?? 0;
  const pendingUsers = stats.byUserStatus.find((item) => item.label === 'PENDING')?.value ?? 0;
  const secretDocuments = stats.byConfidentiality.find((item) => item.label === 'SECRET')?.value ?? 0;
  const mfaEnabledUsers = stats.byMfaStatus.find((item) => item.label === 'ENABLED')?.value ?? 0;
  const mfaDisabledUsers = stats.byMfaStatus.find((item) => item.label === 'DISABLED')?.value ?? 0;
  const mfaCoverage = Math.round((mfaEnabledUsers / Math.max(stats.totalUsers, 1)) * 100);
  const safeDocumentTotal = Math.max(stats.totalDocuments, 1);
  const indexedDocumentRate = Math.round((stats.indexedDocuments / safeDocumentTotal) * 100);
  const qualityFocus = [
    {
      key: 'description',
      label: 'Descriptions',
      percent: Math.round((stats.describedDocuments / safeDocumentTotal) * 100),
      helper: `${stats.describedDocuments.toLocaleString('fr-FR')} document(s) avec description`,
    },
    {
      key: 'tags',
      label: 'Tags',
      percent: Math.round((stats.taggedDocuments / safeDocumentTotal) * 100),
      helper: `${stats.taggedDocuments.toLocaleString('fr-FR')} document(s) avec tags`,
    },
    {
      key: 'versions',
      label: 'Versions',
      percent: Math.round((stats.versionedDocuments / safeDocumentTotal) * 100),
      helper: `${stats.versionedDocuments.toLocaleString('fr-FR')} document(s) multiversions`,
    },
  ].sort((a, b) => a.percent - b.percent)[0];
  const qualityHighlights = [
    {
      key: 'quality-priority',
      label: 'Priorite faible',
      value: qualityFocus.label,
      helper: `${qualityFocus.percent}% de couverture`,
      to: '/documents?quality=to-enrich',
      tone: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
    },
    {
      key: 'quality-indexed',
      label: 'Dossiers bien indexes',
      value: `${indexedDocumentRate}%`,
      helper: `${stats.indexedDocuments.toLocaleString('fr-FR')} document(s) complets`,
      to: '/documents?quality=indexed',
      tone: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
    },
    {
      key: 'quality-to-enrich',
      label: 'Dossiers a enrichir',
      value: stats.documentsToEnrich.toLocaleString('fr-FR'),
      helper: 'Metadonnees encore incompletes',
      to: '/documents?quality=to-enrich',
      tone: 'bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/25',
    },
    {
      key: 'quality-multiversion',
      label: 'Documents multiversions',
      value: stats.versionedDocuments.toLocaleString('fr-FR'),
      helper: `${Math.round((stats.versionedDocuments / safeDocumentTotal) * 100)}% du parc`,
      to: '/documents?quality=versioned',
      tone: 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/25',
    },
  ];
  const aiInsights = [
    {
      key: 'ai-enriched',
      label: 'Documents enrichis',
      value: stats.aiEnrichedDocuments,
      helper: 'Resume IA ou categorie IA disponible',
      tone: 'bg-violet-500/[0.12]',
      onClick: () => navigate('/documents?ai=enriched'),
    },
    {
      key: 'ai-applied',
      label: 'IA reinjectee',
      value: stats.aiAppliedDocuments,
      helper: 'Suggestions IA deja reprises dans les metadonnees',
      tone: 'bg-emerald-500/[0.12]',
      onClick: () => navigate('/documents?ai=applied'),
    },
    {
      key: 'ai-review',
      label: 'IA a revoir',
      value: stats.aiReviewDocuments,
      helper: 'Suggestions encore a valider ou appliquer',
      tone: 'bg-rose-500/[0.12]',
      onClick: () => navigate('/documents?ai=to-review'),
    },
    {
      key: 'ai-summary',
      label: 'Resumes IA',
      value: stats.aiSummarizedDocuments,
      helper: 'Documents avec resume persiste',
      tone: 'bg-cyan-500/[0.12]',
      onClick: () => navigate('/documents?ai=enriched&aiDetail=summary'),
    },
    {
      key: 'ai-category',
      label: 'Categories IA',
      value: stats.aiCategorizedDocuments,
      helper: 'Documents avec categorie IA persistee',
      tone: 'bg-amber-500/[0.12]',
      onClick: () => navigate('/documents?ai=enriched&aiDetail=category'),
    },
  ];
  const aiCoverageRate = Math.round((stats.aiEnrichedDocuments / Math.max(stats.totalDocuments, 1)) * 100);
  const aiAppliedRate = Math.round((stats.aiAppliedDocuments / Math.max(stats.totalDocuments, 1)) * 100);
  const aiReviewRate = Math.round((stats.aiReviewDocuments / Math.max(stats.totalDocuments, 1)) * 100);
  const aiAuditHighlights = useMemo(() => {
    const saved = recentAIAuditLogs.filter((log) => log.details?.action === 'save_ai_insights').length;
    const removed = recentAIAuditLogs.filter((log) => log.details?.action === 'remove_ai_report').length;
    const reset = recentAIAuditLogs.filter((log) => log.details?.action === 'reset_ai_insights').length;

    return { saved, removed, reset };
  }, [recentAIAuditLogs]);
  const aiQualityBridge = [
    {
      key: 'ai-review-to-enrich',
      label: 'IA a revoir et a enrichir',
      value: stats.aiReviewToEnrichDocuments,
      helper: 'Suggestions IA presentes, mais dossier encore incomplet',
      tone: 'border-amber-500/20 bg-amber-500/[0.06]',
      onClick: () => navigate('/documents?ai=to-review&quality=to-enrich'),
    },
    {
      key: 'ai-applied-indexed',
      label: 'IA exploitee et bien indexee',
      value: stats.aiAppliedIndexedDocuments,
      helper: 'Suggestions deja reinjectees avec description et tags',
      tone: 'border-emerald-500/20 bg-emerald-500/[0.06]',
      onClick: () => navigate('/documents?ai=applied&quality=indexed'),
    },
  ];
  const documentQualityMetrics = [
    {
      key: 'described-documents',
      label: 'Documents documentes',
      value: stats.describedDocuments,
      percent: Math.round((stats.describedDocuments / safeDocumentTotal) * 100),
      helper: 'Documents avec description renseignee',
      onClick: () => navigate('/documents?quality=described'),
      tone: 'bg-blue-500/[0.12]',
    },
    {
      key: 'tagged-documents',
      label: 'Documents etiquetes',
      value: stats.taggedDocuments,
      percent: Math.round((stats.taggedDocuments / safeDocumentTotal) * 100),
      helper: 'Documents avec un ou plusieurs tags',
      onClick: () => navigate('/documents?quality=tagged'),
      tone: 'bg-emerald-500/[0.12]',
    },
    {
      key: 'versioned-documents',
      label: 'Documents multiversions',
      value: stats.versionedDocuments,
      percent: Math.round((stats.versionedDocuments / safeDocumentTotal) * 100),
      helper: 'Documents ayant deja connu plusieurs versions',
      onClick: () => navigate('/documents?quality=versioned'),
      tone: 'bg-violet-500/[0.12]',
    },
  ];
  const workflowRates = [
    {
      key: 'approved-rate',
      label: 'Taux d approbation',
      value: Math.round((completedDocuments / safeDocumentTotal) * 100),
      helper: `${completedDocuments.toLocaleString('fr-FR')} document(s) approuves ou archives`,
      tone: 'bg-emerald-500/[0.12]',
      onClick: () => navigate('/documents?status=APPROUVE'),
    },
    {
      key: 'pending-rate',
      label: 'Taux en attente',
      value: Math.round((waitingDocuments / safeDocumentTotal) * 100),
      helper: `${waitingDocuments.toLocaleString('fr-FR')} document(s) a traiter`,
      tone: 'bg-amber-500/[0.12]',
      onClick: () => navigate('/documents?status=EN_ATTENTE'),
    },
    {
      key: 'rejected-rate',
      label: 'Taux de rejet',
      value: Math.round((rejectedDocuments / safeDocumentTotal) * 100),
      helper: `${rejectedDocuments.toLocaleString('fr-FR')} document(s) rejetes`,
      tone: 'bg-rose-500/[0.12]',
      onClick: () => navigate('/documents?status=REJETE'),
    },
  ];
  const workflowHighlights = [
    {
      key: 'workflow-pending',
      label: 'A traiter',
      value: waitingDocuments.toLocaleString('fr-FR'),
      helper: 'Documents en attente de validation',
      to: '/documents?status=EN_ATTENTE',
      tone: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
    },
    {
      key: 'workflow-in-progress',
      label: 'En cours',
      value: inProgressDocuments.toLocaleString('fr-FR'),
      helper: 'Brouillons, revisions et attentes',
      to: '/documents?status=EN_ATTENTE',
      tone: 'bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/25',
    },
    {
      key: 'workflow-completed',
      label: 'Aboutis',
      value: completedDocuments.toLocaleString('fr-FR'),
      helper: 'Documents approuves ou archives',
      to: '/documents?status=APPROUVE',
      tone: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
    },
    {
      key: 'workflow-rejected',
      label: 'Rejetes',
      value: rejectedDocuments.toLocaleString('fr-FR'),
      helper: 'Elements a reprendre rapidement',
      to: '/documents?status=REJETE',
      tone: 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25',
    },
  ];
  const workflowAIHighlights = [
    {
      key: 'workflow-ai-review',
      label: 'En attente avec IA a revoir',
      value: stats.pendingWorkflowAIReviewDocuments.toLocaleString('fr-FR'),
      helper: 'Documents en validation avec suggestions IA encore non exploitees',
      to: canApproveWorkflow ? '/workflow?filter=ai-review' : '/documents?status=EN_ATTENTE&ai=to-review',
      tone: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
    },
    {
      key: 'workflow-ai-applied',
      label: 'En attente avec IA exploitee',
      value: stats.pendingWorkflowAIAppliedDocuments.toLocaleString('fr-FR'),
      helper: 'Documents en validation avec suggestions IA deja reinjectees',
      to: canApproveWorkflow ? '/workflow?filter=ai-ready' : '/documents?status=EN_ATTENTE&ai=applied',
      tone: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
    },
  ];
  const sensitiveFlows = [
    {
      key: 'confidential-pending',
      label: 'Confidentiels en attente',
      value: stats.sensitivePendingDocuments,
      helper: 'Documents confidentiels encore en validation',
      tone: 'border-amber-500/20 bg-amber-500/[0.06]',
      onClick: () => navigate('/documents?status=EN_ATTENTE&confidentiality=CONFIDENTIEL'),
    },
    {
      key: 'secret-pending',
      label: 'Secrets en attente',
      value: stats.secretPendingDocuments,
      helper: 'Documents secrets a traiter avec priorite',
      tone: 'border-rose-500/20 bg-rose-500/[0.06]',
      onClick: () => navigate('/documents?status=EN_ATTENTE&confidentiality=SECRET'),
    },
    {
      key: 'sensitive-rejected',
      label: 'Sensibles rejetes',
      value: stats.sensitiveRejectedDocuments,
      helper: 'Documents sensibles necessitant une reprise',
      tone: 'border-fuchsia-500/20 bg-fuchsia-500/[0.06]',
      onClick: () => navigate('/documents?status=REJETE'),
    },
  ].filter((item) => item.value > 0);
  const dominantInsight = [
    topCategory
      ? {
          key: `category-${topCategory.label}`,
          label: `Categorie dominante: ${CATEGORY_LABELS[topCategory.label as keyof typeof CATEGORY_LABELS] ?? topCategory.label}`,
          onClick: () => navigate(`/documents?category=${encodeURIComponent(topCategory.label)}`),
        }
      : null,
    topStatus
      ? {
          key: `status-${topStatus.label}`,
          label: `Statut dominant: ${STATUS_LABELS[topStatus.label as keyof typeof STATUS_LABELS] ?? topStatus.label}`,
          onClick: () => navigate(`/documents?status=${encodeURIComponent(topStatus.label)}`),
        }
      : null,
    topConfidentiality
      ? {
          key: `conf-${topConfidentiality.label}`,
          label: `Confidentialite dominante: ${
            CONFIDENTIALITY_LABELS[topConfidentiality.label as keyof typeof CONFIDENTIALITY_LABELS] ?? topConfidentiality.label
          }`,
          onClick: () => navigate(`/documents?confidentiality=${encodeURIComponent(topConfidentiality.label)}`),
        }
      : null,
    topRoles[0]
      ? {
          key: `role-${topRoles[0].label}`,
          label: `Role le plus represente: ${ROLE_LABELS[topRoles[0].label as keyof typeof ROLE_LABELS] ?? topRoles[0].label}`,
          onClick: () => navigate(canManageUsers ? `/users?role=${encodeURIComponent(topRoles[0].label)}` : '/reports'),
        }
      : null,
  ]
    .filter((item): item is { key: string; label: string; onClick: () => void } => Boolean(item))
    .slice(0, 3);
  const coverageMetrics = [
    {
      key: 'sensitive-share',
      label: 'Part sensible',
      value: sensitiveDocuments,
      percent: Math.round((sensitiveDocuments / safeDocumentTotal) * 100),
      helper: 'Confidentiel + Secret',
      tone: 'bg-amber-500/[0.12]',
      onClick: () => navigate('/documents?confidentiality=CONFIDENTIEL'),
    },
    {
      key: 'in-progress-share',
      label: 'Part en traitement',
      value: inProgressDocuments,
      percent: Math.round((inProgressDocuments / safeDocumentTotal) * 100),
      helper: 'Brouillon + Revision + Attente',
      tone: 'bg-blue-500/[0.12]',
      onClick: () => navigate('/documents?status=EN_ATTENTE'),
    },
    {
      key: 'completed-share',
      label: 'Part aboutie',
      value: completedDocuments,
      percent: Math.round((completedDocuments / safeDocumentTotal) * 100),
      helper: 'Approuve + Archive',
      tone: 'bg-emerald-500/[0.12]',
      onClick: () => navigate('/documents?status=APPROUVE'),
    },
  ];
  const attentionItems = [
    {
      key: 'pending-documents',
      label: 'Validations en attente',
      value: waitingDocuments,
      helper: 'Documents a traiter dans le workflow',
      tone: 'border-amber-500/20 bg-amber-500/[0.06]',
      onClick: () => navigate('/documents?status=EN_ATTENTE'),
    },
    {
      key: 'rejected-documents',
      label: 'Documents rejetes',
      value: rejectedDocuments,
      helper: 'Elements a reprendre ou a corriger',
      tone: 'border-rose-500/20 bg-rose-500/[0.06]',
      onClick: () => navigate('/documents?status=REJETE'),
    },
    {
      key: 'secret-documents',
      label: 'Documents secrets',
      value: secretDocuments,
      helper: 'Contenus les plus sensibles de la GED',
      tone: 'border-fuchsia-500/20 bg-fuchsia-500/[0.06]',
      onClick: () => navigate('/documents?confidentiality=SECRET'),
    },
    {
      key: 'suspended-users',
      label: 'Comptes suspendus',
      value: suspendedUsers,
      helper: canManageUsers ? 'Verifier les comptes bloques' : 'Suivi de l etat des comptes',
      tone: 'border-slate-400/20 bg-slate-400/[0.08]',
      onClick: () => navigate(canManageUsers ? '/users?status=SUSPENDED' : '/reports'),
    },
    {
      key: 'pending-users',
      label: 'Comptes en attente',
      value: pendingUsers,
      helper: canManageUsers ? 'Finaliser l activation ou la revue' : 'Comptes non finalises',
      tone: 'border-blue-500/20 bg-blue-500/[0.06]',
      onClick: () => navigate(canManageUsers ? '/users?status=PENDING' : '/reports'),
    },
  ].filter((item) => item.value > 0);
  const accountHighlights = [
    {
      key: 'accounts-secure',
      label: 'MFA active',
      value: mfaEnabledUsers.toLocaleString('fr-FR'),
      helper: `${mfaCoverage}% des comptes proteges`,
      to: canManageUsers ? '/users' : '/reports',
      tone: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
    },
    {
      key: 'accounts-reinforce',
      label: 'A renforcer',
      value: mfaDisabledUsers.toLocaleString('fr-FR'),
      helper: 'Comptes sans MFA actif',
      to: canManageUsers ? '/users' : '/reports',
      tone: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
    },
    {
      key: 'accounts-suspended',
      label: 'Suspendus',
      value: suspendedUsers.toLocaleString('fr-FR'),
      helper: 'Comptes bloques ou mis en pause',
      to: canManageUsers ? '/users?status=SUSPENDED' : '/reports',
      tone: 'bg-slate-500/15 text-slate-300 ring-1 ring-slate-500/25',
    },
    {
      key: 'accounts-pending',
      label: 'En attente',
      value: pendingUsers.toLocaleString('fr-FR'),
      helper: 'Comptes a finaliser',
      to: canManageUsers ? '/users?status=PENDING' : '/reports',
      tone: 'bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/25',
    },
  ];

  return (
    <div className="space-y-6">
      {canUpload && (
        <div className="card p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Import contextuel</p>
              <p className="mt-1 text-sm font-semibold text-white">Ouvrir l import avec les tendances dominantes deja pre-remplies.</p>
              <p className="mt-1 text-xs text-slate-500">
                La categorie et la confidentialite dominantes du perimetre analytique sont injectees dans le formulaire.
              </p>
            </div>
            <button type="button" onClick={() => navigate(reportsUploadHref)} className="btn-primary h-10 px-4 text-sm">
              <Upload className="h-4 w-4" />
              Importer depuis les rapports
            </button>
          </div>
        </div>
      )}

      {dominantInsight.length > 0 && (
        <div className="card p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture instantanee</p>
              <h2 className="mt-2 text-lg font-semibold text-white">Tendances dominantes de la GED</h2>
              <p className="mt-1 text-xs text-slate-500">Resume rapide des equilibres les plus visibles sur les documents et les comptes.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {dominantInsight.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.07] hover:text-white"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {latestMonth && previousMonth && (
        <div className="card p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tendance mensuelle</p>
              <h2 className="mt-2 text-lg font-semibold text-white">Evolution recente de l'activite documentaire</h2>
              <p className="mt-1 text-xs text-slate-500">
                Comparaison entre {previousMonth.label} et {latestMonth.label} sur les documents enregistres.
              </p>
            </div>
            <div
              className={cn(
                'inline-flex items-center rounded-full px-3 py-1.5 text-xs font-semibold',
                monthlyDelta > 0
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                  : monthlyDelta < 0
                    ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25'
                    : 'bg-slate-500/15 text-slate-300 ring-1 ring-slate-500/25'
              )}
            >
              {monthlyDelta > 0 ? '+' : ''}
              {monthlyDelta} document(s)
              {monthlyDelta !== 0 && ` (${monthlyDeltaPercent > 0 ? '+' : ''}${monthlyDeltaPercent}%)`}
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{previousMonth.label}</p>
              <p className="mt-2 text-2xl font-extrabold text-white">{previousMonth.value.toLocaleString('fr-FR')}</p>
              <p className="mt-1 text-xs text-slate-500">Documents enregistres sur le mois precedent</p>
            </div>

            <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{latestMonth.label}</p>
              <p className="mt-2 text-2xl font-extrabold text-white">{latestMonth.value.toLocaleString('fr-FR')}</p>
              <p className="mt-1 text-xs text-slate-500">Documents enregistres sur le mois courant</p>
            </div>

            <button
              type="button"
              onClick={() => navigate('/documents')}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture rapide</p>
              <p className="mt-2 text-lg font-semibold text-white">
                {monthlyDelta > 0 ? 'Activite en hausse' : monthlyDelta < 0 ? 'Activite en baisse' : 'Activite stable'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Ouvrir la base documentaire pour approfondir la tendance recente.
              </p>
            </button>
          </div>
        </div>
      )}

      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Taux de pilotage documentaire</h3>
            <p className="mt-1 text-xs text-slate-500">Lecture rapide des parts approuvees, en attente et rejetees dans l ensemble documentaire</p>
          </div>
          <span className="badge-emerald">Ratios</span>
        </div>

        <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {workflowHighlights.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.to)}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-lg font-bold text-white">{item.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-[11px]', item.tone)}>
                  Ouvrir
                </span>
              </div>
            </button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {workflowRates.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-3xl font-extrabold text-white">{item.value}%</p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
                <div className={cn('rounded-full px-2 py-1 text-[11px] font-semibold text-white', item.tone)}>
                  {item.value}%
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
                <div className={cn('h-full rounded-full', item.tone)} style={{ width: `${Math.min(item.value, 100)}%` }} />
              </div>
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {workflowAIHighlights.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.to)}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-lg font-bold text-white">{item.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-[11px]', item.tone)}>Ouvrir</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {sensitiveFlows.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Flux documentaires sensibles</h3>
              <p className="mt-1 text-xs text-slate-500">Suivi cible des documents confidentiels et secrets dans les etapes critiques</p>
            </div>
            <span className="badge-rose">Sensibles</span>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {sensitiveFlows.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className={cn(
                  'rounded-2xl border px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20',
                  item.tone
                )}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
                <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      <div id="reports-quality" className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Qualite documentaire</h3>
            <p className="mt-1 text-xs text-slate-500">Niveau de structuration et de maturite des dossiers dans la GED</p>
          </div>
          <span className="badge-blue">Qualite</span>
        </div>

        <div className="mb-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {qualityHighlights.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.to)}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-lg font-bold text-white">{item.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-[11px]', item.tone)}>
                  Ouvrir
                </span>
              </div>
            </button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {documentQualityMetrics.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-2xl font-extrabold text-white">{item.percent}%</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.value.toLocaleString('fr-FR')} document(s). {item.helper}
                  </p>
                </div>
                <div className={cn('rounded-full px-2 py-1 text-[11px] font-semibold text-white', item.tone)}>
                  {item.value.toLocaleString('fr-FR')}
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
                <div className={cn('h-full rounded-full', item.tone)} style={{ width: `${Math.min(item.percent, 100)}%` }} />
              </div>
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {aiQualityBridge.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className={cn(
                'rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20',
                item.tone
              )}
            >
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
              <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
              <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Couverture IA documentaire</h3>
            <p className="mt-1 text-xs text-slate-500">Suivi des documents deja enrichis par les outils IA de la GED</p>
          </div>
          <span className="badge-purple">IA</span>
        </div>

        <div className="mb-4 grid gap-4 md:grid-cols-3">
          {aiInsights.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
                <div className={cn('rounded-full px-2 py-1 text-[11px] font-semibold text-white', item.tone)}>
                  {item.value.toLocaleString('fr-FR')}
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Taux de couverture IA</p>
              <p className="mt-2 text-3xl font-extrabold text-white">{aiCoverageRate}%</p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.aiEnrichedDocuments.toLocaleString('fr-FR')} document(s) enrichi(s) sur {stats.totalDocuments.toLocaleString('fr-FR')} au total.
              </p>
            </div>
            <button type="button" onClick={() => navigate('/documents?ai=enriched')} className="btn-secondary h-9 px-3 text-xs">
              Voir les documents IA
            </button>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
            <div className="h-full rounded-full bg-violet-500/70" style={{ width: `${Math.min(aiCoverageRate, 100)}%` }} />
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <button
            type="button"
            onClick={() => navigate('/documents?ai=applied')}
            className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">IA exploitee</p>
            <p className="mt-2 text-2xl font-extrabold text-white">{aiAppliedRate}%</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.aiAppliedDocuments.toLocaleString('fr-FR')} document(s) ont deja reinjecte des suggestions IA.
            </p>
          </button>
          <button
            type="button"
            onClick={() => navigate('/documents?ai=to-review')}
            className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">IA encore a revoir</p>
            <p className="mt-2 text-2xl font-extrabold text-white">{aiReviewRate}%</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.aiReviewDocuments.toLocaleString('fr-FR')} document(s) restent a verifier ou exploiter.
            </p>
          </button>
        </div>

        {canViewAudit && recentAIAuditLogs.length > 0 && (
          <div className="mt-4 rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-cyan-200">Activite IA recente</p>
                <p className="mt-1 text-xs text-cyan-100/80">
                  Dernieres operations IA tracees, avec un angle analytique.
                </p>
              </div>
              <button type="button" onClick={() => navigate('/audit?action=save_ai_insights')} className="btn-secondary h-9 px-3 text-xs">
                Ouvrir l'audit
              </button>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Enregistrements IA</p>
                <p className="mt-2 text-lg font-semibold text-white">{aiAuditHighlights.saved}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rapports retires</p>
                <p className="mt-2 text-lg font-semibold text-white">{aiAuditHighlights.removed}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reinitialisations</p>
                <p className="mt-2 text-lg font-semibold text-white">{aiAuditHighlights.reset}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {recentAIAuditLogs.map((log) => (
                <div key={log.id} className="rounded-2xl border border-white/10 bg-black/10 px-4 py-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-semibold text-white">{formatAIAuditTitle(log)}</p>
                      <p className="mt-1 text-xs text-slate-400">
                        {log.userName || log.userId || 'Systeme'} · {formatDateTime(log.createdAt)} · {formatRelative(log.createdAt)}
                      </p>
                      <p className="mt-2 text-xs text-cyan-100/80">{summarizeAIAuditDetails(log.details)}</p>
                    </div>
                    <span
                      className={cn(
                        'rounded-full border px-2.5 py-1 text-[11px]',
                        log.success
                          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                      )}
                    >
                      {log.success ? 'Succes' : 'Echec'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Maturite documentaire</p>
          <p className="mt-2 text-lg font-semibold text-white">Dossiers bien indexes</p>
          <p className="mt-2 text-3xl font-extrabold text-white">{indexedDocumentRate}%</p>
          <p className="mt-1 text-xs text-slate-500">
            {stats.indexedDocuments.toLocaleString('fr-FR')} document(s) cumulent deja description et tags.
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
            <div className="h-full rounded-full bg-emerald-500/70" style={{ width: `${Math.min(indexedDocumentRate, 100)}%` }} />
          </div>
        </div>

        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Maturite documentaire</p>
          <p className="mt-2 text-lg font-semibold text-white">Dossiers a enrichir</p>
          <p className="mt-2 text-3xl font-extrabold text-white">{stats.documentsToEnrich.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            Documents encore incomplets sur les metadonnees essentielles ou l indexation.
          </p>
          <button
            type="button"
            onClick={() => navigate('/documents?quality=to-enrich')}
            className="btn-secondary mt-4 h-9 px-3 text-xs"
          >
            Ouvrir les documents
          </button>
        </div>
      </div>

      {qualityFocus && (
        <div className="card p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Point faible qualite</p>
              <h3 className="mt-2 text-lg font-semibold text-white">{qualityFocus.label} a renforcer</h3>
              <p className="mt-1 text-xs text-slate-500">
                C est actuellement l axe le moins couvert dans la structuration documentaire.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/documents?quality=to-enrich')}
              className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20"
            >
              <p className="text-2xl font-extrabold text-white">{qualityFocus.percent}%</p>
              <p className="mt-1 text-xs text-slate-500">{qualityFocus.helper}</p>
              <p className="mt-2 text-xs font-semibold text-amber-200">Ouvrir les documents pour les enrichir</p>
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon;
          return (
            <button
              key={stat.label}
              type="button"
              onClick={() => navigate(stat.to)}
              className="stat-card text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ background: stat.iconBg }}>
                <Icon className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-2xl font-extrabold tabular-nums text-white">{stat.value.toLocaleString('fr-FR')}</p>
                <p className="text-xs text-slate-400">{stat.label}</p>
                <p className="mt-1 text-[11px] text-slate-500">{stat.helper}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Lecture rapide des comptes</h3>
            <p className="mt-1 text-xs text-slate-500">Vue immediate sur la securite et l etat des comptes utilisateurs</p>
          </div>
          <span className="badge-emerald">Comptes</span>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {accountHighlights.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate(item.to)}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-lg font-bold text-white">{item.value}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-[11px]', item.tone)}>
                  Ouvrir
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Categorie dominante</p>
          <p className="mt-2 text-lg font-semibold text-white">
            {topCategory ? CATEGORY_LABELS[topCategory.label as keyof typeof CATEGORY_LABELS] ?? topCategory.label : 'Aucune donnee'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {topCategory ? `${topCategory.value} document(s)` : 'La repartition par categorie n est pas disponible.'}
          </p>
          {topCategory && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => navigate(`/documents?category=${encodeURIComponent(topCategory.label)}`)}
                className="btn-secondary h-9 px-3 text-xs"
              >
                Voir les documents
              </button>
            </div>
          )}
        </div>

        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Statut dominant</p>
          <p className="mt-2 text-lg font-semibold text-white">
            {topStatus ? STATUS_LABELS[topStatus.label as keyof typeof STATUS_LABELS] ?? topStatus.label : 'Aucune donnee'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {topStatus ? `${topStatus.value} document(s)` : 'La repartition par statut n est pas disponible.'}
          </p>
          {topStatus && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => navigate(`/documents?status=${encodeURIComponent(topStatus.label)}`)}
                className="btn-secondary h-9 px-3 text-xs"
              >
                Voir les documents
              </button>
            </div>
          )}
        </div>

        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Confidentialite dominante</p>
          <p className="mt-2 text-lg font-semibold text-white">
            {topConfidentiality
              ? CONFIDENTIALITY_LABELS[topConfidentiality.label as keyof typeof CONFIDENTIALITY_LABELS] ?? topConfidentiality.label
              : 'Aucune donnee'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {topConfidentiality ? `${topConfidentiality.value} document(s)` : 'La repartition par confidentialite n est pas disponible.'}
          </p>
          {topConfidentiality && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => navigate(`/documents?confidentiality=${encodeURIComponent(topConfidentiality.label)}`)}
                className="btn-secondary h-9 px-3 text-xs"
              >
                Voir les documents
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Documents sensibles</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{sensitiveDocuments.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            Total des documents classes `Confidentiel` ou `Secret` dans le perimetre analytique.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => navigate('/documents?confidentiality=CONFIDENTIEL')}
              className="btn-secondary h-9 px-3 text-xs"
            >
              Voir les documents confidentiels
            </button>
          </div>
        </div>

        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Documents en attente</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{waitingDocuments.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            Volume des documents actuellement en attente de traitement ou de validation.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => navigate('/documents?status=EN_ATTENTE')}
              className="btn-secondary h-9 px-3 text-xs"
            >
              Voir les documents en attente
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => navigate('/documents?status=EN_ATTENTE')}
          className="card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cycle documentaire</p>
          <p className="mt-2 text-lg font-semibold text-white">En cours de traitement</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{inProgressDocuments.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">Brouillons, revisions et validations en attente</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/documents?status=APPROUVE')}
          className="card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cycle documentaire</p>
          <p className="mt-2 text-lg font-semibold text-white">Documents aboutis</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{completedDocuments.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">Documents approuves ou archives dans la GED</p>
        </button>

        <button
          type="button"
          onClick={() => navigate('/documents?status=REJETE')}
          className="card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Cycle documentaire</p>
          <p className="mt-2 text-lg font-semibold text-white">Documents rejetes</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{rejectedDocuments.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">Elements necessitant souvent une reprise ou un suivi</p>
        </button>
      </div>

      {attentionItems.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Points d attention</h3>
              <p className="mt-1 text-xs text-slate-500">Les volumes qui meritent un suivi prioritaire dans la GED</p>
            </div>
            <span className="badge-amber">Priorites</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {attentionItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-2xl border px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20',
                  item.tone
                )}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">{item.label}</p>
                  <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-2xl font-extrabold tabular-nums text-white">{item.value.toLocaleString('fr-FR')}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Couverture du parc documentaire</h3>
            <p className="mt-1 text-xs text-slate-500">Vue rapide sur l equilibre entre sensible, en traitement et abouti</p>
          </div>
          <span className="badge-emerald">Synthese</span>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {coverageMetrics.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                  <p className="mt-2 text-2xl font-extrabold text-white">{item.percent}%</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.value.toLocaleString('fr-FR')} document(s) sur {stats.totalDocuments.toLocaleString('fr-FR')}
                  </p>
                </div>
                <div className={cn('rounded-full px-2 py-1 text-[11px] font-semibold text-white', item.tone)}>{item.helper}</div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
                <div
                  className={cn('h-full rounded-full', item.tone)}
                  style={{ width: `${Math.min(item.percent, 100)}%` }}
                />
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Couverture MFA</h3>
            <p className="mt-1 text-xs text-slate-500">Lecture rapide de l activation de l authentification multifacteur sur les comptes</p>
          </div>
          <span className="badge-blue">Securite</span>
        </div>

        <div className="grid gap-4 md:grid-cols-[1.2fr_1fr_1fr]">
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Taux de couverture</p>
            <p className="mt-2 text-3xl font-extrabold text-white">{mfaCoverage}%</p>
            <p className="mt-1 text-xs text-slate-500">
              {mfaEnabledUsers.toLocaleString('fr-FR')} compte(s) avec MFA sur {stats.totalUsers.toLocaleString('fr-FR')}
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
              <div className="h-full rounded-full bg-blue-500/70" style={{ width: `${Math.min(mfaCoverage, 100)}%` }} />
            </div>
          </div>

          <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">MFA active</p>
            <p className="mt-2 text-2xl font-extrabold text-white">{mfaEnabledUsers.toLocaleString('fr-FR')}</p>
            <p className="mt-1 text-xs text-slate-500">Comptes deja proteges par double facteur</p>
          </div>

          <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">MFA inactive</p>
            <p className="mt-2 text-2xl font-extrabold text-white">{mfaDisabledUsers.toLocaleString('fr-FR')}</p>
            <p className="mt-1 text-xs text-slate-500">Comptes restant a renforcer sur le plan securite</p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => navigate(canManageUsers ? '/users' : '/reports')}
          className="card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Securite des comptes</p>
          <p className="mt-2 text-lg font-semibold text-white">Comptes a renforcer</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{mfaDisabledUsers.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            Comptes sans MFA actif, a prioriser pour renforcer l authentification.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate(canManageUsers ? '/users?status=SUSPENDED' : '/reports')}
          className="card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Securite des comptes</p>
          <p className="mt-2 text-lg font-semibold text-white">Comptes suspendus</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{suspendedUsers.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            Comptes bloques demandant souvent une revue administrative ou securitaire.
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate(canManageUsers ? '/users?status=PENDING' : '/reports')}
          className="card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Securite des comptes</p>
          <p className="mt-2 text-lg font-semibold text-white">Comptes en attente</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{pendingUsers.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            Comptes non finalises qui peuvent ralentir l activation et le controle des acces.
          </p>
        </button>
      </div>

      {orderedStatuses.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Etapes du cycle documentaire</h3>
              <p className="mt-1 text-xs text-slate-500">Lecture detaillee des statuts documentaires actuellement presents</p>
            </div>
            <span className="badge-blue">Statuts</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {orderedStatuses.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(`/documents?status=${encodeURIComponent(item.label)}`)}
                className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white">
                    {STATUS_LABELS[item.label as keyof typeof STATUS_LABELS] ?? item.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">Ouvrir les documents dans ce statut</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xl font-extrabold tabular-nums text-white">{item.value.toLocaleString('fr-FR')}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {orderedConfidentialities.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Niveaux de confidentialite</h3>
              <p className="mt-1 text-xs text-slate-500">Lecture detaillee des documents publics, internes, confidentiels et secrets</p>
            </div>
            <span className="badge-cyan">Sensibilite</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {orderedConfidentialities.map((item) => {
              const tone =
                item.label === 'PUBLIC'
                  ? 'border-emerald-500/20 bg-emerald-500/[0.06]'
                  : item.label === 'INTERNE'
                    ? 'border-blue-500/20 bg-blue-500/[0.06]'
                    : item.label === 'CONFIDENTIEL'
                      ? 'border-amber-500/20 bg-amber-500/[0.06]'
                      : 'border-rose-500/20 bg-rose-500/[0.06]';

              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => navigate(`/documents?confidentiality=${encodeURIComponent(item.label)}`)}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-2xl border px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20',
                    tone
                  )}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">
                      {CONFIDENTIALITY_LABELS[item.label as keyof typeof CONFIDENTIALITY_LABELS] ?? item.label}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Ouvrir les documents de ce niveau</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xl font-extrabold tabular-nums text-white">{item.value.toLocaleString('fr-FR')}</span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {topCategories.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Top categories documentaires</h3>
              <p className="mt-1 text-xs text-slate-500">Les categories les plus representees dans le perimetre analytique</p>
            </div>
            <span className="badge-blue">Top 3</span>
          </div>

          <div className="space-y-3">
            {topCategories.map((item, index) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(`/documents?category=${encodeURIComponent(item.label)}`)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/10 text-xs font-semibold text-blue-300">
                    {index + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {CATEGORY_LABELS[item.label as keyof typeof CATEGORY_LABELS] ?? item.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.value} document(s)</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
              </button>
            ))}
          </div>
        </div>
      )}

      {topStatuses.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Top statuts documentaires</h3>
              <p className="mt-1 text-xs text-slate-500">Les etats les plus frequents dans le perimetre analytique</p>
            </div>
            <span className="badge-purple">Top 3</span>
          </div>

          <div className="space-y-3">
            {topStatuses.map((item, index) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(`/documents?status=${encodeURIComponent(item.label)}`)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-xs font-semibold text-violet-300">
                    {index + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {STATUS_LABELS[item.label as keyof typeof STATUS_LABELS] ?? item.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.value} document(s)</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
              </button>
            ))}
          </div>
        </div>
      )}

      {topConfidentialities.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Top niveaux de confidentialite</h3>
              <p className="mt-1 text-xs text-slate-500">Les niveaux de sensibilite les plus presents dans le perimetre analytique</p>
            </div>
            <span className="badge-cyan">Top 3</span>
          </div>

          <div className="space-y-3">
            {topConfidentialities.map((item, index) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(`/documents?confidentiality=${encodeURIComponent(item.label)}`)}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-cyan-500/10 text-xs font-semibold text-cyan-300">
                    {index + 1}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">
                      {CONFIDENTIALITY_LABELS[item.label as keyof typeof CONFIDENTIALITY_LABELS] ?? item.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">{item.value} document(s)</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
              </button>
            ))}
          </div>
        </div>
      )}

      {recentMonthlyActivity.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Activite recente par mois</h3>
              <p className="mt-1 text-xs text-slate-500">Lecture rapide des 3 derniers mois d'activite documentaire</p>
            </div>
            <span className="badge-cyan">3 mois</span>
          </div>

          {topRecentMonth && (
            <div className="mb-4 rounded-2xl border border-white/8 bg-white/[0.03] p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Mois le plus actif</p>
              <p className="mt-2 text-lg font-semibold text-white">{topRecentMonth.label}</p>
              <p className="mt-1 text-xs text-slate-500">{topRecentMonth.value} document(s) ajoutes sur cette periode recente</p>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => navigate('/documents')}
                  className="btn-secondary h-9 px-3 text-xs"
                >
                  Voir les documents recents
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-3">
            {recentMonthlyActivity.map((item) => (
              <div
                key={item.label}
                className={cn(
                  'rounded-2xl border border-white/8 bg-white/[0.03] p-4',
                  topRecentMonth?.label === item.label && 'border-cyan-500/20 bg-cyan-500/[0.06]'
                )}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
                <p className="mt-1 text-xs text-slate-500">document(s) enregistres sur la periode</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {topUploaders.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Contributeurs documentaires</h3>
              <p className="mt-1 text-xs text-slate-500">Les utilisateurs les plus actifs en depot de documents dans le perimetre analytique</p>
            </div>
            <span className="badge-emerald">Top 5</span>
          </div>

          <div className="space-y-3">
            {topUploaders.map((item, index) => {
              const content = (
                <>
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/10 text-xs font-semibold text-emerald-300">
                      {index + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{item.label}</p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {canManageUsers ? 'Ouvrir la gestion des utilisateurs filtree' : 'Documents deposes'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums text-white">{item.value.toLocaleString('fr-FR')}</span>
                    {canManageUsers && <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />}
                  </div>
                </>
              );

              if (canManageUsers) {
                return (
                  <button
                    key={`${item.label}-${index}`}
                    type="button"
                    onClick={() => navigate(`/users?search=${encodeURIComponent(item.label)}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
                  >
                    {content}
                  </button>
                );
              }

              return (
                <div
                  key={`${item.label}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3"
                >
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {topRoles.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Profils utilisateurs dominants</h3>
              <p className="mt-1 text-xs text-slate-500">Les roles les plus representes dans le perimetre des comptes analyses</p>
            </div>
            <span className="badge-purple">Top 3</span>
          </div>

          <div className="space-y-3">
            {topRoles.map((item, index) => {
              const content = (
                <>
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-500/10 text-xs font-semibold text-violet-300">
                      {index + 1}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {ROLE_LABELS[item.label as keyof typeof ROLE_LABELS] ?? item.label}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {canManageUsers ? 'Ouvrir la gestion des utilisateurs par role' : 'Repartition des comptes'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold tabular-nums text-white">{item.value.toLocaleString('fr-FR')}</span>
                    {canManageUsers && <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />}
                  </div>
                </>
              );

              if (canManageUsers) {
                return (
                  <button
                    key={`${item.label}-${index}`}
                    type="button"
                    onClick={() => navigate(`/users?role=${encodeURIComponent(item.label)}`)}
                    className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
                  >
                    {content}
                  </button>
                );
              }

              return (
                <div
                  key={`${item.label}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3"
                >
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {topUserStatuses.length > 0 && (
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-white">Etat des comptes utilisateurs</h3>
              <p className="mt-1 text-xs text-slate-500">Lecture rapide des comptes actifs, suspendus, inactifs ou en attente</p>
            </div>
            <span className="badge-amber">Comptes</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {topUserStatuses.map((item) => {
              const tone =
                item.label === 'ACTIVE'
                  ? 'border-emerald-500/20 bg-emerald-500/[0.06]'
                  : item.label === 'SUSPENDED'
                    ? 'border-rose-500/20 bg-rose-500/[0.06]'
                    : item.label === 'PENDING'
                      ? 'border-amber-500/20 bg-amber-500/[0.06]'
                      : 'border-white/8 bg-white/[0.03]';

              const label =
                item.label === 'ACTIVE'
                  ? 'Actifs'
                  : item.label === 'SUSPENDED'
                    ? 'Suspendus'
                    : item.label === 'PENDING'
                      ? 'En attente'
                      : item.label === 'INACTIVE'
                        ? 'Inactifs'
                        : item.label;

              const content = (
                <>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
                    <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {canManageUsers ? 'Ouvrir les comptes concernes' : 'Volume du statut dans le perimetre'}
                    </p>
                  </div>
                  {canManageUsers && <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />}
                </>
              );

              if (canManageUsers) {
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate(`/users?status=${encodeURIComponent(item.label)}`)}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-2xl border px-4 py-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20',
                      tone
                    )}
                  >
                    {content}
                  </button>
                );
              }

              return (
                <div key={item.label} className={cn('rounded-2xl border px-4 py-4', tone)}>
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="card p-5">
          <h3 className="mb-4 text-sm font-bold text-white">Repartition par categorie</h3>
          <PieChart data={stats.byCategory} />
        </div>

        <div className="card p-5">
          <h3 className="mb-4 text-sm font-bold text-white">Repartition par statut</h3>
          <BarChart data={stats.byStatus} />
        </div>

        <div className="card p-5">
          <h3 className="mb-4 text-sm font-bold text-white">Repartition par confidentialite</h3>
          <PieChart data={stats.byConfidentiality} />
        </div>
      </div>
    </div>
  );
}
