import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Wand2, BookOpen, Tag, AlertTriangle, FileText, CornerUpLeft } from 'lucide-react';
import toast from 'react-hot-toast';

import { SummaryCard } from './SummaryCard';
import { useAI } from '@/hooks/useAI';
import type { ClassificationResult, SummarizationResult, ExtractionResult } from '@/services/aiService';
import { saveStoredDocumentAIReport } from '@/utils/aiDocumentReport';
import { documentService } from '@/services/documentService';

interface AIToolsPanelProps {
  initialText?: string;
  sourceDocId?: string;
  sourceDocTitle?: string;
}

export function AIToolsPanel({ initialText = '', sourceDocId = '', sourceDocTitle = '' }: AIToolsPanelProps) {
  const navigate = useNavigate();
  const [text, setText] = useState(initialText);
  const [classResult, setClassResult] = useState<ClassificationResult | null>(null);
  const [summaryResult, setSummaryResult] = useState<SummarizationResult | null>(null);
  const [extractResult, setExtractResult] = useState<ExtractionResult | null>(null);
  const { isProcessing, classify, summarize, extractEntities } = useAI();

  useEffect(() => {
    setText(initialText);
  }, [initialText]);

  const handleClassify = async () => {
    if (!text.trim()) {
      toast.error('Entrez du texte a analyser');
      return;
    }
    const res = await classify(text);
    if (res) setClassResult(res);
  };

  const handleSummarize = async () => {
    if (!text.trim()) {
      toast.error('Entrez du texte a resumer');
      return;
    }
    const res = await summarize(text);
    if (res) setSummaryResult(res);
  };

  const handleExtract = async () => {
    if (!text.trim()) {
      toast.error('Entrez du texte pour extraction');
      return;
    }
    const res = await extractEntities(text);
    if (res) setExtractResult(res);
  };

  const handleCopyInput = async () => {
    if (!text.trim()) {
      toast.error('Aucun texte a copier');
      return;
    }

    try {
      await navigator.clipboard.writeText(text);
      toast.success('Texte copie');
    } catch {
      toast.error('Impossible de copier le texte');
    }
  };

  const downloadTextFile = (filename: string, content: string, type = 'text/plain;charset=utf-8;') => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyClassification = async () => {
    if (!classResult) {
      toast.error('Aucune classification a copier');
      return;
    }

    const lines = [
      'Classification IA',
      `Categorie: ${classResult.category}`,
      `Confiance: ${(classResult.confidence * 100).toFixed(1)}%`,
      ...Object.entries(classResult.scores ?? {})
        .sort(([, a], [, b]) => b - a)
        .slice(0, 5)
        .map(([label, score]) => `- ${label}: ${(score * 100).toFixed(0)}%`),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Classification copiee');
    } catch {
      toast.error('Impossible de copier la classification');
    }
  };

  const handleCopySummary = async () => {
    if (!summaryResult) {
      toast.error('Aucun resume a copier');
      return;
    }

    try {
      await navigator.clipboard.writeText(summaryResult.summary);
      toast.success('Resume copie');
    } catch {
      toast.error('Impossible de copier le resume');
    }
  };

  const handleCopyEntities = async () => {
    if (!extractResult) {
      toast.error('Aucune extraction a copier');
      return;
    }

    const lines =
      extractResult.entities.length > 0
        ? extractResult.entities.map((entity) => `${entity.text} [${entity.label}]`)
        : ['Aucune entite detectee'];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast.success('Entites copiees');
    } catch {
      toast.error('Impossible de copier les entites');
    }
  };

  const handleExportAnalysisJson = () => {
    if (!classResult && !summaryResult && !extractResult) {
      toast.error('Aucun resultat IA a exporter');
      return;
    }

    downloadTextFile(
      `analyse-ia-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          sourceDocument: sourceDocId || sourceDocTitle ? { id: sourceDocId || null, title: sourceDocTitle || null } : null,
          textLength: text.length,
          classification: classResult,
          summary: summaryResult,
          extraction: extractResult,
        },
        null,
        2
      ),
      'application/json;charset=utf-8;'
    );
    toast.success('Export JSON genere');
  };

  const buildAnalysisReport = () => {
    const lines = [
      'Rapport IA',
      sourceDocTitle ? `Document source: ${sourceDocTitle}` : null,
      sourceDocId ? `ID document: ${sourceDocId}` : null,
      `Date: ${new Date().toLocaleString('fr-FR')}`,
      '',
      'Texte source',
      text.trim() || 'Aucun texte fourni',
      '',
      'Classification',
      classResult
        ? [`Categorie: ${classResult.category}`, `Confiance: ${(classResult.confidence * 100).toFixed(1)}%`].join('\n')
        : 'Aucune classification',
      '',
      'Resume',
      summaryResult?.summary || 'Aucun resume',
      '',
      'Entites',
      extractResult
        ? extractResult.entities.length > 0
          ? extractResult.entities.map((entity) => `- ${entity.text} [${entity.label}]`).join('\n')
          : 'Aucune entite detectee'
        : 'Aucune extraction',
    ].filter((line) => line !== null);

    return lines.join('\n');
  };

  const handleCopyFullReport = async () => {
    if (!text.trim() && !classResult && !summaryResult && !extractResult) {
      toast.error('Aucun contenu IA a copier');
      return;
    }

    try {
      await navigator.clipboard.writeText(buildAnalysisReport());
      toast.success('Rapport IA copie');
    } catch {
      toast.error('Impossible de copier le rapport IA');
    }
  };

  const handleExportReportTxt = () => {
    if (!text.trim() && !classResult && !summaryResult && !extractResult) {
      toast.error('Aucun contenu IA a exporter');
      return;
    }

    downloadTextFile(`rapport-ia-${new Date().toISOString().slice(0, 10)}.txt`, buildAnalysisReport());
    toast.success('Export TXT genere');
  };

  const hasAnalysisContent = Boolean(text.trim() || classResult || summaryResult || extractResult);
  const canPersistToDocument = Boolean(sourceDocId) && Boolean(classResult || summaryResult || extractResult);

  const persistReportToSourceDocument = async () => {
    if (!sourceDocId) {
      toast.error("Aucun document source n'est rattache a cette analyse");
      return false;
    }

    if (!classResult && !summaryResult && !extractResult) {
      toast.error('Aucun resultat IA a reinjecter dans la fiche document');
      return false;
    }

    saveStoredDocumentAIReport({
      documentId: sourceDocId,
      documentTitle: sourceDocTitle || undefined,
      generatedAt: new Date().toISOString(),
      inputText: text,
      reportText: buildAnalysisReport(),
      classification: classResult,
      summary: summaryResult,
      extraction: extractResult,
    });

    try {
      await documentService.updateAIInsights(sourceDocId, {
        aiSummary: summaryResult?.summary ?? null,
        aiCategory: classResult?.category ?? null,
        aiReport: {
          documentId: sourceDocId,
          documentTitle: sourceDocTitle || undefined,
          generatedAt: new Date().toISOString(),
          inputText: text,
          reportText: buildAnalysisReport(),
          classification: classResult,
          summary: summaryResult,
          extraction: extractResult,
        },
      });
      toast.success('Rapport IA enregistre dans la fiche document');
    } catch {
      toast.success('Rapport IA enregistre localement pour ce document');
    }

    return true;
  };

  const handlePersistReportToDocument = async () => {
    await persistReportToSourceDocument();
  };

  const handleReturnToSourceDocument = async () => {
    if (!sourceDocId) return;
    const saved = await persistReportToSourceDocument();
    if (!saved) return;
    navigate(`/documents/${sourceDocId}?tab=details&aiReport=latest`);
  };

  return (
    <div className="space-y-6">
      {(sourceDocId || sourceDocTitle) && (
        <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-400">
          Analyse rattachee au document source <span className="font-semibold text-slate-200">{sourceDocTitle || sourceDocId}</span>.
        </div>
      )}

      <div>
        <label className="label">Texte a analyser</label>
        <textarea
          className="input min-h-[160px] resize-y"
          placeholder="Collez ici le texte d'un document pour l'analyser avec l'IA..."
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <p className="mt-1 text-xs text-slate-500">{text.length} caracteres</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn-secondary" onClick={() => setText('')} disabled={!text.trim()}>
            Vider
          </button>
          <button className="btn-secondary" onClick={() => void handleCopyInput()} disabled={!text.trim()}>
            Copier le texte
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <button className="btn-secondary" onClick={handleClassify} disabled={isProcessing || !text.trim()}>
          <Tag className="h-4 w-4" /> Classifier
        </button>
        <button className="btn-secondary" onClick={handleSummarize} disabled={isProcessing || !text.trim()}>
          <BookOpen className="h-4 w-4" /> Resumer
        </button>
        <button className="btn-secondary" onClick={handleExtract} disabled={isProcessing || !text.trim()}>
          <Wand2 className="h-4 w-4" /> Extraire les entites
        </button>
      </div>

      <div className="card flex flex-wrap items-center gap-2 p-4">
        <button
          className="btn-secondary"
          onClick={() => void handleCopyClassification()}
          disabled={!classResult}
        >
          Copier la classification
        </button>
        <button className="btn-secondary" onClick={() => void handleCopySummary()} disabled={!summaryResult}>
          Copier le resume
        </button>
        <button className="btn-secondary" onClick={() => void handleCopyEntities()} disabled={!extractResult}>
          Copier les entites
        </button>
        <button
          className="btn-secondary"
          onClick={handleExportAnalysisJson}
          disabled={!classResult && !summaryResult && !extractResult}
        >
          Export JSON
        </button>
        <button
          className="btn-secondary"
          onClick={() => void handleCopyFullReport()}
          disabled={!text.trim() && !classResult && !summaryResult && !extractResult}
        >
          Copier le rapport
        </button>
        <button
          className="btn-secondary"
          onClick={handleExportReportTxt}
          disabled={!hasAnalysisContent}
        >
          Export TXT
        </button>
        {sourceDocId && (
          <>
            <button className="btn-secondary" onClick={handlePersistReportToDocument} disabled={!canPersistToDocument}>
              <FileText className="h-4 w-4" /> Enregistrer dans la fiche document
            </button>
            <button className="btn-secondary" onClick={handleReturnToSourceDocument} disabled={!canPersistToDocument}>
              <CornerUpLeft className="h-4 w-4" /> Retour avec le rapport
            </button>
          </>
        )}
      </div>

      {classResult && (
        <div className="card p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-300">
            <Tag className="h-4 w-4 text-blue-400" /> Classification
          </h3>
          <p className="text-lg font-bold text-blue-400">{classResult.category}</p>
          <p className="mt-1 text-sm text-slate-500">Confiance : {(classResult.confidence * 100).toFixed(1)}%</p>
          {classResult.scores && (
            <div className="mt-3 space-y-1.5">
              {Object.entries(classResult.scores)
                .sort(([, a], [, b]) => b - a)
                .slice(0, 5)
                .map(([cat, score]) => (
                  <div key={cat} className="flex items-center gap-2">
                    <span className="w-36 truncate text-xs text-slate-400">{cat}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full" style={{ background: 'rgba(255,255,255,0.08)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${score * 100}%`, background: 'linear-gradient(90deg, #2563eb, #06b6d4)' }}
                      />
                    </div>
                    <span className="w-12 text-right text-xs tabular-nums text-slate-500">{(score * 100).toFixed(0)}%</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {summaryResult && <SummaryCard result={summaryResult} />}

      {extractResult && (
        <div className="card p-5">
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-300">
            <Wand2 className="h-4 w-4 text-violet-400" /> Entites extraites
          </h3>
          {extractResult.entities.length === 0 ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <AlertTriangle className="h-4 w-4" /> Aucune entite detectee
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {extractResult.entities.map((entity, index) => (
                <span
                  key={`${entity.text}-${index}`}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1"
                  style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.10)' }}
                >
                  <span className="text-xs font-medium text-white">{entity.text}</span>
                  <span className="badge-blue px-1.5 py-0 text-[10px]">{entity.label}</span>
                </span>
              ))}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">{extractResult.entityCount} entite(s) au total</p>
        </div>
      )}
    </div>
  );
}
