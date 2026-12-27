import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle, Mail, ShieldCheck } from 'lucide-react';

import { authService } from '@/services/authService';

import logoMinistere from '@/assets/logo-ministere.png';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const emailHint = useMemo(() => email.trim(), [email]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      await authService.forgotPassword(email.trim());
      setSent(true);
    } catch {
      setError('Une erreur est survenue. Veuillez reessayer.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy-950 text-slate-100">
      <div className="pointer-events-none fixed inset-0">
        <div className="absolute -top-24 left-1/3 h-80 w-[52rem] rounded-full bg-primary-600/15 blur-3xl" />
        <div className="absolute -bottom-24 right-1/4 h-80 w-[52rem] rounded-full bg-ged-cyan/10 blur-3xl" />
      </div>

      <div className="relative mx-auto grid min-h-screen max-w-6xl grid-cols-1 lg:grid-cols-2">
        <div className="relative hidden overflow-hidden lg:flex items-center">
          <div className="absolute inset-0 bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950" />
          <div className="relative z-10 px-12">
            <div className="mb-10 flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10">
                <img src={logoMinistere} alt="Logo Ministere" className="h-10 w-10 object-contain" />
              </div>
              <div>
                <p className="text-lg font-bold leading-tight text-white">Ministere de l'Education Nationale</p>
                <p className="text-sm text-blue-300">GED - Plateforme documentaire</p>
              </div>
            </div>

            <h1 className="text-4xl font-extrabold leading-tight text-white">
              Reinitialisation
              <span className="block bg-gradient-to-r from-primary-300 to-ged-cyan bg-clip-text text-transparent">
                securisee
              </span>
            </h1>

            <p className="mt-4 max-w-md leading-relaxed text-slate-400">
              Un lien de reinitialisation sera envoye si le compte existe. Le parcours reste journalise et protege par les mecanismes de securite de la plateforme.
            </p>

            <div className="mt-8 flex items-center gap-2 text-xs text-slate-400">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Conformite, audit et securite renforcee
            </div>
          </div>
        </div>

        <div className="flex items-center justify-center px-6 py-12">
          <div className="w-full max-w-sm animate-fade-in">
            <div className="mb-8 flex items-center justify-center gap-3 lg:hidden">
              <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10">
                <img src={logoMinistere} alt="Logo Ministere" className="h-8 w-8 object-contain" />
              </div>
              <p className="text-base font-bold text-white">GED - Plateforme</p>
            </div>

            {!sent ? (
              <>
                <h2 className="mb-1 text-2xl font-bold text-white">Mot de passe oublie</h2>
                <p className="mb-8 text-sm text-slate-400">
                  Entrez votre adresse email pour recevoir un lien de reinitialisation.
                </p>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="label">Adresse email</label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder="prenom.nom@men.gov.ma"
                        className="input pl-10"
                        autoComplete="email"
                        required
                      />
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Exemple : <span className="text-slate-400">prenom.nom@men.gov.ma</span>
                    </p>
                  </div>

                  {error && <p className="alert-error text-xs">{error}</p>}

                  <button type="submit" disabled={isLoading || !email.trim()} className="btn-primary mt-2 w-full">
                    {isLoading ? (
                      <span className="flex items-center justify-center gap-2">
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                        </svg>
                        Envoi en cours...
                      </span>
                    ) : (
                      'Envoyer le lien'
                    )}
                  </button>
                </form>
              </>
            ) : (
              <div className="text-center">
                <div className="mb-4 flex justify-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full" style={{ background: 'rgba(34,197,94,0.15)' }}>
                    <CheckCircle className="h-7 w-7 text-emerald-400" />
                  </div>
                </div>
                <h2 className="mb-2 text-2xl font-bold text-white">Email envoye</h2>
                <p className="mb-6 text-sm text-slate-400">
                  Si un compte existe avec l'adresse <strong className="text-slate-300">{emailHint || '...'}</strong>, vous recevrez un lien de reinitialisation.
                </p>
                <p className="text-xs text-slate-500">Pensez a verifier votre dossier spam si vous ne voyez rien arriver.</p>
              </div>
            )}

            <Link to="/login" className="mt-6 flex items-center justify-center gap-2 text-sm text-blue-400 transition-colors hover:text-blue-300">
              <ArrowLeft className="h-4 w-4" />
              Retour a la connexion
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
