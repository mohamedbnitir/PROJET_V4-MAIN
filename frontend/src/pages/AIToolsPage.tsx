import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Sparkles, Search, ScanLine, Wand2, Link2, RotateCcw, FileText } from 'lucide-react';
import toast from 'react-hot-toast';

import { SemanticSearch } from '@/components/ai/SemanticSearch';
import { AIToolsPanel } from '@/components/ai/AIToolsPanel';
import { OCRViewer } from '@/components/ai/OCRViewer';
import { cn } from '@/utils/helpers';

type Tab = 'search' | 'analyze' | 'ocr';

const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
  { key: 'search', label: 'Recherche semantique', icon: Search },
  { key: 'analyze', label: 'Analyse IA', icon: Wand2 },
  { key: 'ocr', label: 'OCR', icon: ScanLine },
];

function isTab(value: string | null): value is Tab {
  return value === 'search' || value === 'analyze' || value === 'ocr';
}

export function AIToolsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<Tab>(isTab(initialTab) ? initialTab : 'search');
  const [analysisDraft, setAnalysisDraft] = useState('');

  const prefilledText = useMemo(() => searchParams.get('text') ?? '', [searchParams]);
  const sourceDocId = searchParams.get('sourceDocId') ?? '';
  const sourceDocTitle = searchParams.get('sourceDocTitle') ?? '';
  const tabOverview = [
    {
      key: 'search' as const,
      label: 'Recherche semantique',
      helper: 'Retrouver les documents par le sens',
      tone: 'bg-cyan-500/15 text-cyan-300 ring-1 ring-cyan-500/25',
    },
    {
      key: 'analyze' as const,
      label: 'Analyse IA',
      helper: 'Classifier, resumer et extraire',
      tone: 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/25',
    },
    {
      key: 'ocr' as const,
      label: 'OCR',
      helper: 'Extraire le texte de fichiers ou scans',
      tone: 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/25',
    },
  ];

  useEffect(() => {
    setAnalysisDraft(prefilledText);
  }, [prefilledText]);

  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('tab', activeTab);

    if (analysisDraft.trim()) {
      nextParams.set('text', analysisDraft);
    } else {
      nextParams.delete('text');
    }

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [activeTab, analysisDraft, searchParams, setSearchParams]);

  const handleCopyCurrentView = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien des outils IA copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleResetView = () => {
    setActiveTab('search');
    setAnalysisDraft('');
    setSearchParams(new URLSearchParams({ tab: 'search' }), { replace: true });
  };

  const handleUseOcrText = (text: string) => {
    setAnalysisDraft(text);
    setActiveTab('analyze');
    toast.success("Texte OCR transfere vers l'analyse IA");
  };

  const handleUseSearchResultText = (text: string) => {
    setAnalysisDraft(text);
    setActiveTab('analyze');
    toast.success("Resultat de recherche transfere vers l'analyse IA");
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="page-title flex items-center gap-2.5">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'rgba(6,182,212,0.15)' }}
          >
            <Sparkles className="h-4.5 w-4.5 text-cyan-400" />
          </div>
          Outils d'Intelligence Artificielle
        </h1>
        <p className="page-sub mt-1">Recherche semantique, classification, resume et OCR</p>
      </div>

      {(sourceDocId || sourceDocTitle) && (
        <div className="card p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-blue-500/20 bg-blue-500/10 text-blue-300">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Document source</p>
                <p className="mt-1 text-sm font-semibold text-white">{sourceDocTitle || sourceDocId}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Vous etes arrive depuis la fiche document. Le texte transmis peut etre enrichi ou reanalyse ici.
                </p>
              </div>
            </div>
            {sourceDocId && (
              <button
                type="button"
                onClick={() => navigate(`/documents/${sourceDocId}`)}
                className="btn-secondary h-9 px-3 text-xs"
              >
                Retour au document
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        {tabOverview.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setActiveTab(item.key)}
            className={cn(
              'rounded-2xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5',
              activeTab === item.key
                ? 'border-blue-500/30 bg-blue-500/[0.08]'
                : 'border-white/8 bg-white/[0.03] hover:border-blue-500/20 hover:bg-white/[0.05]'
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
                <p className="mt-2 text-sm font-semibold text-white">{item.helper}</p>
              </div>
              <span className={cn('rounded-full px-2.5 py-1 text-[11px]', item.tone)}>
                {activeTab === item.key ? 'Actif' : 'Ouvrir'}
              </span>
            </div>
          </button>
        ))}
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-4">
        <button type="button" onClick={() => void handleCopyCurrentView()} className="btn-secondary">
          <Link2 className="h-4 w-4" /> Copier le lien
        </button>
        <button type="button" onClick={handleResetView} className="btn-secondary">
          <RotateCcw className="h-4 w-4" /> Reinitialiser
        </button>
        <span className="ml-auto text-xs text-slate-500">
          Onglet actif: {TABS.find((tab) => tab.key === activeTab)?.label}
        </span>
      </div>

      <div className="card">
        <div className="flex" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={cn(
                'flex items-center gap-2 border-b-2 px-5 py-3.5 text-sm font-medium transition-colors',
                activeTab === key
                  ? 'border-blue-500 text-blue-400'
                  : 'border-transparent text-slate-500 hover:text-slate-300'
              )}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        <div className="p-6">
          {activeTab === 'search' && <SemanticSearch onUseResultText={handleUseSearchResultText} />}
          {activeTab === 'analyze' && (
            <AIToolsPanel
              initialText={analysisDraft}
              sourceDocId={sourceDocId}
              sourceDocTitle={sourceDocTitle}
            />
          )}
          {activeTab === 'ocr' && <OCRViewer onUseExtractedText={handleUseOcrText} />}
        </div>
      </div>
    </div>
  );
}
