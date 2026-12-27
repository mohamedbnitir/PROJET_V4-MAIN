import { useEffect, useMemo, useState } from 'react';
import { Activity, Bell, Copy, RotateCcw, Search, Shield, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';

import { Spinner } from '@/components/common/Spinner';
import { notificationService } from '@/services/notificationService';
import { auditService } from '@/services/auditService';
import type { NotificationItem } from '@/types/notification.types';
import type { AuditLog } from '@/types/audit.types';
import { cn } from '@/utils/helpers';

type ActivityFilter = 'all' | 'notifications' | 'audit';
type ActivityStatus = 'all' | 'unread' | 'success' | 'failed';

type ActivityItem =
  | {
      id: string;
      sourceId: string;
      kind: 'notification';
      title: string;
      description: string;
      timestamp: string;
      badge: string;
      unread: boolean;
      status: 'unread' | 'read';
    }
  | {
      id: string;
      sourceId: string;
      kind: 'audit';
      title: string;
      description: string;
      timestamp: string;
      badge: string;
      unread: false;
      status: 'success' | 'failed';
    };

function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.max(1, Math.round(diffMs / 60000));

  if (diffMin < 60) return `Il y a ${diffMin} min`;

  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;

  const diffDays = Math.round(diffHours / 24);
  return `Il y a ${diffDays} j`;
}

function mapNotification(item: NotificationItem): ActivityItem {
  const unread = !item.readAt;

  return {
    id: `notif-${item.id}`,
    sourceId: item.id,
    kind: 'notification',
    title: item.title,
    description: item.message ?? 'Notification systeme',
    timestamp: item.createdAt,
    badge: item.type,
    unread,
    status: unread ? 'unread' : 'read',
  };
}

function mapAudit(item: AuditLog): ActivityItem {
  return {
    id: `audit-${item.id}`,
    sourceId: item.id,
    kind: 'audit',
    title: item.action,
    description: item.resourceType
      ? `${item.resourceType}${item.resourceId ? ` #${item.resourceId}` : ''}`
      : item.ipAddress,
    timestamp: item.createdAt,
    badge: item.success ? 'SUCCES' : 'ECHEC',
    unread: false,
    status: item.success ? 'success' : 'failed',
  };
}

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="badge-gray inline-flex items-center gap-1.5">
      {label}
      <button type="button" onClick={onClear} className="rounded-full p-0.5 hover:bg-white/10" aria-label="Supprimer filtre">
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

