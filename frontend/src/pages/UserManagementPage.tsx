import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Users, Plus, Edit, Trash2, PauseCircle, PlayCircle, Copy, Shield } from 'lucide-react';
import toast from 'react-hot-toast';

import { Table, type Column } from '@/components/common/Table';
import { Badge } from '@/components/common/Badge';
import { Modal } from '@/components/common/Modal';
import { Pagination } from '@/components/common/Pagination';
import { SearchBar } from '@/components/common/SearchBar';
import { reportService } from '@/services/reportService';
import { ROLE_LABELS } from '@/utils/constants';
import { formatDate } from '@/utils/formatters';
import { validateEmail, validatePassword } from '@/utils/validators';
import type { User, UserFilters, UserMfaSetup } from '@/types/user.types';
import type { UserRole, UserStatus } from '@/types/auth.types';

function parseUserFiltersFromParams(searchParams: URLSearchParams): UserFilters {
  const pageParam = Number(searchParams.get('page') ?? '1');
  const search = searchParams.get('search')?.trim() || undefined;
  const role = (searchParams.get('role') as UserRole | null) ?? undefined;
  const status = (searchParams.get('status') as UserStatus | null) ?? undefined;

  return {
    page: Number.isFinite(pageParam) && pageParam > 0 ? pageParam : 1,
    limit: 20,
    search,
    role,
    status,
  };
}

