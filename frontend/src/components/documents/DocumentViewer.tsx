import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Eye, FileText, ImageIcon, Shield } from 'lucide-react';
import toast from 'react-hot-toast';

import { Badge } from '@/components/common/Badge';
import { Spinner } from '@/components/common/Spinner';
import { documentService } from '@/services/documentService';
import type { Document } from '@/types/document.types';
import { formatDate, formatFileSize } from '@/utils/formatters';
import {
  CATEGORY_LABELS,
  CONFIDENTIALITY_COLORS,
  CONFIDENTIALITY_LABELS,
  STATUS_COLORS,
  STATUS_LABELS,
} from '@/utils/constants';

type DocumentViewerProps = {
  document: Document;
  isDeleted?: boolean;
};

export function DocumentViewer({ document: doc, isDeleted = false }: DocumentViewerProps) {
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [textPreview, setTextPreview] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [copied, setCopied] = useState(false);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const normalizedMimeType = (doc.mimeType ?? '').toLowerCase();
  const normalizedFileName = (doc.fileName ?? '').toLowerCase();

  useEffect(() => {
    if (downloadUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(downloadUrl);
    }
    setDownloadUrl(null);
    setTextPreview(null);
    setCopied(false);
  }, [doc.id]);

  const isPdf = useMemo(
    () => normalizedMimeType.includes('pdf') || normalizedFileName.endsWith('.pdf'),
    [normalizedFileName, normalizedMimeType]
  );
  const isImage = useMemo(
    () =>
      normalizedMimeType.startsWith('image/') ||
      ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp', '.svg'].some((extension) =>
        normalizedFileName.endsWith(extension)
      ),
    [normalizedFileName, normalizedMimeType]
  );
  const isText = useMemo(
    () =>
      normalizedMimeType.startsWith('text/') ||
      ['application/json', 'application/xml', 'application/javascript'].includes(normalizedMimeType) ||
      ['.txt', '.md', '.json', '.xml', '.csv', '.log'].some((extension) => normalizedFileName.endsWith(extension)),
    [normalizedFileName, normalizedMimeType]
  );
  const supportsInlinePreview = !isDeleted && (isPdf || isImage || isText);
  const previewModeLabel = isPdf ? 'PDF' : isImage ? 'Image' : isText ? 'Texte' : 'Telechargement requis';
  const previewHelpText = isPdf
    ? 'Le document peut etre affiche directement dans la fiche.'
    : isImage
      ? 'L image peut etre consultee directement dans la fiche.'
      : isText
        ? 'Le contenu texte peut etre lu directement dans la fiche.'
        : 'Ce format ne dispose pas encore d un viewer integre fiable. Le telechargement reste disponible.';

  const handleFetchUrl = async () => {
    if (isDeleted) {
      toast.error('Le document doit etre restaure avant consultation');
      return null;
    }

    setLoadingUrl(true);
    try {
      const file = await documentService.getContentFile(doc.id, supportsInlinePreview ? 'inline' : 'attachment');
      if (isText) {
        setTextPreview(await file.blob.text());
        setDownloadUrl(null);
        return 'text-preview';
      }

      const url = URL.createObjectURL(file.blob);
      setTextPreview(null);
      setDownloadUrl(url);
      return url;
    } catch {
      toast.error('Erreur lors du telechargement');
      return null;
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleDownload = async () => {
    setLoadingUrl(true);
    try {
      const file = await documentService.getContentFile(doc.id, 'attachment');
      const url = URL.createObjectURL(file.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.filename ?? doc.fileName ?? `${doc.title}.bin`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Erreur lors du telechargement');
    } finally {
      setLoadingUrl(false);
    }
  };

  const handlePreview = async () => {
    if (!supportsInlinePreview) {
      toast('La previsualisation integree est disponible pour les PDF, images et fichiers texte.');
      return;
    }

    const url = downloadUrl ?? textPreview ?? (await handleFetchUrl());
    if (!url) return;
    requestAnimationFrame(() => {
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCopy = async () => {
    if (!downloadUrl) {
      toast.error("Generez d'abord le lien via Telecharger");
      return;
    }

    try {
      await navigator.clipboard.writeText(downloadUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
      toast.success('Lien copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold text-white">{doc.title}</h2>
          <p className="mt-1 truncate text-sm text-slate-500">{doc.fileName}</p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {supportsInlinePreview ? (
            <button className="btn-secondary px-3 py-2 text-xs" onClick={handlePreview}>
              <Eye className="h-4 w-4" />
              Previsualiser
            </button>
          ) : (
            <button
              className="btn-secondary cursor-not-allowed px-3 py-2 text-xs opacity-60"
              type="button"
              disabled
              title="Previsualisation non disponible pour ce format"
            >
              <Eye className="h-4 w-4" />
              Previsualisation indisponible
            </button>
          )}

          <button className="btn-primary px-3 py-2 text-xs" onClick={handleDownload} disabled={loadingUrl || isDeleted}>
            <Download className="h-4 w-4" />
            {loadingUrl ? 'Chargement...' : 'Telecharger'}
          </button>

          {downloadUrl && !isDeleted && (
            <button className="btn-secondary px-3 py-2 text-xs" onClick={handleCopy} title="Copier le lien">
              {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {!isDeleted && (
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Mode de consultation</p>
              <p className="mt-1 text-sm font-semibold text-white">{previewModeLabel}</p>
              <p className="mt-1 text-xs text-slate-400">{previewHelpText}</p>
            </div>
            <Badge variant={supportsInlinePreview ? 'success' : 'default'}>
              {supportsInlinePreview ? 'Previsualisation disponible' : 'Telechargement uniquement'}
            </Badge>
          </div>
        </div>
      )}

      {downloadUrl && isPdf && (
        <div ref={previewRef} className="overflow-hidden rounded-2xl border border-white/10 bg-black/20">
          <object data={downloadUrl} type="application/pdf" className="h-[520px] w-full">
            <div className="empty-state py-12">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
                <FileText className="h-6 w-6 text-blue-400" />
              </div>
              <p className="text-sm font-medium text-slate-300">Apercu PDF non disponible dans ce navigateur</p>
              <p className="mt-1 max-w-md text-center text-sm text-slate-500">
                Utilisez le bouton "Telecharger" pour ouvrir le document localement.
              </p>
            </div>
          </object>
        </div>
      )}

      {downloadUrl && isImage && (
        <div
          ref={previewRef}
          className="flex items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-4"
        >
          <img src={downloadUrl} alt={doc.title} className="max-h-[520px] max-w-full object-contain" />
        </div>
      )}

      {textPreview && isText && (
        <div ref={previewRef} className="overflow-hidden rounded-2xl border border-white/10 bg-black/20">
          <pre className="max-h-[520px] overflow-auto whitespace-pre-wrap p-5 text-sm leading-relaxed text-slate-200">
            {textPreview}
          </pre>
        </div>
      )}

      {!downloadUrl && !textPreview && !loadingUrl && !isDeleted && (
        <div className="empty-state py-16">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/5 ring-1 ring-white/10">
            {isPdf ? (
              <FileText className="h-6 w-6 text-blue-400" />
            ) : isImage ? (
              <ImageIcon className="h-6 w-6 text-blue-400" />
            ) : isText ? (
              <FileText className="h-6 w-6 text-blue-400" />
            ) : (
              <ExternalLink className="h-6 w-6 text-slate-500" />
            )}
          </div>

          <p className="text-sm font-medium text-slate-300">Apercu securise non encore genere</p>
          <p className="mt-1 max-w-md text-center text-sm text-slate-500">
            {supportsInlinePreview
              ? 'Cliquez sur "Previsualiser" pour afficher le contenu pris en charge, ou sur "Telecharger" pour recuperer le fichier.'
              : 'Ce type de document se consulte via telechargement. Utilisez le bouton "Telecharger" pour l ouvrir localement.'}
          </p>
        </div>
      )}

      {isDeleted && (
        <div className="empty-state py-16">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 ring-1 ring-rose-500/20">
            <FileText className="h-6 w-6 text-rose-300" />
          </div>
          <p className="text-sm font-medium text-slate-300">Document actuellement dans la corbeille</p>
          <p className="mt-1 max-w-md text-center text-sm text-slate-500">
            Restaurez le document pour reautoriser la consultation, la previsualisation et le telechargement.
          </p>
        </div>
      )}

      {loadingUrl && (
        <div className="flex justify-center py-8">
          <Spinner size="lg" className="text-blue-400" />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <InfoItem label="Categorie" value={CATEGORY_LABELS[doc.category] ?? doc.category} />
        <InfoItem label="Statut">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLORS[doc.status]}`}>
            {STATUS_LABELS[doc.status] ?? doc.status}
          </span>
        </InfoItem>
        <InfoItem label="Confidentialite">
          <span
            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${CONFIDENTIALITY_COLORS[doc.confidentialityLevel]}`}
          >
            {CONFIDENTIALITY_LABELS[doc.confidentialityLevel] ?? doc.confidentialityLevel}
          </span>
        </InfoItem>
        <InfoItem label="Taille" value={formatFileSize(doc.fileSize)} />
        <InfoItem label="Version" value={`v${doc.currentVersion ?? 1}`} />
        <InfoItem label="Cree le" value={formatDate(doc.createdAt)} />
        <InfoItem label="Mis a jour le" value={formatDate(doc.updatedAt)} />
        <InfoItem label="Auteur" value={doc.uploaderName || doc.uploadedBy || '-'} />
        <InfoItem label="Empreinte" value={doc.checksum || '-'} />
      </div>

      {doc.description && (
        <div className="rounded-2xl border border-white/8 bg-white/[0.03] p-4">
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-300">
            <Shield className="h-4 w-4 text-blue-400" />
            Description
          </h3>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-400">{doc.description}</p>
        </div>
      )}

      {doc.tags?.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-300">Tags</h3>
          <div className="flex flex-wrap gap-1.5">
            {doc.tags.map((tag) => (
              <Badge key={tag} variant="info">
                {tag}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function InfoItem({
  label,
  value,
  children,
}: {
  label: string;
  value?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.04] p-4">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      {children ?? <p className="break-words text-sm font-medium text-white">{value || '-'}</p>}
    </div>
  );
}
