import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Search, FileText, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';

import { Spinner } from '@/components/common/Spinner';
import { aiService, type SearchResultItem } from '@/services/aiService';
import { documentService } from '@/services/documentService';
import type { Document } from '@/types/document.types';

const SEARCH_SUGGESTIONS = [
  'contrats de construction signes en 2024',
  'documents RH avec recrutement ou evaluation',
  'rapports financiers en attente de validation',
  'documents confidentiels lies aux inspections',
];

interface SemanticSearchProps {
  onUseResultText?: (text: string) => void;
}

export function SemanticSearch({ onUseResultText }: SemanticSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [corpus, setCorpus] = useState<Document[]>([]);
  const [isLoadingCorpus, setIsLoadingCorpus] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    let alive = true;

    documentService
      .list({ page: 1, limit: 100 })
      .then((res) => {
        if (alive) {
          setCorpus(res.data);
        }
      })
      .catch(() => {
        if (alive) {
          toast.error('Impossible de charger les documents pour la recherche IA');
        }
      })
      .finally(() => {
        if (alive) {
          setIsLoadingCorpus(false);
        }
      });

    return () => {
      alive = false;
    };
  }, []);

  const titleById = useMemo(
    () => Object.fromEntries(corpus.map((doc) => [doc.id, doc.title])),
    [corpus]
  );
  const averageScore =
    results.length > 0 ? Math.round((results.reduce((sum, item) => sum + item.score, 0) / results.length) * 100) : 0;
  const topResult = results[0] ?? null;

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    if (corpus.length === 0) {
      toast.error('Aucun document disponible pour la recherche semantique');
      return;
    }

    setIsSearching(true);
    setHasSearched(true);
    try {
      const data = await aiService.search(
        query,
        corpus.map((doc) => ({
          id: doc.id,
          text: [doc.title, doc.description ?? '', doc.category, ...(doc.tags ?? [])]
            .filter(Boolean)
            .join(' '),
        })),
        10
      );
      setResults(data?.results ?? []);
    } catch {
      toast.error('Erreur lors de la recherche semantique');
    } finally {
      setIsSearching(false);
    }
  };

  const handleCopyCurrentViewLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien de recherche IA copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleCopySearchSummary = async () => {
    if (!hasSearched) {
      toast.error('Aucune recherche a resumer');
      return;
    }

    const lines = [
      'Recherche semantique IA',
      `Requete: ${query || 'Non renseignee'}`,
      `Corpus charge: ${corpus.length.toLocaleString('fr-FR')} document(s)`,
      `Resultats: ${results.length.toLocaleString('fr-FR')}`,
      topResult ? `Meilleur resultat: ${titleById[topResult.documentId] ?? topResult.documentId}` : null,
      topResult ? `Pertinence max: ${(topResult.score * 100).toFixed(0)}%` : null,
      results.length > 0 ? `Pertinence moyenne: ${averageScore}%` : null,
      `Lien: ${window.location.href}`,
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Resume de recherche copie');
    } catch {
      toast.error('Impossible de copier le resume');
    }
  };

  const handleReset = () => {
    setQuery('');
    setResults([]);
    setHasSearched(false);
  };

  const buildResultText = (result: SearchResultItem) =>
    [
      `Document: ${titleById[result.documentId] ?? result.documentId}`,
      result.snippet ? `Extrait: ${result.snippet}` : null,
      `Pertinence: ${(result.score * 100).toFixed(0)}%`,
      query ? `Requete initiale: ${query}` : null,
    ]
      .filter(Boolean)
      .join('\n');

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-400">
        {isLoadingCorpus
          ? 'Chargement du corpus documentaire pour la recherche semantique...'
          : `${corpus.length} document(s) charges pour la recherche semantique`}
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {SEARCH_SUGGESTIONS.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            onClick={() => setQuery(suggestion)}
            className="rounded-2xl border border-white/8 bg-white/[0.03] p-4 text-left text-sm text-slate-300 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-500/20 hover:bg-white/[0.05]"
          >
            {suggestion}
          </button>
        ))}
      </div>

      <form onSubmit={handleSearch} className="flex gap-3">
        <div className="relative flex-1">
          <Sparkles className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-400" />
          <input
            type="text"
            className="input pl-10"
            placeholder="Recherche intelligente par sens... ex: contrats de construction signes en 2024"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <button type="submit" className="btn-primary" disabled={isSearching || isLoadingCorpus || corpus.length === 0}>
          <Search className="h-4 w-4" /> Rechercher
        </button>
      </form>

      <div className="card flex flex-wrap items-center gap-2 p-4">
        <button type="button" onClick={() => void handleCopyCurrentViewLink()} className="btn-secondary">
          Copier le lien
        </button>
        <button type="button" onClick={() => void handleCopySearchSummary()} className="btn-secondary" disabled={!hasSearched}>
          Copier le resume
        </button>
        <button type="button" onClick={handleReset} className="btn-secondary" disabled={!query && !hasSearched && results.length === 0}>
          Reinitialiser
        </button>
        <span className="ml-auto text-xs text-slate-500">
          {hasSearched ? `${results.length.toLocaleString('fr-FR')} resultat(s)` : 'Aucune recherche lancee'}
        </span>
      </div>

      {isSearching && (
        <div className="flex flex-col items-center py-12">
          <Spinner size="lg" className="text-blue-400" />
          <p className="mt-3 text-sm text-slate-500">Analyse semantique en cours...</p>
        </div>
      )}

      {!isSearching && hasSearched && results.length === 0 && (
        <div className="text-center py-12">
          <Search className="mx-auto mb-3 h-12 w-12 text-slate-600" />
          <p className="text-sm text-slate-500">Aucun resultat pour cette recherche</p>
        </div>
      )}

      {!isSearching && results.length > 0 && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/8 bg-white/[0.03] px-4 py-3">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Synthese des resultats</p>
                <p className="mt-1 text-sm font-semibold text-white">
                  {results.length} resultat(s), pertinence moyenne {averageScore}%
                </p>
                {topResult && (
                  <p className="mt-1 text-xs text-slate-500">
                    Meilleur resultat: {titleById[topResult.documentId] ?? topResult.documentId}
                  </p>
                )}
              </div>
              {topResult && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(`/documents/${topResult.documentId}`)}
                    className="btn-secondary h-9 px-3 text-xs"
                  >
                    Ouvrir le meilleur resultat
                  </button>
                  {onUseResultText && (
                    <button
                      type="button"
                      onClick={() => onUseResultText(buildResultText(topResult))}
                      className="btn-secondary h-9 px-3 text-xs"
                    >
                      Analyser ce resultat
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
          <p className="text-sm text-slate-500">{results.length} resultat(s) trouve(s)</p>
          {results.map((result, index) => (
            <div
              key={`${result.documentId}-${index}`}
              className="card-hover p-4"
            >
              <div className="flex items-start gap-3">
                <div className="rounded-xl p-2" style={{ background: 'rgba(37,99,235,0.15)' }}>
                  <FileText className="h-4 w-4 text-blue-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-white">
                      {titleById[result.documentId] ?? `Document ${result.documentId}`}
                    </p>
                    <span className="badge-cyan shrink-0">
                      {(result.score * 100).toFixed(0)}% pertinence
                    </span>
                  </div>
                  {result.snippet && (
                    <p className="mt-1 line-clamp-2 text-xs text-slate-500">{result.snippet}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => navigate(`/documents/${result.documentId}`)}
                      className="btn-secondary h-8 px-3 text-xs"
                    >
                      Ouvrir le document
                    </button>
                    {onUseResultText && (
                      <button
                        type="button"
                        onClick={() => onUseResultText(buildResultText(result))}
                        className="btn-secondary h-8 px-3 text-xs"
                      >
                        Analyser ce resultat
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
