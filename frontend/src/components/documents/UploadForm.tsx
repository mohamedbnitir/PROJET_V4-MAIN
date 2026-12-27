import { useMemo, useRef, useState, useCallback, type FormEvent } from 'react';
import { Ban, CheckCircle2, Plus, Tag, Upload, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import axios from 'axios';

import { documentService } from '@/services/documentService';
import { validateRequired } from '@/utils/validators';
import { CATEGORY_LABELS, CONFIDENTIALITY_LABELS } from '@/utils/constants';

import type { ConfidentialityLevel, DocumentCategory } from '@/types/document.types';

const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png',
  'image/jpeg',
]);

type UploadFormProps = {
  initialValues?: {
    title?: string;
    category?: DocumentCategory;
    confidentialityLevel?: ConfidentialityLevel;
    description?: string;
    tags?: string[];
    returnTo?: string;
  };
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function sanitizeTag(input: string) {
  return input.trim().replace(/\s+/g, ' ');
}

export function UploadForm({ initialValues }: UploadFormProps) {
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [title, setTitle] = useState(initialValues?.title ?? '');
  const [category, setCategory] = useState<DocumentCategory>(initialValues?.category ?? 'CORRESPONDANCE');
  const [confidentialityLevel, setConfidentialityLevel] = useState<ConfidentialityLevel>(initialValues?.confidentialityLevel ?? 'INTERNE');
  const [description, setDescription] = useState(initialValues?.description ?? '');

  const [tags, setTags] = useState<string[]>(initialValues?.tags ?? []);
  const [tagInput, setTagInput] = useState('');

  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  const fileHint = useMemo(() => `PDF, Word, Excel, images - max ${formatBytes(MAX_FILE_SIZE_BYTES)}`, []);
  const trimmedTitle = title.trim();
  const trimmedDescription = description.trim();
  const targetAfterUpload = initialValues?.returnTo || '/documents';
  const metadataReadiness = useMemo(
    () => ({
      hasFile: Boolean(file),
      hasTitle: trimmedTitle.length > 0,
      hasDescription: trimmedDescription.length > 0,
      hasTags: tags.length > 0,
    }),
    [file, trimmedTitle, trimmedDescription, tags.length]
  );

  const validateFile = (pickedFile: File): string | null => {
    if (pickedFile.size > MAX_FILE_SIZE_BYTES) return `Fichier trop volumineux (max ${formatBytes(MAX_FILE_SIZE_BYTES)}).`;
    if (pickedFile.type && !ALLOWED_MIME.has(pickedFile.type)) return 'Type de fichier non autorise.';
    return null;
  };

  const setPickedFile = useCallback(
    (pickedFile: File) => {
      const fileErr = validateFile(pickedFile);
      if (fileErr) {
        setError(fileErr);
        setFile(null);
        return;
      }

      setError('');
      setFile(pickedFile);

      if (!title.trim()) {
        setTitle(pickedFile.name.replace(/\.[^/.]+$/, ''));
      }
    },
    [title]
  );

  const onDrop = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return;
      setPickedFile(files[0]);
    },
    [setPickedFile]
  );

  const clearFile = () => {
    setFile(null);
    setProgress(0);
    setError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const addTag = () => {
    const sanitized = sanitizeTag(tagInput);
    if (!sanitized) return;

    const normalized = sanitized.toLowerCase();
    const exists = tags.some((tag) => tag.toLowerCase() === normalized);
    if (!exists) setTags((prev) => [...prev, sanitized]);
    setTagInput('');
  };

  const cancelUpload = () => {
    abortRef.current?.abort();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');

    if (!file) return setError('Veuillez selectionner un fichier.');

    const titleErr = validateRequired(title, 'Le titre');
    if (titleErr) return setError(titleErr);

    setIsUploading(true);
    setProgress(0);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('confidentialityLevel', confidentialityLevel);
      formData.append('description', description.trim());
      if (tags.length > 0) formData.append('tags', JSON.stringify(tags));

      const createdDocument = await documentService.upload(formData, {
        signal: controller.signal,
        onUploadProgress: (uploadEvent) => {
          const total = uploadEvent.total ?? file.size;
          const loaded = uploadEvent.loaded ?? 0;
          const pct = total > 0 ? Math.round((loaded / total) * 100) : 0;
          setProgress(Math.min(100, Math.max(0, pct)));
        },
      });

      setProgress(100);
      toast.success('Document importe avec succes');
      navigate(`/documents/${createdDocument.id}`);
    } catch (err: unknown) {
      if (axios.isCancel(err)) {
        toast('Import annule', { icon: '🛑' });
        return;
      }

      const payload = axios.isAxiosError<{ error?: { message?: string }; message?: string }>(err)
        ? err.response?.data : undefined;
      const message = payload?.error?.message ?? payload?.message ?? "Erreur lors de l'import";
      setError(message);
    } finally {
      setIsUploading(false);
      abortRef.current = null;
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <div className="card p-4 md:col-span-1">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Fichier</p>
          <p className="mt-2 text-lg font-semibold text-white">{file ? formatBytes(file.size) : 'A selectionner'}</p>
          <p className="mt-1 text-xs text-slate-400">{file ? file.name : fileHint}</p>
        </div>

        <div className="card p-4 md:col-span-1">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Categorie</p>
          <p className="mt-2 text-lg font-semibold text-white">{CATEGORY_LABELS[category]}</p>
          <p className="mt-1 text-xs text-slate-400">Modifiable avant validation.</p>
        </div>

        <div className="card p-4 md:col-span-1">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Confidentialite</p>
          <p className="mt-2 text-lg font-semibold text-white">{CONFIDENTIALITY_LABELS[confidentialityLevel]}</p>
          <p className="mt-1 text-xs text-slate-400">Appliquee a la creation du document.</p>
        </div>

        <div className="card p-4 md:col-span-1">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Tags</p>
          <p className="mt-2 text-2xl font-semibold text-white">{tags.length}</p>
          <p className="mt-1 text-xs text-slate-400">Conservent le contexte metier partage.</p>
        </div>
      </div>

      <div className="card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Lecture de la saisie</p>
            <p className="mt-1 text-sm text-slate-300">
              {metadataReadiness.hasFile && metadataReadiness.hasTitle
                ? "Le document est pret pour l'import et ouvrira sa fiche juste apres creation."
                : "Ajoutez au minimum un fichier et un titre avant de lancer l'import."}
            </p>
          </div>
          <div className="text-xs text-slate-400">
            Retour prevu : <span className="text-slate-200">{targetAfterUpload}</span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs text-slate-500">Fichier</p>
            <p className="mt-1 text-sm font-medium text-white">{metadataReadiness.hasFile ? 'Selectionne' : 'Manquant'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs text-slate-500">Titre</p>
            <p className="mt-1 text-sm font-medium text-white">{metadataReadiness.hasTitle ? 'Renseigne' : 'A completer'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs text-slate-500">Description</p>
            <p className="mt-1 text-sm font-medium text-white">{metadataReadiness.hasDescription ? 'Presente' : 'Optionnelle'}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-xs text-slate-500">Tags</p>
            <p className="mt-1 text-sm font-medium text-white">{metadataReadiness.hasTags ? `${tags.length} ajoutes` : 'Aucun pour le moment'}</p>
          </div>
        </div>
      </div>

      <div
        className={`dropzone ${isDragging ? 'active' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          onDrop(event.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
          onChange={(event) => onDrop(event.target.files)}
        />

        {file ? (
          <>
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: 'rgba(16,185,129,0.15)' }}>
              <CheckCircle2 className="h-6 w-6 text-emerald-400" />
            </div>

            <div className="text-center">
              <p className="text-sm font-semibold text-white">{file.name}</p>
              <p className="mt-0.5 text-xs text-slate-400">{formatBytes(file.size)}</p>
            </div>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                clearFile();
              }}
              className="flex items-center gap-1.5 text-xs text-rose-400 hover:text-rose-300"
            >
              <X className="h-3.5 w-3.5" />
              Retirer le fichier
            </button>
          </>
        ) : (
          <>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'rgba(37,99,235,0.15)' }}>
              <Upload className="h-7 w-7 text-blue-400" />
            </div>

            <div className="text-center">
              <p className="text-base font-semibold text-white">Glissez-deposez votre fichier</p>
              <p className="mt-1 text-sm text-slate-400">
                ou <span className="cursor-pointer text-blue-400 underline">parcourez</span> vos fichiers
              </p>
            </div>

            <p className="text-xs text-slate-500">{fileHint}</p>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Titre du document *</label>
          <input
            type="text"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="Ex : Circulaire 2026-01 - Rentree scolaire"
            className="input"
          />
        </div>

        <div>
          <label className="label">Categorie *</label>
          <select className="select" value={category} onChange={(event) => setCategory(event.target.value as DocumentCategory)}>
            {Object.entries(CATEGORY_LABELS).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="label">Niveau de confidentialite</label>
          <select
            className="select"
            value={confidentialityLevel}
            onChange={(event) => setConfidentialityLevel(event.target.value as ConfidentialityLevel)}
          >
            {Object.entries(CONFIDENTIALITY_LABELS).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="label">Description</label>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Resume rapide du contenu, du contexte ou de l'usage attendu du document."
            rows={3}
            className="input resize-none"
          />
        </div>
      </div>

      <div>
        <label className="label">Tags</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={tagInput}
            onChange={(event) => setTagInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addTag();
              }
            }}
            placeholder="Ajouter un tag..."
            className="input flex-1"
          />

          <button type="button" onClick={addTag} className="btn-secondary px-3" disabled={!tagInput.trim()}>
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {tags.map((tag) => (
              <span key={tag} className="badge-blue flex items-center gap-1">
                <Tag className="h-3 w-3" />
                {tag}
                <button
                  type="button"
                  onClick={() => setTags((prev) => prev.filter((currentTag) => currentTag !== tag))}
                  className="ml-0.5 hover:text-white"
                  aria-label={`Supprimer tag ${tag}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {error && <p className="alert-error">{error}</p>}

      {isUploading && (
        <div className="space-y-2">
          <div className="h-2 overflow-hidden rounded-xl" style={{ background: 'rgba(255,255,255,0.08)' }}>
            <div
              className="h-full rounded-xl transition-all duration-200"
              style={{ width: `${progress}%`, background: 'linear-gradient(90deg, #2563eb, #06b6d4)' }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Import en cours : {progress}%</span>
            <button type="button" onClick={cancelUpload} className="btn-ghost h-8 px-2 text-xs">
              <Ban className="h-3.5 w-3.5" />
              Annuler
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <button
          type="button"
          onClick={() => navigate(targetAfterUpload)}
          className="btn-secondary"
          disabled={isUploading}
        >
          Annuler
        </button>

        <button type="submit" disabled={isUploading || !file} className="btn-primary min-w-[180px]">
          {isUploading ? (
            <span className="flex items-center justify-center gap-2">
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
              </svg>
              Import en cours...
            </span>
          ) : (
            <span className="flex items-center justify-center gap-2">
              <Upload className="h-4 w-4" />
              Importer et ouvrir la fiche
            </span>
          )}
        </button>
      </div>
    </form>
  );
}
