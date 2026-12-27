import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle, Eye, EyeOff, Lock } from 'lucide-react';

import { authService } from '@/services/authService';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const passwordChecks = useMemo(
    () => [
      { label: 'Au moins 8 caracteres', ok: password.length >= 8 },
      { label: 'Une majuscule', ok: /[A-Z]/.test(password) },
      { label: 'Une minuscule', ok: /[a-z]/.test(password) },
      { label: 'Un chiffre', ok: /\d/.test(password) },
    ],
    [password]
  );

  const passwordValid = passwordChecks.every((item) => item.ok);
  const passwordsMatch = password === confirm && confirm.length > 0;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!passwordValid) {
      setError('Le mot de passe doit contenir au moins 8 caracteres, une majuscule, une minuscule et un chiffre.');
      return;
    }

    if (!passwordsMatch) {
      setError('Les mots de passe ne correspondent pas.');
      return;
    }

    if (!token) {
      setError('Token de reinitialisation manquant. Veuillez utiliser le lien recu par email.');
      return;
    }

    setIsLoading(true);
    try {
      await authService.resetPassword(token, password);
      setSuccess(true);
    } catch {
      setError('Le lien de reinitialisation est invalide ou a expire. Veuillez en demander un nouveau.');
    } finally {
      setIsLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-950 px-6 py-12">
        <div className="w-full max-w-sm animate-fade-in text-center">
          <p className="mb-2 text-xl font-bold text-rose-400">Lien invalide</p>
          <p className="mb-6 text-sm text-slate-400">Ce lien de reinitialisation est invalide. Veuillez demander un nouveau lien.</p>
          <Link to="/forgot-password" className="btn-primary inline-block">
            Demander un nouveau lien
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 px-6 py-12">
      <div className="w-full max-w-sm animate-fade-in">
        <div className="mb-8 flex items-center justify-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)' }}>
            <span className="text-sm font-extrabold text-white">GED</span>
          </div>
          <p className="text-base font-bold text-white">Plateforme documentaire</p>
        </div>

        {!success ? (
          <>
            <h2 className="mb-1 text-2xl font-bold text-white">Nouveau mot de passe</h2>
            <p className="mb-8 text-sm text-slate-400">Choisissez un mot de passe securise pour votre compte.</p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Nouveau mot de passe</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••••••"
                    className="input pl-10 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((value) => !value)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition-colors hover:text-slate-300"
                  >
                    {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {password.length > 0 && (
                  <div className="mt-3 space-y-2">
                    <div className="flex gap-1.5">
                      {passwordChecks.map((item) => (
                        <div
                          key={item.label}
                          className="h-1 flex-1 rounded-full transition-colors"
                          style={{ background: item.ok ? '#22c55e' : 'rgba(255,255,255,0.1)' }}
                        />
                      ))}
                    </div>
                    <div className="grid gap-1">
                      {passwordChecks.map((item) => (
                        <p key={item.label} className={`text-[11px] ${item.ok ? 'text-emerald-400' : 'text-slate-500'}`}>
                          {item.label}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="label">Confirmer le mot de passe</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={confirm}
                    onChange={(event) => setConfirm(event.target.value)}
                    placeholder="••••••••••••"
                    className="input pl-10"
                    required
                  />
                </div>
                {confirm.length > 0 && !passwordsMatch && (
                  <p className="mt-1 text-[11px] text-rose-400">Les mots de passe ne correspondent pas.</p>
                )}
              </div>

              {error && <p className="alert-error text-xs">{error}</p>}

              <button type="submit" disabled={isLoading || !passwordValid || !passwordsMatch} className="btn-primary mt-2 w-full">
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                    Reinitialisation en cours...
                  </span>
                ) : (
                  'Reinitialiser le mot de passe'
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
            <h2 className="mb-2 text-2xl font-bold text-white">Mot de passe reinitialise</h2>
            <p className="mb-6 text-sm text-slate-400">
              Votre mot de passe a ete modifie avec succes. Vous pouvez maintenant vous connecter.
            </p>
            <button onClick={() => navigate('/login')} className="btn-primary w-full">
              Se connecter
            </button>
          </div>
        )}

        <Link to="/login" className="mt-6 flex items-center justify-center gap-2 text-sm text-blue-400 transition-colors hover:text-blue-300">
          <ArrowLeft className="h-4 w-4" />
          Retour a la connexion
        </Link>
      </div>
    </div>
  );
}
