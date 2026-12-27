import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Smartphone } from 'lucide-react';

import { MFAForm } from '@/components/auth/MFAForm';
import { useAuth } from '@/hooks/useAuth';

import logoMinistere from '@/assets/logo-ministere.png';

export function MFAPage() {
  const { pendingMFA, verifyMFA } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  if (!pendingMFA) {
    return <Navigate to="/login" replace />;
  }

  const handleSubmit = async (token: string) => {
    setIsLoading(true);
    try {
      await verifyMFA(token);
      navigate('/', { replace: true });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -top-24 left-1/2 h-80 w-[56rem] -translate-x-1/2 rounded-full bg-primary-600/15 blur-3xl" />
        <div className="absolute -bottom-24 right-1/3 h-72 w-[48rem] rounded-full bg-ged-cyan/10 blur-3xl" />
      </div>

      <div className="relative mx-auto grid min-h-screen max-w-6xl grid-cols-1 items-center gap-10 px-6 py-10 lg:grid-cols-2">
        <div className="hidden lg:block">
          <div className="mb-8 flex items-center gap-4">
            <div className="h-14 w-14 overflow-hidden rounded-2xl bg-white/5 p-2 ring-1 ring-white/10 shadow-card">
              <img src={logoMinistere} alt="Logo Ministere" className="h-full w-full object-contain" />
            </div>

            <div>
              <p className="text-xs uppercase tracking-widest text-slate-300/80">Ministere de l'Education Nationale</p>
              <h1 className="text-2xl font-semibold tracking-tight">Verification multifacteur</h1>
              <p className="mt-1 text-sm text-slate-300">Derniere etape avant l'acces a la plateforme documentaire.</p>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur shadow-card">
            <h2 className="text-3xl font-extrabold leading-tight text-white">
              Validation MFA
              <span className="block bg-gradient-to-r from-primary-300 to-ged-cyan bg-clip-text text-transparent">
                securisee et tracee
              </span>
            </h2>

            <p className="mt-3 text-sm leading-relaxed text-slate-300">
              Entrez le code genere par votre application d'authentification pour finaliser la connexion. Cette etape renforce la securite des acces sensibles.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-3">
              <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/20 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600/15 ring-1 ring-primary-400/20">
                  <Smartphone className="h-4 w-4 text-primary-300" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Code a 6 chiffres</p>
                  <p className="text-xs text-slate-400">Google Authenticator, Authy ou toute application compatible TOTP.</p>
                </div>
              </div>

              <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-black/20 p-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 ring-1 ring-emerald-400/20">
                  <ShieldCheck className="h-4 w-4 text-emerald-300" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">Connexion protegee</p>
                  <p className="text-xs text-slate-400">La verification MFA s'inscrit dans les controles de securite et de tracabilite de la plateforme.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:justify-self-end">
          <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
            <div className="h-12 w-12 overflow-hidden rounded-2xl bg-white/5 p-2 ring-1 ring-white/10">
              <img src={logoMinistere} alt="Logo Ministere" className="h-full w-full object-contain" />
            </div>
            <div>
              <p className="text-sm font-semibold leading-tight text-white">Verification MFA</p>
              <p className="text-xs text-slate-400">GED - Plateforme documentaire</p>
            </div>
          </div>

          <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-6 backdrop-blur shadow-card">
            <h2 className="text-2xl font-bold text-white">Entrez votre code MFA</h2>
            <p className="mt-1 text-sm text-slate-300">Saisissez le code temporaire genere par votre application d'authentification.</p>

            <div className="mt-6">
              <MFAForm onSubmit={handleSubmit} isLoading={isLoading} />
            </div>

            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="mt-6 flex items-center justify-center gap-2 text-sm text-blue-400 transition-colors hover:text-blue-300"
            >
              <ArrowLeft className="h-4 w-4" />
              Retour a la connexion
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
