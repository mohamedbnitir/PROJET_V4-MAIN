import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, CheckCheck, Copy, MailOpen, RotateCcw, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { Spinner } from '@/components/common/Spinner';
import { notificationService } from '@/services/notificationService';
import type { NotificationItem, NotificationType } from '@/types/notification.types';
import { cn } from '@/utils/helpers';

const NOTIFICATION_STYLES: Record<string, string> = {
  INFO: 'bg-blue-500/10 text-blue-300',
  SUCCESS: 'bg-emerald-500/10 text-emerald-300',
  WARNING: 'bg-amber-500/10 text-amber-300',
  ERROR: 'bg-rose-500/10 text-rose-300',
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

export function NotificationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const urlFilter = searchParams.get('filter');
  const urlType = searchParams.get('type');
  const urlQuery = searchParams.get('query') ?? '';
  const filter = urlFilter === 'unread' ? 'unread' : 'all';
  const activeType = urlType === 'INFO' || urlType === 'SUCCESS' || urlType === 'WARNING' || urlType === 'ERROR'
    ? (urlType as NotificationType)
    : undefined;
  const [isLoading, setIsLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [searchValue, setSearchValue] = useState(urlQuery);

  useEffect(() => {
    setSearchValue(urlQuery);
  }, [urlQuery]);

  const load = async (mode: 'all' | 'unread' = filter) => {
    setIsLoading(true);
    try {
      const [items, count] = await Promise.all([
        notificationService.list({ page: 1, limit: 50, unread: mode === 'unread' }),
        notificationService.getUnreadCount(),
      ]);
      setNotifications(items.data);
      setUnreadCount(count);
    } catch {
      toast.error('Impossible de charger les notifications');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load(filter);
  }, [filter]);

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      const matchesType = !activeType || item.type === activeType;
      const matchesQuery =
        !urlQuery.trim() ||
        `${item.title} ${item.message ?? ''}`.toLowerCase().includes(urlQuery.trim().toLowerCase());

      return matchesType && matchesQuery;
    });
  }, [activeType, notifications, urlQuery]);

  const stats = useMemo(() => {
    const total = filteredNotifications.length;
    const unread = filteredNotifications.filter((item) => !item.readAt).length;
    const byType = filteredNotifications.reduce<Record<NotificationType, number>>(
      (acc, item) => {
        acc[item.type] += 1;
        return acc;
      },
      { INFO: 0, SUCCESS: 0, WARNING: 0, ERROR: 0 }
    );

    return { total, unread, byType };
  }, [filteredNotifications]);

  const updateParams = (next: { filter?: 'all' | 'unread'; type?: NotificationType; query?: string }) => {
    const nextParams = new URLSearchParams(searchParams);

    if (next.filter && next.filter !== 'all') {
      nextParams.set('filter', next.filter);
    } else if (next.filter === 'all') {
      nextParams.delete('filter');
    }

    if (typeof next.type !== 'undefined') {
      if (next.type) nextParams.set('type', next.type);
      else nextParams.delete('type');
    }

    if (typeof next.query !== 'undefined') {
      const normalized = next.query.trim();
      if (normalized) nextParams.set('query', normalized);
      else nextParams.delete('query');
    }

    setSearchParams(nextParams, { replace: true });
  };

  const handleMarkAsRead = async (id: string) => {
    try {
      const updated = await notificationService.markAsRead(id);
      setNotifications((prev) =>
        prev
          .map((item) => (item.id === id ? updated : item))
          .filter((item) => filter === 'all' || !item.readAt)
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      toast.error('Erreur lors du marquage');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notificationService.markAllAsRead();
      setNotifications((prev) =>
        prev
          .map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }))
          .filter((item) => filter === 'all' || !item.readAt)
      );
      setUnreadCount(0);
      toast.success('Toutes les notifications ont ete marquees comme lues');
    } catch {
      toast.error('Erreur lors du marquage global');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien des notifications copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleResetView = () => {
    setSearchValue('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(37,99,235,0.15)' }}
            >
              <Bell className="h-4.5 w-4.5 text-blue-400" />
            </div>
            Notifications
          </h1>
          <p className="page-sub mt-1">{unreadCount} notification(s) non lue(s)</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary h-10 px-4 text-sm" onClick={() => void handleMarkAllAsRead()}>
            <CheckCheck className="h-4 w-4" />
            Tout marquer comme lu
          </button>
          <button className="btn-ghost h-10 px-4 text-sm" onClick={handleCopyLink}>
            <Copy className="h-4 w-4" />
            Copier le lien
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Visible</p>
          <p className="mt-1 text-sm font-semibold text-white">{stats.total.toLocaleString('fr-FR')}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Non lues</p>
          <p className="mt-1 text-sm font-semibold text-white">{stats.unread.toLocaleString('fr-FR')}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Warnings</p>
          <p className="mt-1 text-sm font-semibold text-white">{stats.byType.WARNING.toLocaleString('fr-FR')}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Errors</p>
          <p className="mt-1 text-sm font-semibold text-white">{stats.byType.ERROR.toLocaleString('fr-FR')}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-white/8 bg-white/[0.03] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateParams({ filter: 'all' })}
              className={cn('btn-secondary h-9 px-3 text-xs', filter === 'all' && 'border-blue-500/50 text-blue-300')}
            >
              Toutes
            </button>
            <button
              type="button"
              onClick={() => updateParams({ filter: 'unread' })}
              className={cn('btn-secondary h-9 px-3 text-xs', filter === 'unread' && 'border-blue-500/50 text-blue-300')}
            >
              Non lues
            </button>
            {(['INFO', 'SUCCESS', 'WARNING', 'ERROR'] as NotificationType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => updateParams({ type: activeType === type ? undefined : type })}
                className={cn('btn-secondary h-9 px-3 text-xs', activeType === type && 'border-blue-500/50 text-blue-300')}
              >
                {type}
              </button>
            ))}
          </div>
          <button type="button" onClick={handleResetView} className="btn-ghost h-9 px-3 text-xs">
            <RotateCcw className="h-4 w-4" />
            Reinitialiser
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            className="input pl-10 pr-10"
            placeholder="Rechercher dans le titre ou le message"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onBlur={() => updateParams({ query: searchValue })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                updateParams({ query: searchValue });
              }
            }}
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => {
                setSearchValue('');
                updateParams({ query: '' });
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {(filter === 'unread' || activeType || urlQuery.trim()) && (
          <div className="flex flex-wrap gap-2">
            {filter === 'unread' && <Chip label="Non lues" onClear={() => updateParams({ filter: 'all' })} />}
            {activeType && <Chip label={`Type: ${activeType}`} onClear={() => updateParams({ type: undefined })} />}
            {urlQuery.trim() && <Chip label={`Recherche: "${urlQuery}"`} onClear={() => {
              setSearchValue('');
              updateParams({ query: '' });
            }} />}
          </div>
        )}
      </div>

      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Spinner size="lg" className="text-blue-400" />
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="py-16 text-center">
            <Bell className="mx-auto mb-3 h-10 w-10 text-slate-600" />
            <p className="text-sm text-slate-400">
              {filter === 'unread' || activeType || urlQuery.trim()
                ? 'Aucune notification ne correspond a cette vue.'
                : 'Aucune notification a afficher'}
            </p>
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'rgba(255,255,255,0.06)' } as React.CSSProperties}>
            {filteredNotifications.map((notification) => (
              <div key={notification.id} className={cn('px-5 py-4', !notification.readAt && 'bg-white/[0.03]')}>
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="mb-2 flex items-center gap-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', NOTIFICATION_STYLES[notification.type] ?? 'bg-slate-500/10 text-slate-300')}>
                        {notification.type}
                      </span>
                      {!notification.readAt && <span className="h-2 w-2 rounded-full bg-blue-500" />}
                    </div>
                    <p className="text-sm font-semibold text-white">{notification.title}</p>
                    {notification.message && <p className="mt-1 text-sm text-slate-400">{notification.message}</p>}
                    <p className="mt-2 text-xs text-slate-500">{formatRelativeDate(notification.createdAt)}</p>
                  </div>

                  {!notification.readAt && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAsRead(notification.id)}
                      className="btn-secondary h-9 px-3 text-xs"
                    >
                      <MailOpen className="h-4 w-4" />
                      Marquer lue
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
