import { ArrowLeft, BarChart3, FileText, GitBranch, Home, Search, ShieldCheck, Sparkles } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';

import { usePermissions } from '@/hooks/usePermissions';

type QuickLink = {
  label: string;
  description: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
};

export function NotFoundPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { canApproveWorkflow, canUseAITools, canViewAudit, canViewReports } = usePermissions();

  const quickLinks: QuickLink[] = [
    {
      label: 'Documents',
      description: 'Revenir a la base documentaire et relancer votre navigation.',
      to: '/documents',
      icon: FileText,
    },
    {
      label: 'Recherche',
      description: 'Retrouver rapidement un document ou une vue utile.',
      to: '/documents',
      icon: Search,
    },
    ...(canApproveWorkflow
      ? [
          {
            label: 'Workflow',
            description: 'Retrouver les validations en attente ou les parcours IA.',
            to: '/workflow?filter=all',
            icon: GitBranch,
          },
        ]
      : []),
    ...(canViewReports
      ? [
          {
            label: 'Rapports',
            description: 'Retourner aux indicateurs et vues analytiques du projet.',
            to: '/reports',
            icon: BarChart3,
          },
        ]
      : []),
    ...(canViewAudit
      ? [
          {
            label: 'Audit',
            description: "Verifier les traces et l'historique des evenements.",
            to: '/audit',
            icon: ShieldCheck,
          },
        ]
      : []),
    ...(canUseAITools
      ? [
          {
            label: 'Outils IA',
            description: "Revenir vers l'analyse, l'OCR et la recherche semantique.",
            to: '/ai',
            icon: Sparkles,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -top-24 left-1/2 h-80 w-[56rem] -translate-x-1/2 rounded-full bg-primary-600/15 blur-3xl" />
        <div className="absolute -bottom-24 right-1/4 h-72 w-[48rem] rounded-full bg-ged-cyan/10 blur-3xl" />
      </div>

      <div className="relative mx-auto flex min-h-screen max-w-5xl items-center px-4 py-12">
        <div className="w-full space-y-6">
          <div className="text-center">
            <p className="mb-4 text-7xl font-bold text-blue-400">404</p>
            <h1 className="mb-2 text-3xl font-bold text-white">Page introuvable</h1>
            <p className="mx-auto max-w-2xl text-sm text-slate-400">
              La page demandee n'existe pas, a ete deplacee, ou l'URL est incomplete. Nous pouvons vous ramener rapidement vers un module utile de la plateforme.
            </p>
            <p className="mt-3 text-xs text-slate-500">
              URL demandee : <span className="text-slate-300">{location.pathname}</span>
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card p-4">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Contexte</p>
              <p className="mt-2 text-lg font-semibold text-white">Navigation interrompue</p>
              <p className="mt-1 text-xs text-slate-400">La route actuelle ne correspond a aucun ecran disponible.</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Action rapide</p>
              <p className="mt-2 text-lg font-semibold text-white">Revenir a l'accueil</p>
              <p className="mt-1 text-xs text-slate-400">Point d'entree le plus sur pour repartir.</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Orientation</p>
              <p className="mt-2 text-lg font-semibold text-white">{quickLinks.length} modules proposes</p>
              <p className="mt-1 text-xs text-slate-400">Liens adaptes a ce qui est le plus utile dans votre espace.</p>
            </div>
            <div className="card p-4">
              <p className="text-xs uppercase tracking-[0.24em] text-slate-500">Lecture de la vue</p>
              <p className="mt-2 text-lg font-semibold text-white">Assistance de navigation</p>
              <p className="mt-1 text-xs text-slate-400">Cette page sert de pont vers les vrais parcours metier du projet.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button className="btn-secondary" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-4 w-4" />
              Retour
            </button>
            <button className="btn-primary" onClick={() => navigate('/')}>
              <Home className="h-4 w-4" />
              Accueil
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {quickLinks.map(({ label, description, to, icon: Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => navigate(to)}
                className="card p-5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-blue-500/20 hover:bg-white/[0.05]"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{label}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{description}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