export function ActivityPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const urlFilter = searchParams.get('filter');
  const filter: ActivityFilter = urlFilter === 'notifications' || urlFilter === 'audit' ? urlFilter : 'all';
  const urlStatus = searchParams.get('status');
  const status: ActivityStatus =
    urlStatus === 'unread' || urlStatus === 'success' || urlStatus === 'failed' ? urlStatus : 'all';
  const urlQuery = searchParams.get('query') ?? '';
  const [query, setQuery] = useState(urlQuery);

  useEffect(() => {
    setQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    let alive = true;

    Promise.all([
      notificationService.list({ page: 1, limit: 20 }),
      auditService.list({ page: 1, limit: 20 }),
    ])
      .then(([notifRes, auditRes]) => {
        if (!alive) return;
        setNotifications(notifRes.data);
        setAuditLogs(auditRes.data);
      })
      .catch(() => {
        if (alive) {
          toast.error("Impossible de charger l'activite");
        }
      })
      .finally(() => {
        if (alive) {
          setIsLoading(false);
        }
      });

    return () => {
      alive = false;
    };
  }, []);

  const updateParams = (next: { filter?: ActivityFilter; status?: ActivityStatus; query?: string }) => {
    const nextParams = new URLSearchParams(searchParams);

    if (typeof next.filter !== 'undefined') {
      if (next.filter === 'all') nextParams.delete('filter');
      else nextParams.set('filter', next.filter);
    }

    if (typeof next.status !== 'undefined') {
      if (next.status === 'all') nextParams.delete('status');
      else nextParams.set('status', next.status);
    }

    if (typeof next.query !== 'undefined') {
      const normalized = next.query.trim();
      if (normalized) nextParams.set('query', normalized);
      else nextParams.delete('query');
    }

    setSearchParams(nextParams, { replace: true });
  };

  const timeline = useMemo(
    () =>
      [...notifications.map(mapNotification), ...auditLogs.map(mapAudit)].sort(
        (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      ),
    [notifications, auditLogs]
  );

  const visibleTimeline = useMemo(() => {
    const normalizedQuery = urlQuery.trim().toLowerCase();

    return timeline.filter((item) => {
      const matchesFilter =
        filter === 'all' ? true : filter === 'notifications' ? item.kind === 'notification' : item.kind === 'audit';

      const matchesStatus =
        status === 'all'
          ? true
          : status === 'unread'
            ? item.kind === 'notification' && item.unread
            : status === 'success'
              ? item.kind === 'audit' && item.status === 'success'
              : item.kind === 'audit' && item.status === 'failed';

      const haystack = `${item.title} ${item.description} ${item.badge}`.toLowerCase();
      const matchesQuery = !normalizedQuery || haystack.includes(normalizedQuery);

      return matchesFilter && matchesStatus && matchesQuery;
    });
  }, [filter, status, timeline, urlQuery]);

  const stats = useMemo(() => {
    const total = visibleTimeline.length;
    const unread = visibleTimeline.filter((item) => item.kind === 'notification' && item.unread).length;
    const success = visibleTimeline.filter((item) => item.kind === 'audit' && item.status === 'success').length;
    const failed = visibleTimeline.filter((item) => item.kind === 'audit' && item.status === 'failed').length;
    const notificationsCount = visibleTimeline.filter((item) => item.kind === 'notification').length;
    const auditCount = visibleTimeline.filter((item) => item.kind === 'audit').length;

    return { total, unread, success, failed, notificationsCount, auditCount };
  }, [visibleTimeline]);

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];

    if (filter !== 'all') {
      chips.push({
        key: 'filter',
        label: `Source: ${filter === 'notifications' ? 'Notifications' : 'Audit'}`,
        clear: () => updateParams({ filter: 'all' }),
      });
    }

    if (status !== 'all') {
      const statusLabel =
        status === 'unread' ? 'Non lues' : status === 'success' ? 'Succes audit' : 'Echecs audit';
      chips.push({
        key: 'status',
        label: `Statut: ${statusLabel}`,
        clear: () => updateParams({ status: 'all' }),
      });
    }

    if (urlQuery.trim()) {
      chips.push({
        key: 'query',
        label: `Recherche: "${urlQuery.trim()}"`,
        clear: () => {
          setQuery('');
          updateParams({ query: '' });
        },
      });
    }

    return chips;
  }, [filter, status, urlQuery]);

  const viewDescription =
    filter === 'notifications'
      ? 'Vue centree sur les alertes utilisateur et leur etat de lecture.'
      : filter === 'audit'
        ? "Vue centree sur les traces de securite et d'usage de la plateforme."
        : "Vue transverse des notifications et des journaux d'audit recents.";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Lien d'activite copie");
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleReset = () => {
    setQuery('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const handleMarkAsRead = async (item: ActivityItem) => {
    if (item.kind !== 'notification' || !item.unread) return;

    try {
      const updated = await notificationService.markAsRead(item.sourceId);
      setNotifications((prev) => prev.map((notification) => (notification.id === item.sourceId ? updated : notification)));
      toast.success('Notification marquee comme lue');
    } catch {
      toast.error('Erreur lors du marquage de la notification');
    }
  };

  const openSourceView = (item: ActivityItem) => {
    if (item.kind === 'notification') {
      navigate(item.unread ? '/notifications?filter=unread' : '/notifications');
      return;
    }

    navigate(item.status === 'success' ? `/audit?action=${encodeURIComponent(item.title)}&success=true` : `/audit?action=${encodeURIComponent(item.title)}&success=false`);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl shrink-0" style={{ background: 'rgba(16,185,129,0.15)' }}>
              <Activity className="h-4.5 w-4.5 text-emerald-400" />
            </div>
            Activite
          </h1>
          <p className="page-sub mt-1">Fil chronologique des notifications et des traces d'audit recentes</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleCopyLink} className="btn-secondary h-9 px-3 text-xs">
            <Copy className="h-4 w-4" />
            Copier le lien
          </button>
          <button type="button" onClick={handleReset} className="btn-secondary h-9 px-3 text-xs">
            <RotateCcw className="h-4 w-4" />
            Reinitialiser
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Visible</p>
          <p className="mt-2 text-2xl font-semibold text-white">{stats.total.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-400">Elements dans le perimetre courant</p>
        </div>
        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Non lues</p>
          <p className="mt-2 text-2xl font-semibold text-white">{stats.unread.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-400">Notifications encore a lire</p>
        </div>
        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Succes audit</p>
          <p className="mt-2 text-2xl font-semibold text-white">{stats.success.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-400">Traces d'audit sans erreur</p>
        </div>
        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Echecs audit</p>
          <p className="mt-2 text-2xl font-semibold text-white">{stats.failed.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-400">Evenements ayant echoue</p>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Repartition visible</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
              <p className="text-xs text-slate-500">Notifications</p>
              <p className="mt-1 text-lg font-semibold text-white">{stats.notificationsCount.toLocaleString('fr-FR')}</p>
              <p className="mt-1 text-xs text-slate-400">Elements de communication et alertes utilisateur</p>
            </div>
            <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
              <p className="text-xs text-slate-500">Audit</p>
              <p className="mt-1 text-lg font-semibold text-white">{stats.auditCount.toLocaleString('fr-FR')}</p>
              <p className="mt-1 text-xs text-slate-400">Traces de securite et d'utilisation</p>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Acces rapides</p>
              <p className="mt-1 text-sm text-slate-300">Passez directement a la vue source adaptee au contexte courant.</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => navigate('/notifications?filter=unread')} className="btn-secondary h-9 px-3 text-xs">
              Notifications non lues
            </button>
            <button type="button" onClick={() => navigate('/audit?success=false')} className="btn-secondary h-9 px-3 text-xs">
              Audit en echec
            </button>
            <button type="button" onClick={() => navigate('/audit')} className="btn-secondary h-9 px-3 text-xs">
              Journal complet
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateParams({ filter: 'all' })}
              className={cn('btn-secondary h-9 px-3 text-xs', filter === 'all' && 'border-blue-500/50 text-blue-300')}
            >
              Tout
            </button>
            <button
              type="button"
              onClick={() => updateParams({ filter: 'notifications' })}
              className={cn('btn-secondary h-9 px-3 text-xs', filter === 'notifications' && 'border-blue-500/50 text-blue-300')}
            >
              Notifications
            </button>
            <button
              type="button"
              onClick={() => updateParams({ filter: 'audit' })}
              className={cn('btn-secondary h-9 px-3 text-xs', filter === 'audit' && 'border-blue-500/50 text-blue-300')}
            >
              Audit
            </button>
            <button
              type="button"
              onClick={() => updateParams({ status: 'unread' })}
              className={cn('btn-secondary h-9 px-3 text-xs', status === 'unread' && 'border-blue-500/50 text-blue-300')}
            >
              Non lues
            </button>
            <button
              type="button"
              onClick={() => updateParams({ status: 'success' })}
              className={cn('btn-secondary h-9 px-3 text-xs', status === 'success' && 'border-blue-500/50 text-blue-300')}
            >
              Succes audit
            </button>
            <button
              type="button"
              onClick={() => updateParams({ status: 'failed' })}
              className={cn('btn-secondary h-9 px-3 text-xs', status === 'failed' && 'border-blue-500/50 text-blue-300')}
            >
              Echecs audit
            </button>
          </div>

          <div className="relative w-full lg:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onBlur={() => updateParams({ query })}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  updateParams({ query });
                }
              }}
              placeholder="Rechercher un titre, une action ou un detail"
              className="input pl-10 pr-10"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  updateParams({ query: '' });
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture de la vue</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {visibleTimeline.length.toLocaleString('fr-FR')} element(s) dans le fil "{filter === 'all' ? 'Tout' : filter === 'notifications' ? 'Notifications' : 'Audit'}".
          </p>
          <p className="mt-1 text-xs text-slate-400">{viewDescription}</p>
        </div>

        {activeChips.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {activeChips.map((chip) => (
              <Chip key={chip.key} label={chip.label} onClear={chip.clear} />
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Spinner size="lg" className="text-blue-400" />
        </div>
      ) : visibleTimeline.length === 0 ? (
        <div className="card py-16 text-center">
          <Activity className="mx-auto mb-3 h-10 w-10 text-slate-600" />
          <p className="text-sm text-slate-400">Aucune activite recente dans cette vue</p>
          <p className="mt-1 text-xs text-slate-500">Essayez une autre combinaison de filtres ou reinitialisez la page.</p>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.06)' } as React.CSSProperties}>
            {visibleTimeline.map((item) => (
              <div key={item.id} className={cn('flex gap-4 px-5 py-4', item.unread && 'bg-white/[0.03]')}>
                <div
                  className="mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ background: item.kind === 'notification' ? 'rgba(37,99,235,0.15)' : 'rgba(239,68,68,0.12)' }}
                >
                  {item.kind === 'notification' ? (
                    <Bell className="h-4 w-4 text-blue-400" />
                  ) : (
                    <Shield className="h-4 w-4 text-rose-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                        item.kind === 'notification'
                          ? 'bg-blue-500/10 text-blue-300'
                          : item.badge === 'SUCCES'
                            ? 'bg-emerald-500/10 text-emerald-300'
                            : 'bg-rose-500/10 text-rose-300'
                      )}
                    >
                      {item.kind === 'notification' ? `NOTIFICATION ${item.badge}` : item.badge}
                    </span>
                    {item.unread && <span className="h-2 w-2 rounded-full bg-blue-500" />}
                  </div>

                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="mt-1 text-sm text-slate-400">{item.description}</p>
                  <p className="mt-2 text-xs text-slate-500">{formatRelativeDate(item.timestamp)}</p>
                </div>

                <div className="flex shrink-0 flex-col gap-2">
                  {item.kind === 'notification' && item.unread && (
                    <button type="button" onClick={() => void handleMarkAsRead(item)} className="btn-secondary h-9 px-3 text-xs">
                      Lire
                    </button>
                  )}
                  <button type="button" onClick={() => openSourceView(item)} className="btn-ghost h-9 px-3 text-xs">
                    Ouvrir
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
