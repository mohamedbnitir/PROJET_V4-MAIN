import { useState } from 'react';
import { ScanLine, Upload } from 'lucide-react';
import toast from 'react-hot-toast';

import { FileDropzone } from '@/components/common/FileDropzone';
import { Spinner } from '@/components/common/Spinner';
import api, { type ApiResponse } from '@/services/api';

interface OCRViewerProps {
  onUseExtractedText?: (text: string) => void;
}

export function OCRViewer({ onUseExtractedText }: OCRViewerProps) {
  const [file, setFile] = useState<File | null>(null);
  const [extractedText, setExtractedText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const handleOCR = async () => {
    if (!file) return;

    setIsProcessing(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const { data } = await api.post<ApiResponse<{ text: string }>>('/ai/ocr', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120_000,
      });

      setExtractedText(data.data?.text ?? '');
    } catch {
      toast.error("Erreur lors de l'OCR");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopyExtractedText = async () => {
    if (!extractedText.trim()) {
      toast.error('Aucun texte extrait a copier');
      return;
    }

    try {
      await navigator.clipboard.writeText(extractedText);
      toast.success('Texte extrait copie');
    } catch {
      toast.error('Impossible de copier le texte extrait');
    }
  };

  const handleReset = () => {
    setFile(null);
    setExtractedText('');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-400">
        Importez un PDF ou une image pour extraire un texte exploitable, puis copiez ou reutilisez le resultat.
      </div>

      <FileDropzone onFileSelect={setFile} selectedFile={file} accept="application/pdf,image/*" />

      <div className="flex flex-wrap gap-3">
        <button className="btn-primary" onClick={handleOCR} disabled={!file || isProcessing}>
          <ScanLine className="h-4 w-4" /> {isProcessing ? 'Extraction en cours...' : "Lancer l'OCR"}
        </button>
        <button className="btn-secondary" onClick={handleReset} disabled={!file && !extractedText}>
          Reinitialiser
        </button>
        <button className="btn-secondary" onClick={() => void handleCopyExtractedText()} disabled={!extractedText.trim()}>
          Copier le texte
        </button>
        <button
          className="btn-secondary"
          onClick={() => extractedText.trim() && onUseExtractedText?.(extractedText)}
          disabled={!extractedText.trim() || !onUseExtractedText}
        >
          Utiliser dans Analyse IA
        </button>
      </div>

      {isProcessing && (
        <div className="flex flex-col items-center py-8">
          <Spinner size="lg" className="text-blue-400" />
          <p className="mt-2 text-sm text-slate-500">Extraction du texte en cours...</p>
        </div>
      )}

      {extractedText && (
        <div className="card p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-300">
              <Upload className="h-4 w-4 text-blue-400" /> Texte extrait
            </h3>
            <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300">
              {extractedText.length.toLocaleString('fr-FR')} caracteres
            </span>
          </div>
          <pre
            className="max-h-[400px] overflow-y-auto whitespace-pre-wrap rounded-xl p-4 font-mono text-sm text-slate-300"
            style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
          >
            {extractedText}
          </pre>
        </div>
      )}
    </div>
  );
}
