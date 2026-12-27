import { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  TrendingUp,
  Clock,
  Users,
  ArrowRight,
  ArrowUpRight,
  Upload,
  Sparkles,
  ShieldCheck,
  FolderKanban,
  CalendarDays,
  Bell,
  Activity,
  BarChart3,
  GitBranch,
  Search,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import { Spinner } from '@/components/common/Spinner';
import { PieChart } from '@/components/reports/PieChart';
import { BarChart } from '@/components/reports/BarChart';
import { useAuth } from '@/hooks/useAuth';
import { usePermissions } from '@/hooks/usePermissions';
import { reportService, type DashboardStats } from '@/services/reportService';
import { documentService } from '@/services/documentService';
import { notificationService } from '@/services/notificationService';
import { auditService } from '@/services/auditService';
import type { Document } from '@/types/document.types';
import type { NotificationItem } from '@/types/notification.types';
import type { AuditLog, AuditSummary } from '@/types/audit.types';
import type { User } from '@/types/user.types';
import { cn } from '@/utils/helpers';
import { formatDateTime, formatRelative } from '@/utils/formatters';
import { CATEGORY_LABELS, CONFIDENTIALITY_COLORS, CONFIDENTIALITY_LABELS, ROLE_LABELS, STATUS_COLORS, STATUS_LABELS } from '@/utils/constants';
import { formatAIAuditTitle, isAIAuditLog, summarizeAIAuditDetails } from '@/utils/auditAI';

type StatCard = {
  label: string;
  value: number;
  icon: React.ElementType;
  iconBg: string;
  helper: string;
  trend?: string;
  to: string;
};

type QuickAction = {
  label: string;
  description: string;
  icon: React.ElementType;
  to: string;
  tone: 'blue' | 'cyan' | 'amber' | 'violet';
};

type PriorityItem = {
  label: string;
  description: string;
  to: string;
  tone: 'blue' | 'cyan' | 'amber';
};

function CardShell({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-bold text-white">{title}</h2>
        {badge}
      </div>
      {children}
    </section>
  );
}

function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex h-[260px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
        <FolderKanban className="h-5 w-5 text-slate-500" />
      </div>
      <p className="text-sm font-medium text-slate-300">{label}</p>
      <p className="mt-1 max-w-xs text-xs text-slate-500">
        Les visualisations seront disponibles des que les donnees metier seront alimentees.
      </p>
    </div>
  );
}

