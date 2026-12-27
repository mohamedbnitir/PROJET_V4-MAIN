import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Copy, GitBranch, MessageSquare, RotateCcw, Search, Sparkles, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { Spinner } from '@/components/common/Spinner';
import { usePermissions } from '@/hooks/usePermissions';
import { documentService } from '@/services/documentService';
import { workflowService } from '@/services/workflowService';
import { WORKFLOW_STATUS_LABELS, WORKFLOW_STEP_LABELS } from '@/utils/constants';
import { formatRelative } from '@/utils/formatters';
import { cn } from '@/utils/helpers';
import { getWorkflowAIDocumentState, getWorkflowAIDocumentStateLabel } from '@/utils/documentAI';
import type { Document } from '@/types/document.types';
import type { WorkflowComment, WorkflowInstance } from '@/types/workflow.types';

interface DocWithWorkflow {
  document: Document;
  workflow: WorkflowInstance | null;
  comments: WorkflowComment[];
}

type WorkflowBoardFilter = 'all' | 'ai-review' | 'ai-ready' | 'commented' | 'no-workflow';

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

export function WorkflowBoard() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { canUpload } = usePermissions();
  const [items, setItems] = useState<DocWithWorkflow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchValue, setSearchValue] = useState(searchParams.get('query') ?? '');
  const urlFilter = searchParams.get('filter');
  const activeFilter: WorkflowBoardFilter =
    urlFilter === 'ai-review' || urlFilter === 'ai-ready' || urlFilter === 'commented' || urlFilter === 'no-workflow'
      ? urlFilter
      : 'all';

  useEffect(() => {
    setSearchValue(searchParams.get('query') ?? '');
  }, [searchParams]);

  const load = async () => {
    setIsLoading(true);
    try {
      const { data: docs } = await documentService.list({ status: 'EN_ATTENTE', limit: 50 });
      const results: DocWithWorkflow[] = [];

      for (const doc of docs) {
        try {
          const workflow = await workflowService.getStatus(doc.id);
          const comments = await workflowService.listComments(doc.id).catch(() => []);
          results.push({ document: doc, workflow, comments });
        } catch {
          results.push({ document: doc, workflow: null, comments: [] });
        }
      }

      setItems(results);
    } catch {
      toast.error('Erreur lors du chargement des workflows');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateParams = (next: { filter?: WorkflowBoardFilter; query?: string }) => {
    const nextParams = new URLSearchParams(searchParams);

    if (next.filter && next.filter !== 'all') {
      nextParams.set('filter', next.filter);
    } else if (next.filter === 'all') {
      nextParams.delete('filter');
    }

    if (typeof next.query !== 'undefined') {
      const normalized = next.query.trim();
      if (normalized) nextParams.set('query', normalized);
      else nextParams.delete('query');
    }

    setSearchParams(nextParams, { replace: true });
  };

  const handleApprove = async (documentId: string) => {
    try {
      await workflowService.approve(documentId);
      toast.success('Document approuve');
      void load();
    } catch {
      toast.error("Erreur lors de l'approbation");
    }
  };

  const handleReject = async (documentId: string, reason: string) => {
    try {
      await workflowService.reject(documentId, reason);
      toast.success('Document rejete');
      void load();
    } catch {
      toast.error('Erreur lors du rejet');
    }
  };

  const summary = useMemo(() => {
    return {
      total: items.length,
      aiReview: items.filter((item) => getWorkflowAIDocumentState(item.document) === 'review').length,
      aiReady: items.filter((item) => getWorkflowAIDocumentState(item.document) === 'ready').length,
      commented: items.filter((item) => item.comments.length > 0).length,
      noWorkflow: items.filter((item) => !item.workflow).length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const workflowAIState = getWorkflowAIDocumentState(item.document);
      const matchesFilter =
        activeFilter === 'all'
          ? true
          : activeFilter === 'ai-review'
            ? workflowAIState === 'review'
            : activeFilter === 'ai-ready'
              ? workflowAIState === 'ready'
              : activeFilter === 'commented'
                ? item.comments.length > 0
                : !item.workflow;

      const query = (searchParams.get('query') ?? '').trim().toLowerCase();
      const matchesQuery =
        !query ||
        `${item.document.title} ${item.document.uploaderName ?? ''} ${item.workflow?.assigneeName ?? ''}`
          .toLowerCase()
          .includes(query);

      return matchesFilter && matchesQuery;
    });
  }, [activeFilter, items, searchParams]);

  const activeFilterLabel =
    activeFilter === 'ai-review'
      ? 'IA a revoir'
      : activeFilter === 'ai-ready'
        ? 'IA prete'
        : activeFilter === 'commented'
          ? 'Commentes'
          : activeFilter === 'no-workflow'
            ? 'Sans details'
            : 'Tous les workflows';

  const activeQuery = (searchParams.get('query') ?? '').trim();
  const workflowUploadHref = useMemo(() => {
    const params = new URLSearchParams();
    const returnTo = searchParams.toString() ? `/workflow?${searchParams.toString()}` : '/workflow';

    params.set('returnTo', returnTo);
    params.set('category', 'CORRESPONDANCE');

    if (activeFilter === 'ai-review') {
      params.set('description', "Import prepare depuis la file workflow ou l'IA reste a revoir avant validation.");
    } else if (activeFilter === 'ai-ready') {
      params.set('description', "Import prepare depuis la file workflow deja alignee avec l'IA.");
    } else if (activeFilter === 'commented') {
      params.set('description', 'Import prepare depuis la vue workflow des dossiers commentes.');
    } else if (activeFilter === 'no-workflow') {
      params.set('description', 'Import prepare depuis la vue workflow sans details disponibles.');
    } else {
      params.set('description', "Import prepare depuis le cockpit de validation documentaire.");
    }

    return `/upload?${params.toString()}`;
  }, [activeFilter, searchParams]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien du workflow copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Spinner size="lg" className="text-blue-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-5">
        {[
          { key: 'all', label: 'Total', value: summary.total },
          { key: 'ai-review', label: 'IA a revoir', value: summary.aiReview },
          { key: 'ai-ready', label: 'IA prete', value: summary.aiReady },
          { key: 'commented', label: 'Commentes', value: summary.commented },
          { key: 'no-workflow', label: 'Sans details', value: summary.noWorkflow },
        ].map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => updateParams({ filter: item.key as WorkflowBoardFilter })}
            className={cn(
              'rounded-2xl border px-4 py-3 text-left transition',
              activeFilter === item.key ? 'border-blue-500/50 bg-blue-500/10' : 'border-white/8 bg-white/[0.03] hover:bg-white/[0.05]'
            )}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
            <p className="mt-1 text-sm font-semibold text-white">{item.value.toLocaleString('fr-FR')}</p>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => updateParams({ filter: 'all' })}
              className={cn('btn-secondary h-9 px-3 text-xs', activeFilter === 'all' && 'border-blue-500/50 text-blue-300')}
            >
              Tous
            </button>
            <button
              type="button"
              onClick={() => updateParams({ filter: 'ai-review' })}
              className={cn('btn-secondary h-9 px-3 text-xs', activeFilter === 'ai-review' && 'border-blue-500/50 text-blue-300')}
            >
              IA a revoir
            </button>
            <button
              type="button"
              onClick={() => updateParams({ filter: 'ai-ready' })}
              className={cn('btn-secondary h-9 px-3 text-xs', activeFilter === 'ai-ready' && 'border-blue-500/50 text-blue-300')}
            >
              IA prete
            </button>
            <button
              type="button"
              onClick={() => updateParams({ filter: 'commented' })}
              className={cn('btn-secondary h-9 px-3 text-xs', activeFilter === 'commented' && 'border-blue-500/50 text-blue-300')}
            >
              Commentes
            </button>
            <button
              type="button"
              onClick={() => updateParams({ filter: 'no-workflow' })}
              className={cn('btn-secondary h-9 px-3 text-xs', activeFilter === 'no-workflow' && 'border-blue-500/50 text-blue-300')}
            >
              Sans details
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {canUpload && (
              <button type="button" onClick={() => navigate(workflowUploadHref)} className="btn-secondary h-9 px-3 text-xs">
                <Upload className="h-4 w-4" />
                Importer dans ce contexte
              </button>
            )}
            <button type="button" onClick={handleCopyLink} className="btn-ghost h-9 px-3 text-xs">
              <Copy className="h-4 w-4" />
              Copier le lien
            </button>
            <button type="button" onClick={() => {
              setSearchValue('');
              setSearchParams(new URLSearchParams(), { replace: true });
            }} className="btn-ghost h-9 px-3 text-xs">
              <RotateCcw className="h-4 w-4" />
              Reinitialiser
            </button>
          </div>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="search"
            className="input pl-10 pr-10"
            placeholder="Rechercher un document ou un assigne"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            onBlur={() => updateParams({ query: searchValue })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') updateParams({ query: searchValue });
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

        <div className="mt-3 rounded-2xl border border-white/8 bg-white/[0.02] px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Lecture de la vue</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {filteredItems.length.toLocaleString('fr-FR')} document(s) dans "{activeFilterLabel}".
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {activeFilter === 'ai-review'
              ? "Priorite aux validations ou l'IA reste encore a verifier."
              : activeFilter === 'ai-ready'
                ? "Focus sur les validations deja alignees avec les suggestions IA."
                : activeFilter === 'commented'
                  ? 'Regroupe les workflows ayant deja des echanges ou consignes.'
                  : activeFilter === 'no-workflow'
                    ? "Met en avant les documents en attente sans details workflow disponibles."
                    : 'Vue globale de tous les documents actuellement en attente de validation.'}
          </p>
        </div>

        {(activeFilter !== 'all' || activeQuery) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {activeFilter !== 'all' && (
              <Chip label={`Filtre: ${activeFilterLabel}`} onClear={() => updateParams({ filter: 'all' })} />
            )}
            {activeQuery && (
              <Chip
                label={`Recherche: "${activeQuery}"`}
                onClear={() => {
                  setSearchValue('');
                  updateParams({ query: '' });
                }}
              />
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <GitBranch className="h-5 w-5 text-violet-400" />
        <h2 className="text-lg font-bold text-white">Documents en attente de validation</h2>
        <span className="ml-auto text-sm text-slate-500">{filteredItems.length} document(s)</span>
      </div>

      {filteredItems.length === 0 ? (
        <div className="card py-12 text-center">
          <GitBranch className="mx-auto mb-3 h-12 w-12 text-slate-600" />
          <p className="text-sm text-slate-500">
            {activeFilter !== 'all' || (searchParams.get('query') ?? '').trim()
              ? 'Aucun document ne correspond a cette vue workflow.'
              : 'Aucun document en attente de validation'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map(({ document, workflow, comments }) => (
            <WorkflowDocCard
              key={document.id}
              document={document}
              workflow={workflow}
              comments={comments}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function WorkflowDocCard({
  document: doc,
  workflow,
  comments,
  onApprove,
  onReject,
}: {
  document: Document;
  workflow: WorkflowInstance | null;
  comments: WorkflowComment[];
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string, reason: string) => Promise<void>;
}) {
  const navigate = useNavigate();
  const [rejectReason, setRejectReason] = useState('');
  const [showReject, setShowReject] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [comment, setComment] = useState('');
  const [localComments, setLocalComments] = useState<WorkflowComment[]>(comments);

  const handleApprove = async () => {
    setIsSubmitting(true);
    try {
      await onApprove(doc.id);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) return;
    setIsSubmitting(true);
    try {
      await onReject(doc.id, rejectReason);
      setShowReject(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddComment = async () => {
    if (!comment.trim()) return;
    setIsSubmitting(true);
    try {
      const created = await workflowService.addComment(doc.id, comment.trim());
      setLocalComments((prev) => [...prev, created]);
      setComment('');
      toast.success('Commentaire ajoute');
    } catch {
      toast.error("Erreur lors de l'ajout du commentaire");
    } finally {
      setIsSubmitting(false);
    }
  };

  const workflowAIState = getWorkflowAIDocumentState(doc);
  const workflowAIStateLabel = getWorkflowAIDocumentStateLabel(doc);

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-white">{doc.title}</p>
          <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
            <span>{formatRelative(doc.createdAt)}</span>
            {workflow && (
              <span className="font-medium text-blue-400">
                {WORKFLOW_STEP_LABELS[workflow.currentStep]} - {WORKFLOW_STATUS_LABELS[workflow.status]}
              </span>
            )}
            {workflowAIState !== 'none' && (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                  workflowAIState === 'review' && 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
                  workflowAIState === 'ready' && 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25'
                )}
              >
                <Sparkles className="mr-1 inline h-3 w-3" />
                {workflowAIStateLabel}
              </span>
            )}
            {localComments.length > 0 && (
              <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[11px] font-semibold text-slate-300">
                <MessageSquare className="mr-1 inline h-3 w-3" />
                {localComments.length} commentaire(s)
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <button className="btn-secondary rounded-lg px-3 py-1.5 text-xs" onClick={() => navigate(`/documents/${doc.id}`)}>
            Ouvrir
          </button>
          <button className="btn-success rounded-lg px-3 py-1.5 text-xs" disabled={isSubmitting} onClick={handleApprove}>
            {isSubmitting ? 'En cours...' : 'Approuver'}
          </button>
          <button className="btn-danger rounded-lg px-3 py-1.5 text-xs" onClick={() => setShowReject(true)}>
            Rejeter
          </button>
        </div>
      </div>

      {showReject && (
        <div className="mt-3 space-y-3 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
          <textarea
            className="input min-h-[80px] resize-y"
            placeholder="Raison du rejet..."
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <button className="btn-secondary rounded-lg px-3 py-1.5 text-xs" onClick={() => setShowReject(false)}>
              Annuler
            </button>
            <button className="btn-danger rounded-lg px-3 py-1.5 text-xs" disabled={isSubmitting || !rejectReason.trim()} onClick={handleReject}>
              {isSubmitting ? 'En cours...' : 'Confirmer le rejet'}
            </button>
          </div>
        </div>
      )}

      <div className="mt-3 space-y-3 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
        <p className="text-xs font-semibold text-slate-400">Commentaires du workflow</p>
        {localComments.length > 0 ? (
          <div className="space-y-2">
            {localComments.map((item) => (
              <div key={item.id} className="rounded-xl bg-white/5 px-3 py-2">
                <p className="text-sm text-slate-200">{item.content}</p>
                <p className="mt-1 text-[11px] text-slate-500">{formatRelative(item.createdAt)}</p>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Aucun commentaire pour le moment.</p>
        )}

        <div className="space-y-2">
          <textarea
            className="input min-h-[72px] resize-y"
            placeholder="Ajouter un commentaire..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <div className="flex justify-end">
            <button className="btn-secondary rounded-lg px-3 py-1.5 text-xs" disabled={isSubmitting || !comment.trim()} onClick={handleAddComment}>
              {isSubmitting ? 'En cours...' : 'Ajouter un commentaire'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
