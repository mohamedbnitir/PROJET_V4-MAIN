import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Eye, Download, Lock, ArrowUpDown } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { fr } from 'date-fns/locale';

import { Spinner } from '@/components/common/Spinner';
import type { Document } from '@/types/document.types';
import { cn } from '@/utils/helpers';
import { CATEGORY_LABELS, CONFIDENTIALITY_LABELS } from '@/utils/constants';
import {
  getAIDocumentState,
  getAIDocumentStateLabel,
  getWorkflowAIDocumentState,
  getWorkflowAIDocumentStateLabel,
} from '@/utils/documentAI';

const STATUS_BADGE: Record<string, string> = {
  APPROUVE: 'badge-green',
  EN_ATTENTE: 'badge-amber',
  REJETE: 'badge-red',
  BROUILLON: 'badge-gray',
  ARCHIVE: 'badge-purple',
  EN_REVISION: 'badge-cyan',
};

const STATUS_LABEL: Record<string, string> = {
  APPROUVE: 'Approuve',
  EN_ATTENTE: 'En attente',
  REJETE: 'Rejete',
  BROUILLON: 'Brouillon',
  ARCHIVE: 'Archive',
  EN_REVISION: 'En revision',
};

const CONF_BADGE: Record<string, string> = {
  PUBLIC: 'badge-green',
  INTERNE: 'badge-blue',
  CONFIDENTIEL: 'badge-amber',
  SECRET: 'badge-red',
};

type Props = {
  documents: Document[];
  isLoading: boolean;
  onDownload?: (id: string) => void;
  emptyMessage?: string;
  renderActions?: (doc: Document) => React.ReactNode;
};

function safeRelativeDate(iso: string): string {
  try {
    return formatDistanceToNow(new Date(iso), { addSuffix: true, locale: fr });
  } catch {
    return '-';
  }
}

export function DocumentTable({
  documents,
  isLoading,
  onDownload,
  emptyMessage = 'Aucun document trouve',
  renderActions,
}: Props) {
  const navigate = useNavigate();
  const hasDownload = useMemo(() => typeof onDownload === 'function', [onDownload]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner size="md" className="text-blue-400" />
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-20">
        <div
          className="flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{ background: 'rgba(37,99,235,0.10)' }}
        >
          <FileText className="h-7 w-7 text-slate-600" />
        </div>
        <p className="text-sm text-slate-500">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <table className="table-base" role="table" aria-label="Table des documents">
      <thead>
        <tr>
          <th>
            <span className="flex items-center gap-1.5">
              Titre <ArrowUpDown className="h-3 w-3 opacity-40" />
            </span>
          </th>
          <th>Categorie</th>
          <th>Confidentialite</th>
          <th>Version</th>
          <th>Statut</th>
          <th>IA</th>
          <th>Date</th>
          <th className="text-right">Actions</th>
        </tr>
      </thead>

      <tbody>
        {documents.map((doc) => (
          (() => {
            const aiState = getAIDocumentState(doc);
            const aiStateLabel = getAIDocumentStateLabel(doc);
            const workflowAIState = getWorkflowAIDocumentState(doc);
            const workflowAIStateLabel = getWorkflowAIDocumentStateLabel(doc);

            return (
              <tr
                key={doc.id}
                onClick={() => navigate(`/documents/${doc.id}`)}
                className="group"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') navigate(`/documents/${doc.id}`);
                }}
              >
                <td>
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ background: 'rgba(37,99,235,0.12)' }}
                    >
                      <FileText className="h-4 w-4 text-blue-400" />
                    </div>
                    <span className="max-w-[260px] truncate font-medium text-white transition-colors group-hover:text-blue-300">
                      {doc.title}
                    </span>
                  </div>
                </td>

                <td>
                  <span className="badge-gray">{CATEGORY_LABELS[doc.category] ?? doc.category}</span>
                </td>

                <td>
                  <span className={cn(CONF_BADGE[doc.confidentialityLevel] ?? 'badge-gray', 'flex items-center gap-1')}>
                    <Lock className="h-3 w-3" />
                    {CONFIDENTIALITY_LABELS[doc.confidentialityLevel] ?? doc.confidentialityLevel}
                  </span>
                </td>

                <td>
                  <span className="font-mono text-xs text-slate-400">v{doc.currentVersion ?? 1}</span>
                </td>

                <td>
                  <span className={STATUS_BADGE[doc.status] ?? 'badge-gray'}>
                    {STATUS_LABEL[doc.status] ?? doc.status}
                  </span>
                </td>

                <td>
                  {doc.aiCategory || doc.aiSummary ? (
                    <div className="max-w-[220px]">
                      <span
                        className={cn(
                          'rounded-full px-2 py-1 text-[11px] font-semibold',
                          aiState === 'applied' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25',
                          aiState === 'review' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                          aiState === 'enriched' && 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/25'
                        )}
                      >
                        {aiStateLabel}
                      </span>
                      {workflowAIState !== 'none' && (
                        <div className="mt-2">
                          <span
                            className={cn(
                              'rounded-full px-2 py-1 text-[11px] font-semibold',
                              workflowAIState === 'review' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                              workflowAIState === 'ready' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                            )}
                          >
                            {workflowAIStateLabel}
                          </span>
                        </div>
                      )}
                      {doc.aiCategory && <p className="mt-2 text-xs font-medium text-cyan-200">{doc.aiCategory}</p>}
                      {doc.aiSummary && <p className="mt-1 line-clamp-2 text-xs text-slate-400">{doc.aiSummary}</p>}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-600">-</span>
                  )}
                </td>

                <td>
                  <span className="text-xs text-slate-500">{safeRelativeDate(doc.createdAt)}</span>
                </td>

                <td>
                  <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => navigate(`/documents/${doc.id}`)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-blue-500/10 hover:text-blue-400"
                      title="Voir"
                      aria-label="Voir"
                    >
                      <Eye className="h-4 w-4" />
                    </button>

                    {hasDownload && (
                      <button
                        onClick={() => onDownload?.(doc.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-emerald-500/10 hover:text-emerald-400"
                        title="Telecharger"
                        aria-label="Telecharger"
                      >
                        <Download className="h-4 w-4" />
                      </button>
                    )}

                    {renderActions?.(doc)}
                  </div>
                </td>
              </tr>
            );
          })()
        ))}
      </tbody>
    </table>
  );
}
