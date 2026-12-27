import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';

interface Props {
  onSubmit: (email: string, password: string) => Promise<void>;
  isLoading: boolean;
}

function getErrorMessage(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const maybeError = err as {
      message?: string;
      response?: { data?: { message?: string; error?: string } };
    };

    return (
      maybeError.response?.data?.message ||
      maybeError.response?.data?.error ||
      maybeError.message ||
      'Identifiants incorrects. Veuillez reessayer.'
    );
  }

  return 'Identifiants incorrects. Veuillez reessayer.';
}

export function LoginForm({ onSubmit, isLoading }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(() => {
    const normalizedEmail = email.trim();
    const normalizedPassword = password.trim();
    return normalizedEmail.length > 3 && normalizedPassword.length > 0 && !isLoading;
  }, [email, password, isLoading]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    try {
      await onSubmit(email.trim(), password);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="label" htmlFor="email">
          Adresse email
        </label>
        <div className="relative">
          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            id="email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="prenom.nom@men.gov.ma"
            className="input pl-10"
            autoComplete="email"
            required
            aria-invalid={Boolean(error) || undefined}
          />
        </div>
      </div>

      <div>
        <label className="label" htmlFor="password">
          Mot de passe
        </label>
        <div className="relative">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            id="password"
            type={showPwd ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="••••••••••••"
            className="input pl-10 pr-10"
            autoComplete="current-password"
            required
            aria-invalid={Boolean(error) || undefined}
          />
          <button
            type="button"
            onClick={() => setShowPwd((value) => !value)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 transition-colors hover:text-slate-300"
            aria-label={showPwd ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {error && <p className="alert-error text-xs">{error}</p>}

      <button type="submit" disabled={!canSubmit} className="btn-primary mt-2 w-full">
        {isLoading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            Connexion en cours...
          </span>
        ) : (
          'Se connecter'
        )}
      </button>

      <div className="mt-2 flex justify-end">
        <Link to="/forgot-password" className="text-xs text-primary-300 transition-colors hover:text-primary-200">
          Mot de passe oublie ?
        </Link>
      </div>

      <p className="mt-3 text-center text-xs text-slate-500">
        Acces reserve aux agents du Ministere de l'Education Nationale.
      </p>
    </form>
  );
}