export function DashboardPage() {
  const { user } = useAuth();
  const { canUpload, canApproveWorkflow, canViewAudit, canViewReports, canUseAITools, canManageUsers } = usePermissions();
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentDocs, setRecentDocs] = useState<Document[]>([]);
  const [sharedDocsPreview, setSharedDocsPreview] = useState<Document[]>([]);
  const [trashDocsPreview, setTrashDocsPreview] = useState<Document[]>([]);
  const [pendingWorkflowDocs, setPendingWorkflowDocs] = useState<Document[]>([]);
  const [recentUsers, setRecentUsers] = useState<User[]>([]);
  const [recentUnreadNotifications, setRecentUnreadNotifications] = useState<NotificationItem[]>([]);
  const [recentAuditLogs, setRecentAuditLogs] = useState<AuditLog[]>([]);
  const [auditSummary, setAuditSummary] = useState<AuditSummary[]>([]);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [quickSearch, setQuickSearch] = useState('');
  const [isMarkingNotificationsRead, setIsMarkingNotificationsRead] = useState(false);
  const [markingNotificationId, setMarkingNotificationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isAlive = true;

    Promise.all([
      reportService.getDashboardStats(),
      documentService.list({ page: 1, limit: 5 }).then((response) => response.data),
      documentService.listSharedWithMe().then((documents) => documents.slice(0, 4)),
      documentService.list({ page: 1, limit: 4, deletedOnly: true }).then((response) => response.data),
      canApproveWorkflow
        ? documentService.list({ page: 1, limit: 5, status: 'EN_ATTENTE' }).then((response) => response.data)
        : Promise.resolve([]),
      canManageUsers ? reportService.getUsers({ page: 1, limit: 5 }).then((response) => response.data) : Promise.resolve([]),
      notificationService.list({ page: 1, limit: 3, unread: true }),
      notificationService.getUnreadCount(),
      canViewAudit ? auditService.list({ page: 1, limit: 10 }).then((response) => response.data) : Promise.resolve([]),
      canViewAudit
        ? (() => {
            const to = new Date();
            const from = new Date();
            from.setDate(from.getDate() - 7);
            return auditService.getSummary(from.toISOString(), to.toISOString());
          })()
        : Promise.resolve([]),
    ])
      .then(([dashboardStats, documents, sharedDocs, trashDocs, pendingDocs, users, unreadNotifications, unreadCount, auditLogs, summary]) => {
        if (!isAlive) return;
        setStats(dashboardStats);
        setRecentDocs(documents);
        setSharedDocsPreview(sharedDocs);
        setTrashDocsPreview(trashDocs);
        setPendingWorkflowDocs(pendingDocs);
        setRecentUsers(users);
        setRecentUnreadNotifications(unreadNotifications.data);
        setUnreadNotificationsCount(unreadCount);
        setRecentAuditLogs(auditLogs);
        setAuditSummary(summary.slice(0, 5));
      })
      .finally(() => {
        if (isAlive) {
          setIsLoading(false);
        }
      });

    return () => {
      isAlive = false;
    };
  }, [canApproveWorkflow, canManageUsers, canViewAudit]);

  const cards: StatCard[] = useMemo(
    () => [
      {
        label: 'Documents enregistres',
        value: stats?.totalDocuments ?? 0,
        icon: FileText,
        iconBg: 'rgba(37,99,235,0.18)',
        helper: 'Volume documentaire global',
        to: '/documents',
      },
      {
        label: 'Documents du mois',
        value: stats?.documentsThisMonth ?? 0,
        icon: TrendingUp,
        iconBg: 'rgba(16,185,129,0.18)',
        helper: 'Production documentaire recente',
        to: '/documents',
      },
      {
        label: 'Workflows en attente',
        value: stats?.pendingWorkflows ?? 0,
        icon: Clock,
        iconBg: 'rgba(245,158,11,0.18)',
        helper: 'Elements necessitant validation',
        to: '/workflow',
      },
      {
        label: 'Utilisateurs actifs',
        value: stats?.totalUsers ?? 0,
        icon: Users,
        iconBg: 'rgba(139,92,246,0.18)',
        helper: 'Acces a la plateforme',
        to: '/users',
      },
    ],
    [stats]
  );

  const firstName = user?.firstName ?? 'Utilisateur';
  const lastName = user?.lastName ?? '';
  const handleQuickSearch = () => {
    const normalized = quickSearch.trim();
    if (!normalized) {
      navigate('/documents');
      return;
    }

    const params = new URLSearchParams();
    params.set('search', normalized);
    navigate(`/documents?${params.toString()}`);
  };
  const handleMarkAllNotificationsAsRead = async () => {
    if (unreadNotificationsCount === 0) return;

    try {
      setIsMarkingNotificationsRead(true);
      await notificationService.markAllAsRead();
      setRecentUnreadNotifications([]);
      setUnreadNotificationsCount(0);
      toast.success('Toutes les notifications ont ete marquees comme lues');
    } catch {
      toast.error('Impossible de marquer les notifications comme lues');
    } finally {
      setIsMarkingNotificationsRead(false);
    }
  };
  const handleMarkNotificationAsRead = async (notificationId: string) => {
    try {
      setMarkingNotificationId(notificationId);
      await notificationService.markAsRead(notificationId);
      setRecentUnreadNotifications((prev) => prev.filter((item) => item.id !== notificationId));
      setUnreadNotificationsCount((prev) => Math.max(0, prev - 1));
      toast.success('Notification marquee comme lue');
    } catch {
      toast.error('Impossible de marquer cette notification comme lue');
    } finally {
      setMarkingNotificationId(null);
    }
  };
  const quickActions = useMemo<QuickAction[]>(
    () =>
      [
        {
          label: 'Documents',
          description: 'Consulter, rechercher et ouvrir les dossiers documentaires.',
          icon: FileText,
          to: '/documents',
          tone: 'blue',
        },
        {
          label: 'Partages recus',
          description: 'Acceder directement aux documents partages avec vous.',
          icon: Users,
          to: '/documents?mode=shared',
          tone: 'cyan',
        },
        {
          label: 'Corbeille',
          description: 'Restaurer ou supprimer definitivement les documents retires.',
          icon: FolderKanban,
          to: '/documents?mode=trash',
          tone: 'amber',
        },
        canApproveWorkflow
          ? {
              label: 'Validations',
              description: 'Traiter les workflows en attente et suivre les etapes.',
              icon: GitBranch,
              to: '/workflow?filter=all',
              tone: 'amber',
            }
          : null,
        {
          label: 'Notifications',
          description: 'Consulter les alertes recentes et les actions a relire.',
          icon: Bell,
          to: '/notifications?filter=unread',
          tone: 'cyan',
        },
        {
          label: 'Activite',
          description: 'Ouvrir le fil chronologique des traces et evenements.',
          icon: Activity,
          to: '/activity',
          tone: 'violet',
        },
        canViewReports
          ? {
              label: 'Rapports',
              description: 'Afficher les indicateurs agreges et les tendances.',
              icon: BarChart3,
              to: '/reports',
              tone: 'blue',
            }
          : null,
        canViewAudit
          ? {
              label: 'Audit',
              description: "Acceder au journal d'audit et a la tracabilite.",
              icon: ShieldCheck,
              to: '/audit?success=false',
              tone: 'cyan',
            }
          : null,
        canUseAITools
          ? {
              label: 'Outils IA',
              description: "Lancer l'analyse intelligente et la recherche avancee.",
              icon: Sparkles,
              to: '/ai',
              tone: 'violet',
            }
          : null,
      ].filter(Boolean) as QuickAction[],
    [canApproveWorkflow, canUseAITools, canViewAudit, canViewReports]
  );
  const priorities = useMemo<PriorityItem[]>(
    () =>
      [
        stats && stats.pendingWorkflows > 0
          ? {
              label: `${stats.pendingWorkflows} workflow(s) en attente`,
              description: 'Des validations sont en attente de traitement.',
              to: '/workflow?filter=all',
              tone: 'amber',
            }
          : null,
        unreadNotificationsCount > 0
          ? {
              label: `${unreadNotificationsCount} notification(s) non lue(s)`,
              description: 'Des alertes recentes meritent votre attention.',
              to: '/notifications?filter=unread',
              tone: 'cyan',
            }
          : null,
        stats && stats.documentsThisMonth > 0
          ? {
              label: `${stats.documentsThisMonth} document(s) ce mois-ci`,
              description: 'Consultez les derniers ajouts de la plateforme.',
              to: '/documents',
              tone: 'blue',
            }
          : null,
      ].filter(Boolean) as PriorityItem[],
    [stats, unreadNotificationsCount]
  );
  const topCategory = stats?.byCategory?.[0] ?? null;
  const topStatus = stats?.byStatus?.[0] ?? null;
  const topConfidentiality = stats?.byConfidentiality?.[0] ?? null;
  const qualityOverview = stats
    ? [
        {
          key: 'indexed',
          label: 'Bien indexes',
          value: stats.indexedDocuments,
          helper: 'Description + tags deja renseignes',
          to: '/documents?quality=indexed',
          tone: 'blue' as const,
        },
        {
          key: 'to-enrich',
          label: 'A enrichir',
          value: stats.documentsToEnrich,
          helper: 'Metadonnees encore a completer',
          to: '/documents?quality=to-enrich',
          tone: 'amber' as const,
        },
        {
          key: 'versioned',
          label: 'Multiversions',
          value: stats.versionedDocuments,
          helper: 'Documents deja passes par plusieurs versions',
          to: '/documents?quality=versioned',
          tone: 'violet' as const,
        },
      ]
    : [];
  const qualityPriority = stats
    ? [
        {
          key: 'described',
          label: 'Descriptions',
          value: stats.describedDocuments,
          to: '/documents?quality=described',
        },
        {
          key: 'tagged',
          label: 'Tags',
          value: stats.taggedDocuments,
          to: '/documents?quality=tagged',
        },
        {
          key: 'versioned',
          label: 'Versions',
          value: stats.versionedDocuments,
          to: '/documents?quality=versioned',
        },
        {
          key: 'indexed',
          label: 'Indexation complete',
          value: stats.indexedDocuments,
          to: '/documents?quality=indexed',
        },
      ].sort((a, b) => a.value - b.value)[0]
    : null;
  const qualityStrength = stats
    ? [
        {
          key: 'described',
          label: 'Descriptions',
          value: stats.describedDocuments,
          to: '/documents?quality=described',
        },
        {
          key: 'tagged',
          label: 'Tags',
          value: stats.taggedDocuments,
          to: '/documents?quality=tagged',
        },
        {
          key: 'versioned',
          label: 'Versions',
          value: stats.versionedDocuments,
          to: '/documents?quality=versioned',
        },
        {
          key: 'indexed',
          label: 'Indexation complete',
          value: stats.indexedDocuments,
          to: '/documents?quality=indexed',
        },
      ].sort((a, b) => b.value - a.value)[0]
    : null;
  const qualityCoverage = stats
    ? {
        indexedRate: Math.round((stats.indexedDocuments / Math.max(stats.totalDocuments, 1)) * 100),
        toEnrichRate: Math.round((stats.documentsToEnrich / Math.max(stats.totalDocuments, 1)) * 100),
      }
    : null;
  const qualityGap =
    qualityPriority && qualityStrength ? Math.max(qualityStrength.value - qualityPriority.value, 0) : 0;
  const qualityGapRate =
    stats && qualityPriority && qualityStrength
      ? Math.round((qualityGap / Math.max(stats.totalDocuments, 1)) * 100)
      : 0;
  const qualityInstantReading = useMemo(() => {
    if (!stats || !qualityPriority || !qualityStrength || !qualityCoverage) {
      return [];
    }

    return [
      {
        key: 'priority',
        label: 'Priorite faible',
        value: qualityPriority.label,
        helper: `${qualityPriority.value.toLocaleString('fr-FR')} document(s)`,
        to: qualityPriority.to,
        tone: 'amber' as const,
      },
      {
        key: 'strength',
        label: 'Point fort',
        value: qualityStrength.label,
        helper: `${qualityStrength.value.toLocaleString('fr-FR')} document(s)`,
        to: qualityStrength.to,
        tone: 'emerald' as const,
      },
      {
        key: 'indexed',
        label: 'Couverture indexee',
        value: `${qualityCoverage.indexedRate}%`,
        helper: 'Description + tags',
        to: '/documents?quality=indexed',
        tone: 'blue' as const,
      },
      {
        key: 'to-enrich',
        label: 'A enrichir',
        value: `${qualityCoverage.toEnrichRate}%`,
        helper: 'Metadonnees a completer',
        to: '/documents?quality=to-enrich',
        tone: 'violet' as const,
      },
    ];
  }, [qualityCoverage, qualityPriority, qualityStrength, stats]);
  const aiOverview = stats
    ? [
        {
          key: 'ai-enriched',
          label: 'Documents enrichis',
          value: stats.aiEnrichedDocuments,
          helper: 'Resume IA ou categorie IA disponible',
          to: '/documents?ai=enriched',
          tone: 'violet' as const,
        },
        {
          key: 'ai-applied',
          label: 'IA reinjectee',
          value: stats.aiAppliedDocuments,
          helper: 'Suggestions IA deja reprises dans la fiche',
          to: '/documents?ai=applied',
          tone: 'emerald' as const,
        },
        {
          key: 'ai-review',
          label: 'IA a revoir',
          value: stats.aiReviewDocuments,
          helper: 'Suggestions encore a verifier ou appliquer',
          to: '/documents?ai=to-review',
          tone: 'rose' as const,
        },
        {
          key: 'ai-summary',
          label: 'Resumes IA',
          value: stats.aiSummarizedDocuments,
          helper: 'Documents avec resume persiste',
          to: '/documents?ai=enriched&aiDetail=summary',
          tone: 'cyan' as const,
        },
        {
          key: 'ai-category',
          label: 'Categories IA',
          value: stats.aiCategorizedDocuments,
          helper: 'Documents avec categorie IA persistee',
          to: '/documents?ai=enriched&aiDetail=category',
          tone: 'amber' as const,
        },
      ]
    : [];
  const aiCoverage = stats
    ? {
        enrichedRate: Math.round((stats.aiEnrichedDocuments / Math.max(stats.totalDocuments, 1)) * 100),
        appliedRate: Math.round((stats.aiAppliedDocuments / Math.max(stats.totalDocuments, 1)) * 100),
        reviewRate: Math.round((stats.aiReviewDocuments / Math.max(stats.totalDocuments, 1)) * 100),
      }
    : null;
  const recentAIAuditLogs = useMemo(() => recentAuditLogs.filter(isAIAuditLog).slice(0, 4), [recentAuditLogs]);
  const aiAuditHighlights = useMemo(() => {
    const saved = recentAIAuditLogs.filter((log) => log.details?.action === 'save_ai_insights').length;
    const removed = recentAIAuditLogs.filter((log) => log.details?.action === 'remove_ai_report').length;
    const reset = recentAIAuditLogs.filter((log) => log.details?.action === 'reset_ai_insights').length;

    return { saved, removed, reset };
  }, [recentAIAuditLogs]);
  const aiQualityBridge = stats
    ? [
        {
          key: 'ai-review-to-enrich',
          label: 'IA a revoir et a enrichir',
          value: stats.aiReviewToEnrichDocuments,
          helper: 'Suggestions IA presentes, mais metadonnees encore incompletes',
          to: '/documents?ai=to-review&quality=to-enrich',
          tone: 'amber' as const,
        },
        {
          key: 'ai-applied-indexed',
          label: 'IA exploitee et bien indexee',
          value: stats.aiAppliedIndexedDocuments,
          helper: 'Suggestions reprises avec description et tags deja en place',
          to: '/documents?ai=applied&quality=indexed',
          tone: 'emerald' as const,
        },
      ]
    : [];
  const dashboardUploadHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set('returnTo', '/dashboard');

    if (topCategory?.label && topCategory.label in CATEGORY_LABELS) {
      params.set('category', topCategory.label);
    }

    if (topConfidentiality?.label && topConfidentiality.label in CONFIDENTIALITY_LABELS) {
      params.set('confidentiality', topConfidentiality.label);
    }

    params.set('description', "Import prepare depuis le tableau de bord avec le contexte documentaire dominant.");
    return `/upload?${params.toString()}`;
  }, [topCategory, topConfidentiality]);
  const workflowAIBridge = stats
    ? [
        {
          key: 'workflow-ai-review',
          label: 'En attente avec IA a revoir',
          value: stats.pendingWorkflowAIReviewDocuments,
          helper: 'Documents en validation avec suggestions IA encore non exploitees',
          to: '/documents?status=EN_ATTENTE&ai=to-review',
          tone: 'amber' as const,
        },
        {
          key: 'workflow-ai-applied',
          label: 'En attente avec IA exploitee',
          value: stats.pendingWorkflowAIAppliedDocuments,
          helper: 'Documents en validation avec suggestions IA deja reinjectees',
          to: '/documents?status=EN_ATTENTE&ai=applied',
          tone: 'emerald' as const,
        },
      ]
    : [];
  const qualityRanking = stats
    ? [
        {
          key: 'described',
          label: 'Descriptions',
          value: stats.describedDocuments,
          percent: Math.round((stats.describedDocuments / Math.max(stats.totalDocuments, 1)) * 100),
          to: '/documents?quality=described',
        },
        {
          key: 'tagged',
          label: 'Tags',
          value: stats.taggedDocuments,
          percent: Math.round((stats.taggedDocuments / Math.max(stats.totalDocuments, 1)) * 100),
          to: '/documents?quality=tagged',
        },
        {
          key: 'versioned',
          label: 'Versions',
          value: stats.versionedDocuments,
          percent: Math.round((stats.versionedDocuments / Math.max(stats.totalDocuments, 1)) * 100),
          to: '/documents?quality=versioned',
        },
        {
          key: 'indexed',
          label: 'Indexation complete',
          value: stats.indexedDocuments,
          percent: Math.round((stats.indexedDocuments / Math.max(stats.totalDocuments, 1)) * 100),
          to: '/documents?quality=indexed',
        },
      ].sort((a, b) => b.value - a.value)
    : [];
  const accountQuickOverview = stats
    ? [
        {
          key: 'mfa-enabled',
          label: 'MFA active',
          value: stats.byMfaStatus.find((item) => item.label === 'ENABLED')?.value ?? 0,
          helper: 'Comptes deja proteges',
          to: canManageUsers ? '/users' : '/settings',
          tone: 'emerald' as const,
        },
        {
          key: 'mfa-disabled',
          label: 'A renforcer',
          value: stats.byMfaStatus.find((item) => item.label === 'DISABLED')?.value ?? 0,
          helper: 'Comptes sans MFA actif',
          to: canManageUsers ? '/users' : '/settings',
          tone: 'amber' as const,
        },
        {
          key: 'suspended-users',
          label: 'Suspendus',
          value: stats.byUserStatus.find((item) => item.label === 'SUSPENDED')?.value ?? 0,
          helper: 'Comptes bloques ou limites',
          to: canManageUsers ? '/users?status=SUSPENDED' : '/reports',
          tone: 'slate' as const,
        },
        {
          key: 'pending-users',
          label: 'En attente',
          value: stats.byUserStatus.find((item) => item.label === 'PENDING')?.value ?? 0,
          helper: 'Comptes a finaliser',
          to: canManageUsers ? '/users?status=PENDING' : '/reports',
          tone: 'blue' as const,
        },
      ]
    : [];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Spinner size="lg" className="text-blue-400" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in space-y-6">
      <section className="card relative overflow-hidden p-6">
        <div className="pointer-events-none absolute inset-0 opacity-60">
          <div className="absolute -top-20 right-0 h-52 w-52 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="absolute bottom-0 left-0 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />
        </div>

        <div className="relative flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="badge-blue">
                <Sparkles className="h-3.5 w-3.5" />
                Vue d'ensemble
              </span>
              <span className="badge-cyan">
                <ShieldCheck className="h-3.5 w-3.5" />
                GED securisee
              </span>
            </div>

            <h1 className="page-title">Tableau de bord de la plateforme documentaire</h1>

            <p className="page-sub mt-2 max-w-3xl">
              Bienvenue,&nbsp;
              <span className="font-semibold text-blue-300">
                {firstName} {lastName}
              </span>
              . Vous accedez a une vue synthetique de l'activite documentaire, des workflows et des usages de la plateforme.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                Suivi operationnel
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                Environnement institutionnel
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => navigate('/documents')} className="btn-secondary h-10 px-4 text-sm">
              <FileText className="h-4 w-4" />
              Acceder aux documents
            </button>

            {canUpload && (
              <button onClick={() => navigate(dashboardUploadHref)} className="btn-primary h-10 px-4 text-sm">
                <Upload className="h-4 w-4" />
                Deposer un document
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, iconBg, helper, trend, to }, index) => (
          <button
            key={label}
            onClick={() => navigate(to)}
            className={cn(
              'stat-card group animate-fade-in text-left transition-all duration-200',
              'hover:-translate-y-0.5 hover:border-blue-500/20 hover:shadow-card'
            )}
            style={{ animationDelay: `${index * 0.05}s` }}
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl" style={{ background: iconBg }}>
              <Icon className="h-5 w-5 text-white" />
            </div>

            <div className="min-w-0 flex-1">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>

              <div className="flex items-end gap-2">
                <span className="text-2xl font-extrabold tabular-nums text-white">{value.toLocaleString()}</span>
                {trend ? (
                  <span className="mb-0.5 flex items-center gap-0.5 text-xs font-semibold text-emerald-400">
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    {trend}
                  </span>
                ) : null}
              </div>

              <p className="mt-1 text-xs text-slate-500">{helper}</p>
            </div>

            <ArrowRight className="h-4 w-4 shrink-0 self-center text-slate-600 transition-all group-hover:translate-x-0.5 group-hover:text-blue-400" />
          </button>
        ))}
      </section>

      {accountQuickOverview.length > 0 && (
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Lecture rapide des comptes</h2>
              <p className="mt-1 text-xs text-slate-500">Vue immediate sur la securite et l etat des comptes de la plateforme</p>
            </div>
            <span className="badge-emerald">Comptes</span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {accountQuickOverview.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.to)}
                className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                    <p className="mt-2 text-lg font-bold text-white">{item.value.toLocaleString('fr-FR')}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px]',
                      item.tone === 'emerald' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
                      item.tone === 'amber' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                      item.tone === 'slate' && 'bg-slate-500/15 text-slate-300 ring-1 ring-slate-500/25',
                      item.tone === 'blue' && 'bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/25'
                    )}
                  >
                    Ouvrir
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Recherche rapide documentaire</h2>
            <p className="mt-1 text-xs text-slate-500">Lancer directement une recherche dans les documents accessibles.</p>
          </div>
          <span className="badge-blue">Recherche</span>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              className="input h-11 pl-10"
              value={quickSearch}
              onChange={(event) => setQuickSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  handleQuickSearch();
                }
              }}
              placeholder="Titre, mot-cle, categorie ou terme metier"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleQuickSearch} className="btn-primary h-11 px-4 text-sm">
              <Search className="h-4 w-4" />
              Rechercher
            </button>
            <button type="button" onClick={() => navigate('/documents')} className="btn-secondary h-11 px-4 text-sm">
              <FileText className="h-4 w-4" />
              Ouvrir les documents
            </button>
          </div>
        </div>
      </section>

      {qualityOverview.length > 0 && (
        <section id="quality-overview" className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Qualite documentaire</h2>
              <p className="mt-1 text-xs text-slate-500">Acces direct aux vues qualite et aux dossiers a enrichir</p>
            </div>
            <div className="flex items-center gap-2">
              {canViewReports && (
                <button
                  type="button"
                  onClick={() => navigate('/reports#reports-quality')}
                  className="btn-ghost h-8 px-3 text-xs"
                >
                  Ouvrir les rapports qualite
                </button>
              )}
              <span className="badge-blue">Qualite</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {qualityOverview.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => navigate(item.to)}
                className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                    <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px]',
                      item.tone === 'blue' && 'bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/25',
                      item.tone === 'amber' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                      item.tone === 'violet' && 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/25'
                    )}
                  >
                    Ouvrir
                  </span>
                </div>
              </button>
            ))}
          </div>

          {qualityInstantReading.length > 0 && (
            <div className="mt-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture instantanee qualite</p>
                  <p className="mt-1 text-xs text-slate-500">Vue immediate des points forts, des priorites et de la maturite du perimetre documentaire.</p>
                </div>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[11px] text-slate-300">
                  Synthese rapide
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
                {qualityInstantReading.map((item) => (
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
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[11px]',
                          item.tone === 'amber' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                          item.tone === 'emerald' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
                          item.tone === 'blue' && 'bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/25',
                          item.tone === 'violet' && 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/25'
                        )}
                      >
                        Ouvrir
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {aiQualityBridge.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {aiQualityBridge.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                      <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
                      <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                    </div>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px]',
                        item.tone === 'amber' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                        item.tone === 'emerald' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                      )}
                    >
                      Ouvrir
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {qualityCoverage && (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Couverture indexee</p>
                <p className="mt-2 text-3xl font-extrabold text-white">{qualityCoverage.indexedRate}%</p>
                <p className="mt-1 text-xs text-slate-500">
                  Documents avec description et tags sur l'ensemble du perimetre courant.
                </p>
              </div>

              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Dossiers a enrichir</p>
                    <p className="mt-2 text-3xl font-extrabold text-white">{qualityCoverage.toEnrichRate}%</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Part des documents encore incomplets sur la qualite des metadonnees.
                    </p>
                  </div>
                  {canViewReports && (
                    <button
                      type="button"
                      onClick={() => navigate('/reports')}
                      className="btn-ghost h-8 px-3 text-xs"
                    >
                      Voir les rapports
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {qualityPriority && (
            <div className="mt-4 rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Priorite qualite</p>
                  <p className="mt-1 text-sm font-semibold text-white">{qualityPriority.label} est actuellement l'axe le moins couvert.</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {qualityPriority.value.toLocaleString('fr-FR')} document(s) concernes dans le perimetre courant.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(qualityPriority.to)}
                  className="btn-secondary h-9 px-3 text-xs"
                >
                  Ouvrir cette vue
                </button>
              </div>
            </div>
          )}

          {qualityPriority && qualityStrength && qualityPriority.key !== qualityStrength.key && (
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.06] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Couverture la plus faible</p>
                <p className="mt-2 text-sm font-semibold text-white">{qualityPriority.label}</p>
                <p className="mt-1 text-xs text-slate-500">{qualityPriority.value.toLocaleString('fr-FR')} document(s)</p>
                <button type="button" onClick={() => navigate(qualityPriority.to)} className="btn-ghost mt-3 h-8 px-3 text-xs">
                  Ouvrir
                </button>
              </div>

              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Meilleure couverture</p>
                <p className="mt-2 text-sm font-semibold text-white">{qualityStrength.label}</p>
                <p className="mt-1 text-xs text-slate-500">{qualityStrength.value.toLocaleString('fr-FR')} document(s)</p>
                <button type="button" onClick={() => navigate(qualityStrength.to)} className="btn-ghost mt-3 h-8 px-3 text-xs">
                  Ouvrir
                </button>
              </div>
            </div>
          )}

          {qualityPriority && qualityStrength && qualityPriority.key !== qualityStrength.key && (
            <div className="mt-4 rounded-2xl border border-white/8 bg-white/[0.03] p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Ecart de couverture</p>
                  <p className="mt-2 text-2xl font-extrabold text-white">{qualityGap.toLocaleString('fr-FR')} document(s)</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Difference entre l'axe le mieux couvert ({qualityStrength.label}) et le moins couvert ({qualityPriority.label}).
                  </p>
                </div>
                <div className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-slate-300">
                  {qualityGapRate}% du parc documentaire
                </div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
                <div className="h-full rounded-full bg-blue-500/70" style={{ width: `${Math.min(qualityGapRate, 100)}%` }} />
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Difference entre l'axe le mieux couvert ({qualityStrength.label}) et le moins couvert ({qualityPriority.label}).
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => navigate(qualityPriority.to)}
                  className="btn-secondary h-8 px-3 text-xs"
                >
                  Traiter la priorite faible
                </button>
                {canViewReports && (
                  <button
                    type="button"
                    onClick={() => navigate('/reports')}
                    className="btn-ghost h-8 px-3 text-xs"
                  >
                    Comparer dans les rapports
                  </button>
                )}
              </div>
            </div>
          )}

          {qualityRanking.length > 0 && (
            <div className="mt-4 rounded-2xl border border-white/8 bg-white/[0.03] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Classement qualite</p>
                  <p className="mt-1 text-xs text-slate-500">Du plus couvert au moins couvert sur le perimetre courant</p>
                </div>
                <span className="badge-blue">Top 4</span>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {qualityRanking.map((item, index) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/8 text-xs font-semibold text-slate-300">
                        {index + 1}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{item.label}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.value.toLocaleString('fr-FR')} document(s) • {item.percent}%
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {index === 0 && (
                            <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold text-emerald-300 ring-1 ring-emerald-500/25">
                              Meilleure couverture
                            </span>
                          )}
                          {index === qualityRanking.length - 1 && (
                            <span className="rounded-full bg-amber-500/15 px-2 py-1 text-[10px] font-semibold text-amber-300 ring-1 ring-amber-500/25">
                              Priorite faible
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Acces rapides</h2>
            <p className="mt-1 text-xs text-slate-500">Raccourcis vers les parcours les plus utiles de votre profil.</p>
          </div>
          <span className="badge-cyan">Navigation</span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {quickActions.map(({ label, description, icon: Icon, to, tone }) => (
            <button
              key={label}
              type="button"
              onClick={() => navigate(to)}
              className="group rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex items-start justify-between gap-3">
                <div
                  className={cn(
                    'flex h-11 w-11 items-center justify-center rounded-2xl border',
                    tone === 'blue' && 'border-blue-500/20 bg-blue-500/10 text-blue-300',
                    tone === 'cyan' && 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300',
                    tone === 'amber' && 'border-amber-500/20 bg-amber-500/10 text-amber-300',
                    tone === 'violet' && 'border-violet-500/20 bg-violet-500/10 text-violet-300'
                  )}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <ArrowRight className="h-4 w-4 text-slate-600 transition-all group-hover:translate-x-0.5 group-hover:text-blue-400" />
              </div>

              <p className="mt-4 text-sm font-semibold text-white">{label}</p>
              <p className="mt-1 text-xs text-slate-500">{description}</p>
            </button>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Compte et securite</h2>
            <p className="mt-1 text-xs text-slate-500">Acces direct aux parametres personnels et aux preferences de securite</p>
          </div>
          <span className="badge-cyan">Compte</span>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Compte</p>
            <p className="mt-2 truncate text-sm font-semibold text-white">{user?.email ?? 'Utilisateur'}</p>
            <p className="mt-1 text-xs text-slate-500">{user?.role ? ROLE_LABELS[user.role] : 'Role non renseigne'}</p>
          </div>

          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">MFA</p>
            <p className="mt-2 text-sm font-semibold text-white">
              {user?.mfaEnabled ? 'Authentification multifacteur activee' : 'Authentification multifacteur desactivee'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {user?.mfaEnabled ? 'Votre compte beneficie deja d’une couche de securite supplementaire.' : 'Activez-la depuis les parametres de votre compte.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('/settings')}
            className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-blue-500/20 bg-blue-500/10 text-blue-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <p className="mt-4 text-sm font-semibold text-white">Ouvrir les parametres</p>
            <p className="mt-1 text-xs text-slate-500">Mot de passe, preferences de notification et securite du compte.</p>
          </button>
        </div>
      </section>

      {canUseAITools && (
        <section id="ai-overview" className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">IA documentaire</h2>
              <p className="mt-1 text-xs text-slate-500">Acces direct aux fonctions d'analyse, OCR et recherche semantique</p>
            </div>
            <span className="badge-purple">IA</span>
          </div>

          {aiOverview.length > 0 && (
            <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-3">
              {aiOverview.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => navigate(item.to)}
                  className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                      <p className="mt-2 text-lg font-bold text-white">{item.value.toLocaleString('fr-FR')}</p>
                      <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                    </div>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px]',
                        item.tone === 'violet' && 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/25',
                        item.tone === 'cyan' && 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/25',
                        item.tone === 'amber' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                        item.tone === 'emerald' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
                        item.tone === 'rose' && 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25'
                      )}
                    >
                      Ouvrir
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {aiCoverage && (
            <div className="mb-4 grid gap-3 md:grid-cols-3">
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Couverture IA</p>
                <p className="mt-2 text-2xl font-extrabold text-white">{aiCoverage.enrichedRate}%</p>
                <p className="mt-1 text-xs text-slate-500">Documents deja enrichis par l IA</p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">IA exploitee</p>
                <p className="mt-2 text-2xl font-extrabold text-white">{aiCoverage.appliedRate}%</p>
                <p className="mt-1 text-xs text-slate-500">Suggestions deja reinjectees dans les fiches</p>
              </div>
              <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">IA a revoir</p>
                <p className="mt-2 text-2xl font-extrabold text-white">{aiCoverage.reviewRate}%</p>
                <p className="mt-1 text-xs text-slate-500">Suggestions encore en attente d exploitation</p>
              </div>
            </div>
          )}

          {canViewAudit && recentAIAuditLogs.length > 0 && (
            <div className="mb-4 rounded-2xl border border-cyan-500/20 bg-cyan-500/10 p-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-cyan-200">Activite IA recente</p>
                  <p className="mt-1 text-xs text-cyan-100/80">
                    Dernieres operations IA tracees sur la plateforme.
                  </p>
                </div>
                <button type="button" onClick={() => navigate('/audit?action=save_ai_insights')} className="btn-secondary h-9 px-3 text-xs">
                  <ShieldCheck className="h-4 w-4" />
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
                          {log.userName || log.userId || 'Systeme'} · {formatDateTime(log.createdAt)}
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

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <button
              type="button"
              onClick={() => navigate('/ai?tab=search')}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-300">
                <Search className="h-5 w-5" />
              </div>
              <p className="mt-4 text-sm font-semibold text-white">Recherche semantique</p>
              <p className="mt-1 text-xs text-slate-500">Retrouver un document a partir du sens et non seulement des mots exacts.</p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/ai?tab=analyze')}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-violet-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-500/20 bg-violet-500/10 text-violet-300">
                <Sparkles className="h-5 w-5" />
              </div>
              <p className="mt-4 text-sm font-semibold text-white">Analyse IA</p>
              <p className="mt-1 text-xs text-slate-500">Classer, resumer et exploiter rapidement le contenu d'un texte ou d'un document.</p>
            </button>

            <button
              type="button"
              onClick={() => navigate('/ai?tab=ocr')}
              className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/20 hover:bg-white/[0.05]"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-amber-500/20 bg-amber-500/10 text-amber-300">
                <FileText className="h-5 w-5" />
              </div>
              <p className="mt-4 text-sm font-semibold text-white">OCR</p>
              <p className="mt-1 text-xs text-slate-500">Extraire du texte exploitable depuis des documents scannes ou des images.</p>
            </button>
          </div>
        </section>
      )}

      {canManageUsers && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <h2 className="text-sm font-bold text-white">Administration utilisateurs</h2>
              <p className="mt-0.5 text-xs text-slate-500">Apercu des comptes recents et acces rapide a la gestion</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={() => navigate('/users?action=create')} className="btn-primary h-9 px-3 text-xs">
                <Users className="h-4 w-4" />
                Creer un utilisateur
              </button>
              <button
                onClick={() => navigate('/users')}
                className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
              >
                Gerer les utilisateurs <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {recentUsers.length === 0 ? (
            <div className="py-14 text-center">
              <div
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ background: 'rgba(139,92,246,0.10)' }}
              >
                <Users className="h-6 w-6 text-slate-600" />
              </div>
              <p className="text-sm font-medium text-slate-300">Aucun utilisateur recent</p>
              <p className="mt-1 text-xs text-slate-500">Les comptes visibles apparaitront ici pour suivi.</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' } as React.CSSProperties}>
              {recentUsers.map((account) => (
                <div
                  key={account.id}
                  onClick={() => navigate('/users')}
                  className="flex cursor-pointer items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300">
                    <Users className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">
                      {account.firstName || account.lastName
                        ? `${account.firstName ?? ''} ${account.lastName ?? ''}`.trim()
                        : account.email}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{account.email}</span>
                      <span>•</span>
                      <span>{ROLE_LABELS[account.role]}</span>
                      <span>•</span>
                      <span>{formatRelative(account.createdAt)}</span>
                    </div>
                  </div>

                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px]',
                      account.status === 'ACTIVE'
                        ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                        : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25'
                    )}
                  >
                    {account.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div>
            <h2 className="text-sm font-bold text-white">Documents partages avec vous</h2>
            <p className="mt-0.5 text-xs text-slate-500">Apercu des documents recus via le partage interne</p>
          </div>

          <button
            onClick={() => navigate('/documents?mode=shared')}
            className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
          >
            Voir les partages <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {sharedDocsPreview.length === 0 ? (
          <div className="py-14 text-center">
            <div
              className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{ background: 'rgba(6,182,212,0.10)' }}
            >
              <Users className="h-6 w-6 text-slate-600" />
            </div>
            <p className="text-sm font-medium text-slate-300">Aucun document partage recent</p>
            <p className="mt-1 text-xs text-slate-500">Les documents partages avec vous apparaitront ici.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2">
            {sharedDocsPreview.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => navigate(`/documents/${doc.id}`)}
                className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                    <Users className="h-4 w-4" />
                  </div>
                  <span className={cn('rounded-full px-2.5 py-1 text-[11px]', CONFIDENTIALITY_COLORS[doc.confidentialityLevel])}>
                    {CONFIDENTIALITY_LABELS[doc.confidentialityLevel]}
                  </span>
                </div>

                <p className="mt-4 truncate text-sm font-semibold text-white">{doc.title}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{CATEGORY_LABELS[doc.category]}</span>
                  <span>•</span>
                  <span>{doc.uploaderName || 'Auteur non renseigne'}</span>
                  <span>•</span>
                  <span>{formatRelative(doc.updatedAt)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={cn('rounded-full px-2.5 py-1 text-[11px]', STATUS_COLORS[doc.status])}>
                    {STATUS_LABELS[doc.status]}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-400">
                    v{doc.currentVersion}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div>
            <h2 className="text-sm font-bold text-white">Corbeille documentaire</h2>
            <p className="mt-0.5 text-xs text-slate-500">Documents supprimes encore recuperables ou a purger</p>
          </div>

          <button
            onClick={() => navigate('/documents?mode=trash')}
            className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
          >
            Ouvrir la corbeille <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {trashDocsPreview.length === 0 ? (
          <div className="py-14 text-center">
            <div
              className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{ background: 'rgba(245,158,11,0.10)' }}
            >
              <FolderKanban className="h-6 w-6 text-slate-600" />
            </div>
            <p className="text-sm font-medium text-slate-300">Aucun document en corbeille</p>
            <p className="mt-1 text-xs text-slate-500">Les documents supprimes recuperables apparaitront ici.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2">
            {trashDocsPreview.map((doc) => (
              <button
                key={doc.id}
                type="button"
                onClick={() => navigate(`/documents/${doc.id}?tab=details`)}
                className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                    <FolderKanban className="h-4 w-4" />
                  </div>
                  <span className="rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-300">
                    Corbeille
                  </span>
                </div>

                <p className="mt-4 truncate text-sm font-semibold text-white">{doc.title}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{CATEGORY_LABELS[doc.category]}</span>
                  <span>•</span>
                  <span>{doc.uploaderName || 'Auteur non renseigne'}</span>
                  <span>•</span>
                  <span>{doc.deletedAt ? formatRelative(doc.deletedAt) : formatRelative(doc.updatedAt)}</span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={cn('rounded-full px-2.5 py-1 text-[11px]', CONFIDENTIALITY_COLORS[doc.confidentialityLevel])}>
                    {CONFIDENTIALITY_LABELS[doc.confidentialityLevel]}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-400">
                    v{doc.currentVersion}
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[0.95fr_1.05fr]">
        <CardShell title="Priorites du moment" badge={<span className="badge-blue">A suivre</span>}>
          {priorities.length === 0 ? (
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-5">
              <p className="text-sm font-medium text-slate-300">Aucun point critique immediat</p>
              <p className="mt-1 text-xs text-slate-500">
                La plateforme ne signale pas de validation ou d'alerte urgente pour le moment.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {priorities.map((priority) => (
                <button
                  key={priority.label}
                  type="button"
                  onClick={() => navigate(priority.to)}
                  className="flex w-full items-start justify-between gap-3 rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[11px]',
                          priority.tone === 'blue' && 'border-blue-500/20 bg-blue-500/10 text-blue-300',
                          priority.tone === 'cyan' && 'border-cyan-500/20 bg-cyan-500/10 text-cyan-300',
                          priority.tone === 'amber' && 'border-amber-500/20 bg-amber-500/10 text-amber-300'
                        )}
                      >
                        {priority.tone === 'amber' ? 'Action' : priority.tone === 'cyan' ? 'Alerte' : 'Suivi'}
                      </span>
                      <p className="text-sm font-semibold text-white">{priority.label}</p>
                    </div>
                    <p className="mt-2 text-xs text-slate-500">{priority.description}</p>
                  </div>
                  <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-600" />
                </button>
              ))}
            </div>
          )}
        </CardShell>

        <CardShell title="Notifications recentes non lues" badge={<span className="badge-cyan">Alertes</span>}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500">{unreadNotificationsCount} notification(s) non lue(s)</p>
            <button
              type="button"
              onClick={() => void handleMarkAllNotificationsAsRead()}
              disabled={unreadNotificationsCount === 0 || isMarkingNotificationsRead}
              className="btn-secondary h-9 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-60"
            >
              Tout marquer comme lu
            </button>
          </div>
          {recentUnreadNotifications.length === 0 ? (
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-5">
              <p className="text-sm font-medium text-slate-300">Aucune notification non lue</p>
              <p className="mt-1 text-xs text-slate-500">
                Les nouvelles alertes apparaitront ici pour un traitement rapide.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {recentUnreadNotifications.map((notification) => (
                <div
                  key={notification.id}
                  className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 transition-all duration-200 hover:border-blue-500/20 hover:bg-white/[0.05]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => navigate('/notifications?filter=unread')}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="text-sm font-semibold text-white">{notification.title}</p>
                      {notification.message && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{notification.message}</p>
                      )}
                    </button>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-slate-500">{formatRelative(notification.createdAt)}</span>
                      <button
                        type="button"
                        onClick={() => void handleMarkNotificationAsRead(notification.id)}
                        disabled={markingNotificationId === notification.id}
                        className="btn-secondary h-8 px-3 text-xs disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Lire
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardShell>
      </section>

      {canApproveWorkflow && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <h2 className="text-sm font-bold text-white">Workflows a traiter</h2>
              <p className="mt-0.5 text-xs text-slate-500">Documents en attente de validation ou de suivi</p>
            </div>

            <button
              onClick={() => navigate('/workflow')}
              className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
            >
              Ouvrir les workflows <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {pendingWorkflowDocs.length === 0 ? (
            <div className="py-14 text-center">
              <div
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ background: 'rgba(245,158,11,0.10)' }}
              >
                <GitBranch className="h-6 w-6 text-slate-600" />
              </div>
              <p className="text-sm font-medium text-slate-300">Aucun workflow en attente</p>
              <p className="mt-1 text-xs text-slate-500">Les validations a traiter apparaitront ici.</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' } as React.CSSProperties}>
              {pendingWorkflowDocs.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => navigate(`/documents/${doc.id}?tab=details`)}
                  className="flex cursor-pointer items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                    <GitBranch className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{doc.title}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{CATEGORY_LABELS[doc.category]}</span>
                      <span>•</span>
                      <span>{doc.uploaderName || 'Auteur non renseigne'}</span>
                      <span>•</span>
                      <span>{formatRelative(doc.updatedAt)}</span>
                    </div>
                  </div>

                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
                </div>
              ))}
            </div>
          )}

          {workflowAIBridge.length > 0 && (
            <div className="border-t border-white/8 px-5 py-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Workflow + IA</p>
                  <p className="mt-1 text-xs text-slate-500">Reperez vite les validations ou l enrichissement IA reste a exploiter.</p>
                </div>
                <span className="badge-cyan">IA</span>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {workflowAIBridge.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.to)}
                    className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                        <p className="mt-2 text-2xl font-extrabold text-white">{item.value.toLocaleString('fr-FR')}</p>
                        <p className="mt-1 text-xs text-slate-500">{item.helper}</p>
                      </div>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[11px]',
                          item.tone === 'amber' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                          item.tone === 'emerald' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                        )}
                      >
                        Ouvrir
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {canViewAudit && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <h2 className="text-sm font-bold text-white">Resume d'audit sur 7 jours</h2>
              <p className="mt-0.5 text-xs text-slate-500">Actions les plus frequentes et volume d'echecs recents</p>
            </div>

            <button
              onClick={() => navigate('/audit')}
              className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
            >
              Voir le detail <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {auditSummary.length === 0 ? (
            <div className="py-14 text-center">
              <div
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ background: 'rgba(37,99,235,0.10)' }}
              >
                <ShieldCheck className="h-6 w-6 text-slate-600" />
              </div>
              <p className="text-sm font-medium text-slate-300">Aucun resume disponible</p>
              <p className="mt-1 text-xs text-slate-500">Les tendances d'audit apparaitront ici apres activite.</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' } as React.CSSProperties}>
              {auditSummary.map((item) => (
                <div
                  key={item.action}
                  onClick={() => navigate(`/audit?action=${encodeURIComponent(item.action)}`)}
                  className="flex cursor-pointer items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.04]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
                    <ShieldCheck className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{item.action}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {item.total} occurrence(s) sur les 7 derniers jours
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white/[0.04] px-2.5 py-1 text-[11px] text-slate-300 ring-1 ring-white/10">
                      Total: {item.total}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-[11px]',
                        item.failed > 0
                          ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25'
                          : 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                      )}
                    >
                      Echecs: {item.failed}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {canViewAudit && (
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
            <div>
              <h2 className="text-sm font-bold text-white">Audit recent</h2>
              <p className="mt-0.5 text-xs text-slate-500">Dernieres traces de securite et d'usage de la plateforme</p>
            </div>

            <button
              onClick={() => navigate('/audit?success=false')}
              className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
            >
              Ouvrir l'audit <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentAuditLogs.length === 0 ? (
            <div className="py-14 text-center">
              <div
                className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
                style={{ background: 'rgba(37,99,235,0.10)' }}
              >
                <ShieldCheck className="h-6 w-6 text-slate-600" />
              </div>
              <p className="text-sm font-medium text-slate-300">Aucune trace recente</p>
              <p className="mt-1 text-xs text-slate-500">Les derniers evenements d'audit apparaitront ici.</p>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' } as React.CSSProperties}>
              {recentAuditLogs.map((log) => (
                <div
                  key={log.id}
                  onClick={() =>
                    navigate(
                      log.success
                        ? `/audit?action=${encodeURIComponent(log.action)}&success=true`
                        : `/audit?action=${encodeURIComponent(log.action)}&success=false`
                    )
                  }
                  className="flex cursor-pointer items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.04]"
                >
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl',
                      log.success ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                    )}
                  >
                    <ShieldCheck className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-white">{log.action}</p>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-1 text-[11px]',
                          log.success ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25' : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/25'
                        )}
                      >
                        {log.success ? 'Succes' : 'Echec'}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>{log.userName || log.userId || 'Systeme'}</span>
                      <span>•</span>
                      <span>{log.resourceType || 'Ressource non precisee'}</span>
                      <span>•</span>
                      <span>{formatDateTime(log.createdAt)}</span>
                    </div>
                  </div>

                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.05fr_0.95fr]">
        <CardShell title="Repartition des documents par categorie" badge={<span className="badge-blue">Analyse</span>}>
          {stats?.byCategory?.length ? (
            <div className="space-y-4">
              {topCategory && (
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Categorie dominante</p>
                  <p className="mt-2 text-sm font-semibold text-white">{topCategory.label}</p>
                  <p className="mt-1 text-xs text-slate-500">{topCategory.value} document(s)</p>
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/documents?category=${encodeURIComponent(topCategory.label)}`)}
                      className="btn-secondary h-9 px-3 text-xs"
                    >
                      Voir les documents
                    </button>
                  </div>
                </div>
              )}
              <PieChart data={stats.byCategory} />
              {canViewReports && (
                <div className="flex justify-end">
                  <button type="button" onClick={() => navigate('/reports')} className="btn-secondary h-9 px-3 text-xs">
                    Ouvrir les rapports
                  </button>
                </div>
              )}
            </div>
          ) : (
            <EmptyState label="Aucune repartition disponible" />
          )}
        </CardShell>

        <CardShell title="Activite documentaire mensuelle" badge={<span className="badge-purple">Tendance</span>}>
          {stats?.monthly?.length ? (
            <div className="space-y-4">
              {topStatus && (
                <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Statut le plus frequent</p>
                  <p className="mt-2 text-sm font-semibold text-white">{topStatus.label}</p>
                  <p className="mt-1 text-xs text-slate-500">{topStatus.value} document(s)</p>
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/documents?status=${encodeURIComponent(topStatus.label)}`)}
                      className="btn-secondary h-9 px-3 text-xs"
                    >
                      Voir les documents
                    </button>
                  </div>
                </div>
              )}
              <BarChart data={stats.monthly} />
              {canViewReports && (
                <div className="flex justify-end">
                  <button type="button" onClick={() => navigate('/reports')} className="btn-secondary h-9 px-3 text-xs">
                    Ouvrir les rapports
                  </button>
                </div>
              )}
            </div>
          ) : (
            <EmptyState label="Aucune activite agregee disponible" />
          )}
        </CardShell>
      </section>

      {topConfidentiality && (
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-white">Confidentialite dominante</h2>
              <p className="mt-1 text-xs text-slate-500">Niveau de sensibilite le plus represente dans les documents accessibles</p>
            </div>
            <span className="badge-cyan">Confidentialite</span>
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border border-white/8 bg-white/[0.03] p-4 md:flex-row md:items-center md:justify-between">
            <div>
              <span className={cn('rounded-full px-2.5 py-1 text-[11px]', CONFIDENTIALITY_COLORS[topConfidentiality.label as keyof typeof CONFIDENTIALITY_COLORS])}>
                {CONFIDENTIALITY_LABELS[topConfidentiality.label as keyof typeof CONFIDENTIALITY_LABELS]}
              </span>
              <p className="mt-3 text-sm font-semibold text-white">{topConfidentiality.value} document(s)</p>
              <p className="mt-1 text-xs text-slate-500">
                Ouvrez directement la liste des documents filtres sur ce niveau de confidentialite.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/documents?confidentiality=${encodeURIComponent(topConfidentiality.label)}`)}
              className="btn-secondary h-10 px-4 text-sm"
            >
              Voir les documents
            </button>
          </div>
        </section>
      )}

      <section className="card overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div>
            <h2 className="text-sm font-bold text-white">Documents recents</h2>
            <p className="mt-0.5 text-xs text-slate-500">Derniers elements ajoutes ou injectes dans la plateforme</p>
          </div>

          <button
            onClick={() => navigate('/documents')}
            className="flex items-center gap-1.5 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
          >
            Voir tout <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div className="py-14 text-center">
            <div
              className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
              style={{ background: 'rgba(37,99,235,0.10)' }}
            >
              <FileText className="h-6 w-6 text-slate-600" />
            </div>
            <p className="text-sm font-medium text-slate-300">Aucun document recent</p>
            <p className="mt-1 text-xs text-slate-500">Les nouveaux documents apparaitront ici des leur enregistrement.</p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.05)' } as React.CSSProperties}>
            {recentDocs.map((doc) => (
              <div
                key={doc.id}
                onClick={() => navigate(`/documents/${doc.id}`)}
                className="flex cursor-pointer items-center gap-4 px-5 py-4 transition-colors hover:bg-white/[0.04]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: 'rgba(37,99,235,0.15)' }}>
                  <FileText className="h-4 w-4 text-blue-400" />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{doc.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>{CATEGORY_LABELS[doc.category] || 'Non categorise'}</span>
                    <span>•</span>
                    <span>{doc.uploaderName || 'Auteur non renseigne'}</span>
                    <span>•</span>
                    <span>{formatRelative(doc.updatedAt)}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className={cn('rounded-full px-2.5 py-1 text-[11px]', STATUS_COLORS[doc.status])}>
                      {STATUS_LABELS[doc.status]}
                    </span>
                    <span className={cn('rounded-full px-2.5 py-1 text-[11px]', CONFIDENTIALITY_COLORS[doc.confidentialityLevel])}>
                      {CONFIDENTIALITY_LABELS[doc.confidentialityLevel]}
                    </span>
                    <span className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-slate-400">
                      v{doc.currentVersion}
                    </span>
                  </div>
                </div>

                <ArrowRight className="h-4 w-4 shrink-0 text-slate-600" />
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
