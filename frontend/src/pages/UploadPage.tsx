import { useMemo } from 'react';
import { AlertTriangle, Copy, FileText, ShieldCheck, Upload, X } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';

import { UploadForm } from '@/components/documents/UploadForm';
import { CATEGORY_LABELS, CONFIDENTIALITY_LABELS } from '@/utils/constants';

import type { ConfidentialityLevel, DocumentCategory } from '@/types/document.types';

function isDocumentCategory(value: string | null): value is DocumentCategory {
  if (!value) return false;
  return value in CATEGORY_LABELS;
}

function isConfidentialityLevel(value: string | null): value is ConfidentialityLevel {
  if (!value) return false;
  return value in CONFIDENTIALITY_LABELS;
}

export function UploadPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialValues = useMemo(() => {
    const rawTags = searchParams.get('tags') ?? '';
    const category = searchParams.get('category');
    const confidentiality = searchParams.get('confidentiality');

    return {
      title: searchParams.get('title') ?? '',
      description: searchParams.get('description') ?? '',
      tags: rawTags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
      category: isDocumentCategory(category) ? category : 'CORRESPONDANCE',
      confidentialityLevel: isConfidentialityLevel(confidentiality) ? confidentiality : 'INTERNE',
      returnTo: searchParams.get('returnTo') || '/documents',
    };
  }, [searchParams]);

  const hasPrefill =
    initialValues.title.length > 0 ||
    initialValues.description.length > 0 ||
    initialValues.tags.length > 0 ||
    initialValues.category !== 'CORRESPONDANCE' ||
    initialValues.confidentialityLevel !== 'INTERNE';

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Lien d'import copie");
    } catch {
      toast.error('Copie impossible');
    }
  };

  const clearPrefill = () => {
    navigate('/upload');
  };

  return (
    <div className="mx-auto max-w-6xl animate-fade-in space-y-5">
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <button type="button" onClick={() => navigate('/documents')} className="transition-colors hover:text-slate-300">
          Documents
        </button>
        <span className="opacity-40">/</span>
        <span className="text-slate-300">Import</span>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="page-title flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl" style={{ background: 'rgba(37,99,235,0.20)' }}>
              <Upload className="h-4 w-4 text-blue-400" />
            </span>
            Importer un document
          </h1>
          <p className="page-sub mt-1">Ajoutez un fichier, renseignez ses metadonnees et ouvrez directement sa fiche apres creation.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {hasPrefill && (
            <button type="button" onClick={clearPrefill} className="btn-secondary">
              <X className="h-4 w-4" />
              Reinitialiser le pre-remplissage
            </button>
          )}

          <button type="button" onClick={copyLink} className="btn-secondary">
            <Copy className="h-4 w-4" />
            Copier le lien
          </button>

          <button type="button" onClick={() => navigate('/documents')} className="btn-secondary">
            <FileText className="h-4 w-4" />
            Retour aux documents
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-4">
        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Lecture rapide</p>
          <p className="mt-2 text-2xl font-semibold text-white">{hasPrefill ? 'Pre-rempli' : 'Standard'}</p>
          <p className="mt-1 text-xs text-slate-400">
            {hasPrefill ? "Cette vue prepare deja certaines metadonnees d'import." : "Import libre avec redirection vers la fiche du document cree."}
          </p>
        </div>

        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Categorie</p>
          <p className="mt-2 text-lg font-semibold text-white">{CATEGORY_LABELS[initialValues.category]}</p>
          <p className="mt-1 text-xs text-slate-400">Valeur initiale appliquee au formulaire.</p>
        </div>

        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Confidentialite</p>
          <p className="mt-2 text-lg font-semibold text-white">{CONFIDENTIALITY_LABELS[initialValues.confidentialityLevel]}</p>
          <p className="mt-1 text-xs text-slate-400">Ajustable avant validation de l'import.</p>
        </div>

        <div className="card p-4">
          <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Tags predefinis</p>
          <p className="mt-2 text-2xl font-semibold text-white">{initialValues.tags.length}</p>
          <p className="mt-1 text-xs text-slate-400">Import partageable avec contexte deja prepare.</p>
        </div>
      </div>

      {hasPrefill && (
        <div className="card p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Pre-remplissage actif</p>
              <p className="mt-1 text-sm text-slate-300">Cette URL prepare deja une partie des metadonnees d'import.</p>
            </div>
            <button type="button" onClick={clearPrefill} className="btn-ghost h-9 px-3 text-xs">
              Retirer ce contexte
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {initialValues.title && <span className="badge-blue">Titre pre-rempli</span>}
            {initialValues.description && <span className="badge-blue">Description pre-remplie</span>}
            {initialValues.tags.length > 0 && <span className="badge-blue">{initialValues.tags.length} tags prepares</span>}
            {initialValues.category !== 'CORRESPONDANCE' && (
              <span className="badge-blue">Categorie : {CATEGORY_LABELS[initialValues.category]}</span>
            )}
            {initialValues.confidentialityLevel !== 'INTERNE' && (
              <span className="badge-blue">Confidentialite : {CONFIDENTIALITY_LABELS[initialValues.confidentialityLevel]}</span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="card p-6">
            <UploadForm initialValues={initialValues} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="mb-2 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-bold text-white">Bonnes pratiques</h2>
            </div>
            <ul className="space-y-2 text-xs leading-relaxed text-slate-400">
              <li>Choisissez le niveau de confidentialite avant l'envoi du fichier.</li>
              <li>Ajoutez des tags utiles pour accelerer la recherche et le classement.</li>
              <li>Un titre clair facilite le workflow, les rapports et l'audit.</li>
              <li>L'import abouti renvoie maintenant directement vers la fiche document.</li>
            </ul>
          </div>

          <div className="card p-5">
            <div className="mb-2 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-bold text-white">Lecture de la vue</h2>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              Cette page sert de point d'entree metier pour l'import. Elle accepte un pre-remplissage partageable par URL, puis ouvre la fiche du document cree pour
              poursuivre le traitement, l'IA ou le workflow.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