export function UserManagementPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [users, setUsers] = useState<User[]>([]);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState<UserFilters>(() => parseUserFiltersFromParams(searchParams));
  const [isLoading, setIsLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(searchParams.get('action') === 'create');
  const [editUser, setEditUser] = useState<User | null>(null);
  const [deleteUser, setDeleteUser] = useState<User | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await reportService.getUsers(filters);
      setUsers(res.data);
      setTotal(res.total);
    } finally {
      setIsLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const nextFilters = parseUserFiltersFromParams(searchParams);
    setFilters((current) => {
      if (
        current.page === nextFilters.page &&
        current.limit === nextFilters.limit &&
        current.search === nextFilters.search &&
        current.role === nextFilters.role &&
        current.status === nextFilters.status
      ) {
        return current;
      }

      return nextFilters;
    });
    setCreateOpen(searchParams.get('action') === 'create');
  }, [searchParams]);

  useEffect(() => {
    const nextParams = new URLSearchParams();

    if (filters.search) {
      nextParams.set('search', filters.search);
    }

    if (filters.role) {
      nextParams.set('role', filters.role);
    }

    if (filters.status) {
      nextParams.set('status', filters.status);
    }

    if ((filters.page ?? 1) > 1) {
      nextParams.set('page', String(filters.page));
    }

    if (createOpen) {
      nextParams.set('action', 'create');
    }

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [createOpen, searchParams, setSearchParams]);

  const handleCreate = async (data: { email: string; password: string; role: string; firstName?: string; lastName?: string }) => {
    try {
      await reportService.createUser(data);
      toast.success('Utilisateur cree');
      setCreateOpen(false);
      void load();
    } catch {
      toast.error('Erreur lors de la creation');
    }
  };

  const handleUpdate = async (id: string, data: Record<string, unknown>) => {
    try {
      await reportService.updateUser(id, data);
      toast.success('Utilisateur mis a jour');
      setEditUser(null);
      void load();
    } catch {
      toast.error('Erreur lors de la mise a jour');
    }
  };

  const handleDelete = async () => {
    if (!deleteUser) return;
    try {
      await reportService.deleteUser(deleteUser.id);
      toast.success('Utilisateur supprime');
      setDeleteUser(null);
      void load();
    } catch {
      toast.error('Erreur lors de la suppression');
    }
  };

  const handleSuspend = async (user: User) => {
    try {
      await reportService.suspendUser(user.id);
      toast.success('Utilisateur suspendu');
      void load();
    } catch {
      toast.error('Erreur lors de la suspension');
    }
  };

  const handleActivate = async (user: User) => {
    try {
      await reportService.activateUser(user.id);
      toast.success('Utilisateur active');
      void load();
    } catch {
      toast.error("Erreur lors de l'activation");
    }
  };

  const visibleCounts = users.reduce(
    (acc, user) => {
      if (user.mfaEnabled) {
        acc.mfaEnabled += 1;
      } else {
        acc.mfaDisabled += 1;
      }

      if (user.status === 'ACTIVE') acc.active += 1;
      if (user.status === 'SUSPENDED') acc.suspended += 1;
      if (user.status === 'PENDING') acc.pending += 1;

      return acc;
    },
    {
      active: 0,
      suspended: 0,
      pending: 0,
      mfaEnabled: 0,
      mfaDisabled: 0,
    }
  );
  const roleBreakdown = users.reduce<Record<string, number>>((acc, user) => {
    acc[user.role] = (acc[user.role] ?? 0) + 1;
    return acc;
  }, {});
  const statusBreakdown = users.reduce<Record<string, number>>((acc, user) => {
    acc[user.status] = (acc[user.status] ?? 0) + 1;
    return acc;
  }, {});
  const dominantRoleEntry = Object.entries(roleBreakdown).sort((a, b) => b[1] - a[1])[0] ?? null;
  const dominantStatusEntry = Object.entries(statusBreakdown).sort((a, b) => b[1] - a[1])[0] ?? null;
  const visibleMfaCoverage = users.length > 0 ? Math.round((visibleCounts.mfaEnabled / users.length) * 100) : 0;
  const hasActiveFilters = Boolean(filters.search || filters.role || filters.status || (filters.page ?? 1) > 1);
  const activeFilterChips = [
    filters.search
      ? {
          key: 'search',
          label: `Recherche: "${filters.search}"`,
          clear: () => setFilters((current) => ({ ...current, search: undefined, page: 1 })),
        }
      : null,
    filters.role
      ? {
          key: 'role',
          label: `Role: ${ROLE_LABELS[filters.role] ?? filters.role}`,
          clear: () => setFilters((current) => ({ ...current, role: undefined, page: 1 })),
        }
      : null,
    filters.status
      ? {
          key: 'status',
          label: `Statut: ${filters.status}`,
          clear: () => setFilters((current) => ({ ...current, status: undefined, page: 1 })),
        }
      : null,
  ].filter(
    (chip): chip is { key: string; label: string; clear: () => void } => Boolean(chip)
  );

  const resetAllFilters = () => {
    setFilters({
      page: 1,
      limit: 20,
      search: undefined,
      role: undefined,
      status: undefined,
    });
  };
  const quickViews = [
    {
      key: 'all',
      label: 'Tous',
      helper: `${total.toLocaleString('fr-FR')} compte(s)`,
      active: !filters.status && !filters.role && !filters.search,
      onClick: resetAllFilters,
    },
    {
      key: 'active',
      label: 'Actifs',
      helper: `${visibleCounts.active.toLocaleString('fr-FR')} visible(s)`,
      active: filters.status === 'ACTIVE',
      onClick: () => setFilters((current) => ({ ...current, status: 'ACTIVE', page: 1 })),
    },
    {
      key: 'suspended',
      label: 'Suspendus',
      helper: `${visibleCounts.suspended.toLocaleString('fr-FR')} visible(s)`,
      active: filters.status === 'SUSPENDED',
      onClick: () => setFilters((current) => ({ ...current, status: 'SUSPENDED', page: 1 })),
    },
    {
      key: 'pending',
      label: 'En attente',
      helper: `${visibleCounts.pending.toLocaleString('fr-FR')} visible(s)`,
      active: filters.status === 'PENDING',
      onClick: () => setFilters((current) => ({ ...current, status: 'PENDING', page: 1 })),
    },
    {
      key: 'no-role-filter',
      label: 'Tous les roles',
      helper: filters.role ? `Filtre actuel: ${ROLE_LABELS[filters.role] ?? filters.role}` : 'Aucun filtre role',
      active: !filters.role,
      onClick: () => setFilters((current) => ({ ...current, role: undefined, page: 1 })),
    },
  ];
  const handleCopyCurrentViewLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien de la vue copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleCopyCurrentSummary = async () => {
    const lines = [
      'Vue administration utilisateurs',
      `Perimetre visible: ${users.length.toLocaleString('fr-FR')} compte(s)`,
      `Total: ${total.toLocaleString('fr-FR')} compte(s)`,
      filters.search ? `Recherche: ${filters.search}` : null,
      filters.role ? `Role: ${ROLE_LABELS[filters.role] ?? filters.role}` : null,
      filters.status ? `Statut: ${filters.status}` : null,
      `Actifs: ${visibleCounts.active.toLocaleString('fr-FR')}`,
      `Suspendus: ${visibleCounts.suspended.toLocaleString('fr-FR')}`,
      `En attente: ${visibleCounts.pending.toLocaleString('fr-FR')}`,
      `MFA active: ${visibleCounts.mfaEnabled.toLocaleString('fr-FR')}`,
      `Lien: ${window.location.href}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Resume de la vue copie');
    } catch {
      toast.error('Impossible de copier le resume');
    }
  };

  const handleExportVisibleCsv = () => {
    if (users.length === 0) {
      toast.error('Aucun utilisateur a exporter');
      return;
    }

    const rows = users.map((user) => [
      user.firstName ?? '',
      user.lastName ?? '',
      user.email,
      ROLE_LABELS[user.role] ?? user.role,
      user.status,
      user.mfaEnabled ? 'Oui' : 'Non',
      formatDate(user.createdAt),
    ]);

    const csv = [
      ['Prenom', 'Nom', 'Email', 'Role', 'Statut', 'MFA', 'Inscription'],
      ...rows,
    ]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `utilisateurs-${stamp}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Export CSV genere');
  };

  const handleExportVisibleJson = () => {
    if (users.length === 0) {
      toast.error('Aucun utilisateur a exporter');
      return;
    }

    const payload = {
      generatedAt: new Date().toISOString(),
      total,
      visible: users.length,
      filters: {
        search: filters.search ?? null,
        role: filters.role ?? null,
        status: filters.status ?? null,
        page: filters.page ?? 1,
      },
      users: users.map((user) => ({
        id: user.id,
        firstName: user.firstName ?? null,
        lastName: user.lastName ?? null,
        email: user.email,
        role: user.role,
        status: user.status,
        mfaEnabled: user.mfaEnabled,
        createdAt: user.createdAt,
      })),
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `utilisateurs-${stamp}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success('Export JSON genere');
  };

  const handleCopyVisibleEmails = async () => {
    if (users.length === 0) {
      toast.error('Aucun email a copier');
      return;
    }

    try {
      await navigator.clipboard.writeText(users.map((user) => user.email).join('\n'));
      toast.success('Emails copies');
    } catch {
      toast.error('Impossible de copier les emails');
    }
  };

  const columns: Column<User>[] = [
    {
      key: 'user',
      header: 'Utilisateur',
      render: (u) => (
        <div>
          <p className="text-sm font-medium text-white">
            {u.firstName || u.lastName ? `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() : u.email.split('@')[0]}
          </p>
          <p className="text-xs text-slate-500">{u.email}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (u) => <Badge variant="info">{ROLE_LABELS[u.role]}</Badge>,
    },
    {
      key: 'status',
      header: 'Statut',
      render: (u) => (
        <Badge variant={u.status === 'ACTIVE' ? 'success' : u.status === 'SUSPENDED' ? 'danger' : 'warning'}>
          {u.status}
        </Badge>
      ),
    },
    {
      key: 'mfa',
      header: 'MFA',
      render: (u) => <Badge variant={u.mfaEnabled ? 'success' : 'default'}>{u.mfaEnabled ? 'Active' : 'Desactive'}</Badge>,
    },
    {
      key: 'created',
      header: 'Inscription',
      render: (u) => <span className="text-xs text-slate-500">{formatDate(u.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: '',
      className: 'w-24',
      render: (u) => (
        <div className="flex gap-1">
          {u.status === 'SUSPENDED' ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                void handleActivate(u);
              }}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-emerald-500/10 hover:text-emerald-400"
              title="Activer"
            >
              <PlayCircle className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={(e) => {
                e.stopPropagation();
                void handleSuspend(u);
              }}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-amber-500/10 hover:text-amber-400"
              title="Suspendre"
            >
              <PauseCircle className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={(e) => {
              e.stopPropagation();
              setEditUser(u);
            }}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-blue-500/10 hover:text-blue-400"
          >
            <Edit className="h-4 w-4" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setDeleteUser(u);
            }}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-rose-500/10 hover:text-rose-400"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(139,92,246,0.15)' }}
            >
              <Users className="h-4.5 w-4.5 text-violet-400" />
            </div>
            Gestion des utilisateurs
          </h1>
          <p className="page-sub mt-1">{total} utilisateur(s)</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="btn-primary self-start">
          <Plus className="h-4 w-4" /> Nouvel utilisateur
        </button>
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-[200px] flex-1">
          <SearchBar
            placeholder="Rechercher..."
            defaultValue={filters.search ?? ''}
            onSearch={(searchTerm) => setFilters({ ...filters, search: searchTerm || undefined, page: 1 })}
          />
        </div>
        <select
          className="select w-44"
          value={filters.role ?? ''}
          onChange={(e) => setFilters({ ...filters, role: (e.target.value as UserRole) || undefined, page: 1 })}
        >
          <option value="">Tous les roles</option>
          {Object.entries(ROLE_LABELS).map(([key, value]) => (
            <option key={key} value={key}>
              {value}
            </option>
          ))}
        </select>
        <select
          className="select w-44"
          value={filters.status ?? ''}
          onChange={(e) => setFilters({ ...filters, status: (e.target.value as UserStatus) || undefined, page: 1 })}
        >
          <option value="">Tous les statuts</option>
          <option value="ACTIVE">Actif</option>
          <option value="INACTIVE">Inactif</option>
          <option value="SUSPENDED">Suspendu</option>
          <option value="PENDING">En attente</option>
        </select>
        {hasActiveFilters && (
          <button type="button" onClick={resetAllFilters} className="btn-secondary">
            Reinitialiser
          </button>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        {quickViews.map((view) => (
          <button
            key={view.key}
            type="button"
            onClick={view.onClick}
            className={[
              'rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5',
              view.active
                ? 'border-blue-500/30 bg-blue-500/[0.08]'
                : 'border-white/8 bg-white/[0.03] hover:border-blue-500/20 hover:bg-white/[0.05]',
            ].join(' ')}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{view.label}</p>
            <p className="mt-2 text-sm font-semibold text-white">{view.helper}</p>
          </button>
        ))}
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-4">
        <button type="button" onClick={() => void handleCopyCurrentViewLink()} className="btn-secondary">
          Copier le lien
        </button>
        <button type="button" onClick={() => void handleCopyCurrentSummary()} className="btn-secondary">
          Copier le resume
        </button>
        <button type="button" onClick={() => void handleCopyVisibleEmails()} className="btn-secondary" disabled={users.length === 0}>
          Copier les emails
        </button>
        <button type="button" onClick={handleExportVisibleCsv} className="btn-secondary" disabled={users.length === 0}>
          Export CSV
        </button>
        <button type="button" onClick={handleExportVisibleJson} className="btn-secondary" disabled={users.length === 0}>
          Export JSON
        </button>
        <span className="ml-auto text-xs text-slate-500">
          {users.length.toLocaleString('fr-FR')} compte(s) visibles dans le perimetre courant
        </span>
      </div>

      <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Apercu export</p>
        <p className="mt-2 text-sm font-semibold text-white">
          Les exports reprennent exactement le perimetre visible avec les filtres actifs.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Champs inclus: identite, email, role, statut, MFA et date d inscription.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Utilisateurs visibles</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{users.length.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">sur {total.toLocaleString('fr-FR')} compte(s) dans le perimetre courant</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actifs</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{visibleCounts.active.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">Comptes actifs sur la page courante</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Suspendus</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{visibleCounts.suspended.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">Comptes limites ou bloques</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">En attente</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{visibleCounts.pending.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">Comptes a finaliser</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">MFA active</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{visibleCounts.mfaEnabled.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            {visibleCounts.mfaDisabled.toLocaleString('fr-FR')} compte(s) encore a renforcer
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() =>
            dominantRoleEntry &&
            setFilters((current) => ({ ...current, role: dominantRoleEntry[0] as UserRole, page: 1 }))
          }
          disabled={!dominantRoleEntry}
          className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05] disabled:cursor-default disabled:hover:translate-y-0"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Role dominant</p>
          <p className="mt-2 text-lg font-bold text-white">
            {dominantRoleEntry ? ROLE_LABELS[dominantRoleEntry[0] as UserRole] ?? dominantRoleEntry[0] : 'Aucun'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {dominantRoleEntry ? `${dominantRoleEntry[1].toLocaleString('fr-FR')} compte(s) visibles` : 'Aucune donnee sur le perimetre courant'}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            dominantStatusEntry &&
            setFilters((current) => ({ ...current, status: dominantStatusEntry[0] as UserStatus, page: 1 }))
          }
          disabled={!dominantStatusEntry}
          className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05] disabled:cursor-default disabled:hover:translate-y-0"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Statut dominant</p>
          <p className="mt-2 text-lg font-bold text-white">{dominantStatusEntry ? dominantStatusEntry[0] : 'Aucun'}</p>
          <p className="mt-1 text-xs text-slate-500">
            {dominantStatusEntry ? `${dominantStatusEntry[1].toLocaleString('fr-FR')} compte(s) visibles` : 'Aucune donnee sur le perimetre courant'}
          </p>
        </button>

        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Couverture MFA visible</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{visibleMfaCoverage}%</p>
          <p className="mt-1 text-xs text-slate-500">
            {visibleCounts.mfaEnabled.toLocaleString('fr-FR')} compte(s) proteges sur {users.length.toLocaleString('fr-FR')} visible(s)
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/8">
            <div className="h-full rounded-full bg-emerald-500/70" style={{ width: `${Math.min(visibleMfaCoverage, 100)}%` }} />
          </div>
        </div>

        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Comptes a renforcer</p>
          <p className="mt-2 text-2xl font-extrabold text-white">{visibleCounts.mfaDisabled.toLocaleString('fr-FR')}</p>
          <p className="mt-1 text-xs text-slate-500">
            {users.length > 0 ? `${Math.round((visibleCounts.mfaDisabled / users.length) * 100)}% du perimetre visible sans MFA actif` : 'Aucun compte visible'}
          </p>
        </div>
      </div>

      {activeFilterChips.length > 0 && (
        <div className="card flex flex-wrap items-center gap-2 p-4">
          <p className="mr-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Filtres actifs</p>
          {activeFilterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.clear}
              className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300 transition-colors hover:bg-white/[0.08] hover:text-white"
            >
              {chip.label}
            </button>
          ))}
        </div>
      )}

      <Table columns={columns} data={users} isLoading={isLoading} rowKey={(u) => u.id} emptyMessage="Aucun utilisateur" />

      <div className="flex justify-center">
        <Pagination page={filters.page ?? 1} total={total} limit={filters.limit ?? 20} onPageChange={(page) => setFilters({ ...filters, page })} />
      </div>

      <UserFormModal open={createOpen} onClose={() => setCreateOpen(false)} onSubmit={handleCreate} title="Nouvel utilisateur" />

      {editUser && (
        <EditUserModal
          user={editUser}
          open
          onClose={() => setEditUser(null)}
          onSubmit={(data) => handleUpdate(editUser.id, data)}
          onRefresh={() => void load()}
        />
      )}

      <Modal open={!!deleteUser} onClose={() => setDeleteUser(null)} title="Confirmer la suppression">
        <p className="mb-5 text-sm text-slate-400">
          Supprimer l'utilisateur <strong className="text-white">{deleteUser?.email}</strong> ? Cette action est irreversible.
        </p>
        <div className="flex justify-end gap-2">
          <button className="btn-secondary rounded-lg px-3 py-1.5 text-xs" onClick={() => setDeleteUser(null)}>
            Annuler
          </button>
          <button className="btn-danger rounded-lg px-3 py-1.5 text-xs" onClick={handleDelete}>
            Supprimer
          </button>
        </div>
      </Modal>
    </div>
  );
}

function UserFormModal({
  open,
  onClose,
  onSubmit,
  title,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  onSubmit: (data: { email: string; password: string; role: string; firstName?: string; lastName?: string }) => Promise<void>;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('CADRE');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setError('');
    const emailErr = validateEmail(email);
    if (emailErr) {
      setError(emailErr);
      return;
    }
    const pwErr = validatePassword(password);
    if (pwErr) {
      setError(pwErr);
      return;
    }

    setLoading(true);
    try {
      await onSubmit({ email, password, role, firstName: firstName || undefined, lastName: lastName || undefined });
      setEmail('');
      setPassword('');
      setRole('CONSULTANT');
      setFirstName('');
      setLastName('');
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        {error && <p className="alert-error">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label">Prenom</label><input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></div>
          <div><label className="label">Nom</label><input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} /></div>
        </div>
        <div><label className="label">Email *</label><input type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div><label className="label">Mot de passe *</label><input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <div>
          <label className="label">Role *</label>
          <select className="select" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
            {(['CADRE', 'INSPECTEUR', 'RH', 'COMPTABLE', 'CONSULTANT'] as UserRole[]).map((value) => (
              <option key={value} value={value}>{ROLE_LABELS[value]}</option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary rounded-lg px-3 py-1.5 text-xs" onClick={onClose}>Annuler</button>
          <button className="btn-primary rounded-lg px-3 py-1.5 text-xs" disabled={loading} onClick={handleSubmit}>
            {loading ? 'Creation...' : 'Creer'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function EditUserModal({ user, open, onClose, onSubmit, onRefresh }: {
  user: User;
  open: boolean;
  onClose: () => void;
  onSubmit: (data: Record<string, unknown>) => Promise<void>;
  onRefresh: () => void;
}) {
  const [role, setRole] = useState(user.role);
  const [status, setStatus] = useState<UserStatus>(user.status);
  const [firstName, setFirstName] = useState(user.firstName ?? '');
  const [lastName, setLastName] = useState(user.lastName ?? '');
  const [mfaEnabled, setMfaEnabled] = useState(user.mfaEnabled);
  const [loading, setLoading] = useState(false);
  const [mfaLoading, setMfaLoading] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<UserMfaSetup | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setRole(user.role);
    setStatus(user.status);
    setFirstName(user.firstName ?? '');
    setLastName(user.lastName ?? '');
    setMfaEnabled(user.mfaEnabled);
    setMfaSetup(null);
    setError('');
  }, [user]);

  const handleCopyText = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(successMessage);
    } catch {
      toast.error('Impossible de copier');
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError('');
    try {
      await onSubmit({ role, status, firstName: firstName || null, lastName: lastName || null, mfaEnabled });
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupMFA = async () => {
    setMfaLoading(true);
    setError('');
    try {
      const setup = await reportService.setupUserMFA(user.id);
      setMfaSetup(setup);
      setMfaEnabled(true);
      onRefresh();
      toast.success('MFA activee et secret genere');
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ?? (err as { message?: string })?.message ?? 'Erreur');
      toast.error("Impossible d'activer la MFA");
    } finally {
      setMfaLoading(false);
    }
  };

  const handleDisableMFA = async () => {
    setMfaLoading(true);
    setError('');
    try {
      await reportService.disableUserMFA(user.id);
      setMfaSetup(null);
      setMfaEnabled(false);
      onRefresh();
      toast.success('MFA desactivee');
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ?? (err as { message?: string })?.message ?? 'Erreur');
      toast.error('Impossible de desactiver la MFA');
    } finally {
      setMfaLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Modifier ${user.email}`} maxWidth="max-w-3xl">
      <div className="space-y-5">
        {error && <p className="alert-error">{error}</p>}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr),320px]">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label">Prenom</label><input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} /></div>
              <div><label className="label">Nom</label><input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} /></div>
            </div>
            <div>
              <label className="label">Role</label>
              <select className="select" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                {Object.entries(ROLE_LABELS).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Statut</label>
              <select className="select" value={status} onChange={(e) => setStatus(e.target.value as UserStatus)}>
                <option value="ACTIVE">Actif</option>
                <option value="INACTIVE">Inactif</option>
                <option value="SUSPENDED">Suspendu</option>
                <option value="PENDING">En attente</option>
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-blue-500/10 p-2 text-blue-300">
                <Shield className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">MFA</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {mfaEnabled ? 'Protection active' : 'Protection inactive'}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {mfaEnabled
                    ? 'La MFA est deja configuree pour ce compte. Vous pouvez la reinitialiser ou la desactiver.'
                    : 'Activez la MFA pour generer un secret TOTP a remettre a l utilisateur.'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              {!mfaEnabled ? (
                <button type="button" onClick={handleSetupMFA} disabled={mfaLoading} className="btn-secondary">
                  {mfaLoading ? 'Activation...' : 'Activer la MFA'}
                </button>
              ) : (
                <button type="button" onClick={handleDisableMFA} disabled={mfaLoading} className="btn-secondary">
                  {mfaLoading ? 'Desactivation...' : 'Desactiver la MFA'}
                </button>
              )}
            </div>

            {mfaSetup && (
              <div className="mt-4 space-y-3 rounded-xl border border-white/8 bg-white/[0.02] p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Secret TOTP</p>
                  <p className="mt-2 break-all text-sm font-medium text-white">{mfaSetup.secret}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void handleCopyText(mfaSetup.secret, 'Secret MFA copie')} className="btn-ghost h-8 px-3 text-xs">
                    <Copy className="h-3.5 w-3.5" /> Copier le secret
                  </button>
                  <button type="button" onClick={() => void handleCopyText(mfaSetup.otpauthUrl, 'Lien TOTP copie')} className="btn-ghost h-8 px-3 text-xs">
                    <Copy className="h-3.5 w-3.5" /> Copier le lien TOTP
                  </button>
                </div>
                <p className="text-xs text-slate-400">
                  Le QR natif n est pas encore expose ici. En attendant, partagez le secret ou le lien TOTP avec l utilisateur pour finaliser son application MFA.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button className="btn-secondary rounded-lg px-3 py-1.5 text-xs" onClick={onClose}>Annuler</button>
          <button className="btn-primary rounded-lg px-3 py-1.5 text-xs" disabled={loading} onClick={handleSubmit}>
            {loading ? 'Enregistrement...' : 'Enregistrer'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
