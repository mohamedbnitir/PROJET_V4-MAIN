import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Copy, Download, RotateCcw, Shield, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { AuditFilters } from '@/components/audit/AuditFilters';
import { AuditLogTable } from '@/components/audit/AuditLogTable';
import { Pagination } from '@/components/common/Pagination';
import { useAudit } from '@/hooks/useAudit';
import { auditService } from '@/services/auditService';
import type { AuditFilters as AuditFiltersType } from '@/types/audit.types';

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

export function AuditLogsPage() {
  const { logs, total, isLoading, fetchLogs } = useAudit();
  const [searchParams, setSearchParams] = useSearchParams();
  const [isExporting, setIsExporting] = useState(false);

  const filters = useMemo<AuditFiltersType>(() => {
    const page = Number(searchParams.get('page') ?? '1');
    const limit = Number(searchParams.get('limit') ?? '25');
    const action = searchParams.get('action') ?? undefined;
    const dateFrom = searchParams.get('dateFrom') ?? undefined;
    const dateTo = searchParams.get('dateTo') ?? undefined;
    const successParam = searchParams.get('success');
    const success = successParam === 'true' ? true : successParam === 'false' ? false : undefined;

    return {
      page: Number.isFinite(page) && page > 0 ? page : 1,
      limit: Number.isFinite(limit) && limit > 0 ? limit : 25,
      action,
      dateFrom,
      dateTo,
      success,
    };
  }, [searchParams]);

  useEffect(() => {
    void fetchLogs(filters);
  }, [fetchLogs, filters]);

  const updateParams = (next: Partial<AuditFiltersType>) => {
    const nextParams = new URLSearchParams(searchParams);

    const merged: AuditFiltersType = {
      ...filters,
      ...next,
    };

    if (merged.page && merged.page > 1) nextParams.set('page', String(merged.page));
    else nextParams.delete('page');

    if (merged.limit && merged.limit !== 25) nextParams.set('limit', String(merged.limit));
    else nextParams.delete('limit');

    if (merged.action) nextParams.set('action', merged.action);
    else nextParams.delete('action');

    if (merged.dateFrom) nextParams.set('dateFrom', merged.dateFrom);
    else nextParams.delete('dateFrom');

    if (merged.dateTo) nextParams.set('dateTo', merged.dateTo);
    else nextParams.delete('dateTo');

    if (typeof merged.success === 'boolean') nextParams.set('success', String(merged.success));
    else nextParams.delete('success');

    setSearchParams(nextParams, { replace: true });
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const blob = await auditService.exportCsv(filters);
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'audit-logs.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Export CSV telecharge');
    } catch {
      toast.error("Erreur lors de l'export");
    } finally {
      setIsExporting(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Lien d'audit copie");
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleReset = () => {
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const visibleFailures = logs.filter((log) => !log.success).length;
  const visibleSuccesses = logs.filter((log) => log.success).length;
  const uniqueActions = new Set(logs.map((log) => log.action)).size;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: 'rgba(239,68,68,0.15)' }}
            >
              <Shield className="h-4.5 w-4.5 text-rose-400" />
            </div>
            Journal d'audit
          </h1>
          <p className="page-sub mt-1">Tracabilite complete des actions - {total.toLocaleString('fr-FR')} entrees</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-secondary self-start text-xs" onClick={handleExport} disabled={isExporting}>
            <Download className="h-3.5 w-3.5" /> {isExporting ? 'Export...' : 'Exporter CSV'}
          </button>
          <button className="btn-ghost self-start text-xs" onClick={handleCopyLink}>
            <Copy className="h-3.5 w-3.5" /> Copier le lien
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-4">
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Visible</p>
          <p className="mt-1 text-sm font-semibold text-white">{logs.length.toLocaleString('fr-FR')}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Succes</p>
          <p className="mt-1 text-sm font-semibold text-white">{visibleSuccesses.toLocaleString('fr-FR')}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Echecs</p>
          <p className="mt-1 text-sm font-semibold text-white">{visibleFailures.toLocaleString('fr-FR')}</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Actions distinctes</p>
          <p className="mt-1 text-sm font-semibold text-white">{uniqueActions.toLocaleString('fr-FR')}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture de la vue</p>
            <p className="mt-1 text-sm font-semibold text-white">
              {logs.length.toLocaleString('fr-FR')} entree(s) sur cette page d'audit.
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {filters.action
                ? `Focus sur l'action ${filters.action}.`
                : 'Vue globale de la trace d audit, avec filtres partageables.'}
            </p>
          </div>
          <button type="button" onClick={handleReset} className="btn-ghost h-9 px-3 text-xs">
            <RotateCcw className="h-4 w-4" />
            Reinitialiser
          </button>
        </div>

        {(filters.action || filters.dateFrom || filters.dateTo || typeof filters.success === 'boolean') && (
          <div className="mt-3 flex flex-wrap gap-2">
            {filters.action && <Chip label={`Action: ${filters.action}`} onClear={() => updateParams({ action: undefined, page: 1 })} />}
            {filters.dateFrom && <Chip label={`Du: ${filters.dateFrom}`} onClear={() => updateParams({ dateFrom: undefined, page: 1 })} />}
            {filters.dateTo && <Chip label={`Au: ${filters.dateTo}`} onClear={() => updateParams({ dateTo: undefined, page: 1 })} />}
            {typeof filters.success === 'boolean' && (
              <Chip
                label={`Statut: ${filters.success ? 'Succes' : 'Echec'}`}
                onClear={() => updateParams({ success: undefined, page: 1 })}
              />
            )}
          </div>
        )}
      </div>

      <AuditFilters
        value={{ action: filters.action, dateFrom: filters.dateFrom, dateTo: filters.dateTo, success: filters.success }}
        onApply={(value) => updateParams({ ...value, page: 1 })}
      />

      <div className="table-wrapper">
        <AuditLogTable logs={logs} isLoading={isLoading} />
      </div>

      {total > (filters.limit ?? 25) && (
        <div className="flex justify-center">
          <Pagination
            page={filters.page ?? 1}
            total={total}
            limit={filters.limit ?? 25}
            onPageChange={(page) => updateParams({ page })}
          />
        </div>
      )}
    </div>
  );
}
