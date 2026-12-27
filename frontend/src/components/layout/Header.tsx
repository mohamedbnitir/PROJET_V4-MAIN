import { useState, useRef, useEffect, useMemo } from 'react';
import { Bell, Search, LogOut, Settings, ChevronDown, ShieldCheck, CheckCheck, ExternalLink, Activity } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import { useAuth } from '@/hooks/useAuth';
import { useUiStore } from '@/store/uiStore';
import { cn } from '@/utils/helpers';
import { notificationService } from '@/services/notificationService';
import type { NotificationItem } from '@/types/notification.types';

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Administrateur',
  CADRE: 'Cadre',
  INSPECTEUR: 'Inspecteur',
  RH: 'Ressources humaines',
  COMPTABLE: 'Comptable',
  CONSULTANT: 'Consultant',
};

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

export function Header() {
  const { user, logout } = useAuth();
  const { sidebarOpen } = useUiStore();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);

  const loadNotifications = async (withList = true) => {
    if (withList) {
      setIsLoadingNotifications(true);
    }
    try {
      const requests = withList
        ? Promise.all([
            notificationService.list({ page: 1, limit: 6 }),
            notificationService.getUnreadCount(),
          ])
        : Promise.all([Promise.resolve({ data: notifications, total: notifications.length }), notificationService.getUnreadCount()]);

      const [items, count] = await requests;
      if (withList) {
        setNotifications(items.data);
      }
      setUnreadCount(count);
    } catch {
      if (withList) {
        toast.error('Impossible de charger les notifications');
      }
    } finally {
      if (withList) {
        setIsLoadingNotifications(false);
      }
    }
  };

  useEffect(() => {
    void loadNotifications();
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadNotifications(false);
    }, 60000);

    const handleFocus = () => {
      void loadNotifications(false);
    };

    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [notifications]);

  useEffect(() => {
    function handler(e: MouseEvent) {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (notificationsRef.current && !notificationsRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
    }
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (location.pathname !== '/documents') {
      setSearch('');
    }
  }, [location.pathname]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/login');
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const term = search.trim();

    if (!term) {
      navigate('/documents');
      return;
    }

    navigate(`/documents?search=${encodeURIComponent(term)}`);
  };

  const toggleNotifications = async () => {
    const next = !notificationsOpen;
    setNotificationsOpen(next);
    if (next) {
      await loadNotifications();
    }
  };

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      const updated = await notificationService.markAsRead(notificationId);
      setNotifications((prev) => prev.map((item) => (item.id === notificationId ? updated : item)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {
      toast.error('Erreur lors du marquage de la notification');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      const updated = await notificationService.markAllAsRead();
      if (updated > 0) {
        setNotifications((prev) => prev.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
        setUnreadCount(0);
      }
      toast.success('Notifications marquees comme lues');
    } catch {
      toast.error('Erreur lors du marquage global');
    }
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase()
    : '??';

  const left = sidebarOpen ? 'left-[var(--sidebar-w)]' : 'left-[var(--sidebar-collapsed)]';

  const unreadNotifications = useMemo(
    () => notifications.filter((item) => !item.readAt).length,
    [notifications]
  );

  return (
    <header
      className={cn(
        'fixed top-0 right-0 z-20 flex h-16 items-center justify-between px-4 sm:px-6 transition-[left] duration-300',
        left
      )}
      style={{
        background: 'rgba(6,13,31,0.88)',
        backdropFilter: 'blur(16px)',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
      }}
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <div className="hidden xl:flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-300">
          <ShieldCheck className="h-3.5 w-3.5 text-blue-400" />
          Espace documentaire securise
        </div>

        <form onSubmit={handleSearchSubmit} className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un document, une categorie, un mot-cle..."
            className="input h-10 pl-9 pr-3 text-sm"
          />
        </form>
      </div>

      <div className="ml-4 flex items-center gap-3">
        <div ref={notificationsRef} className="relative">
          <button
            onClick={() => void toggleNotifications()}
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border transition-colors hover:bg-white/[0.08]"
            style={{ background: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.08)' }}
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4 text-slate-300" />
            {unreadCount > 0 && (
              <>
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-blue-500 ring-2 ring-navy-950" />
                <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              </>
            )}
          </button>

          {notificationsOpen && (
            <div
              className="absolute right-0 top-full mt-2 w-[360px] overflow-hidden rounded-xl border shadow-card animate-fade-in"
              style={{ background: '#0f2048', borderColor: 'rgba(255,255,255,0.10)' }}
            >
              <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <div>
                  <p className="text-sm font-semibold text-white">Notifications</p>
                  <p className="text-xs text-slate-400">{unreadCount} non lue(s)</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleMarkAllAsRead()}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Tout lire
                </button>
              </div>

              <div className="max-h-[420px] overflow-y-auto">
                {isLoadingNotifications ? (
                  <div className="px-4 py-6 text-center text-sm text-slate-500">Chargement...</div>
                ) : notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-sm text-slate-500">Aucune notification</div>
                ) : (
                  notifications.map((notification) => (
                    <div
                      key={notification.id}
                      className={cn(
                        'px-4 py-3 transition-colors',
                        !notification.readAt ? 'bg-white/[0.03]' : 'bg-transparent'
                      )}
                      style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex items-center gap-2">
                            <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold', NOTIFICATION_STYLES[notification.type] ?? 'bg-slate-500/10 text-slate-300')}>
                              {notification.type}
                            </span>
                            {!notification.readAt && <span className="h-2 w-2 rounded-full bg-blue-500" />}
                          </div>
                          <p className="text-sm font-medium text-white">{notification.title}</p>
                          {notification.message && (
                            <p className="mt-1 text-xs text-slate-400">{notification.message}</p>
                          )}
                          <p className="mt-2 text-[11px] text-slate-500">{formatRelativeDate(notification.createdAt)}</p>
                        </div>

                        {!notification.readAt && (
                          <button
                            type="button"
                            onClick={() => void handleMarkAsRead(notification.id)}
                            className="text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
                          >
                            Lire
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between px-4 py-3" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(false);
                    navigate('/notifications');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 transition-colors hover:text-blue-300"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Voir les notifications
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(false);
                    navigate('/activity');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 transition-colors hover:text-emerald-300"
                >
                  <Activity className="h-3.5 w-3.5" />
                  Voir l'activite
                </button>
              </div>

              {notifications.length > 0 && unreadNotifications > 0 && (
                <div className="px-4 py-2 text-[11px] text-slate-500">
                  Les notifications lues restent visibles pour suivi.
                </div>
              )}
            </div>
          )}
        </div>

        <div ref={menuRef} className="relative">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors hover:bg-white/[0.08]"
            style={{ background: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.08)' }}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white"
              style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)' }}
            >
              {initials}
            </div>

            <div className="hidden sm:block text-left">
              <p className="text-xs font-semibold leading-tight text-white">
                {user?.firstName} {user?.lastName}
              </p>
              <p className="text-[10px] text-blue-400">
                {user?.role ? ROLE_LABELS[user.role] : ''}
              </p>
            </div>

            <ChevronDown className={cn('h-3.5 w-3.5 text-slate-400 transition-transform', menuOpen && 'rotate-180')} />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-xl border shadow-card animate-fade-in"
              style={{ background: '#0f2048', borderColor: 'rgba(255,255,255,0.10)' }}
              role="menu"
            >
              <div className="px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                <p className="text-sm font-semibold text-white">
                  {user?.firstName} {user?.lastName}
                </p>
                <p className="truncate text-xs text-slate-400">{user?.email}</p>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/settings');
                  }}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
                  role="menuitem"
                >
                  <Settings className="h-4 w-4" />
                  Parametres
                </button>

                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 px-4 py-2.5 text-sm text-rose-400 transition-colors hover:bg-rose-500/10"
                  role="menuitem"
                >
                  <LogOut className="h-4 w-4" />
                  Deconnexion
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
