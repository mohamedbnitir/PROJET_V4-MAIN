import { useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface Props {
  onSubmit: (token: string) => Promise<void>;
  isLoading: boolean;
}

export function MFAForm({ onSubmit, isLoading }: Props) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [error, setError] = useState('');
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const nextDigits = [...digits];
    nextDigits[index] = value.slice(-1);
    setDigits(nextDigits);

    if (value && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      inputs.current[index - 1]?.focus();
    }

    if (event.key === 'ArrowRight' && index < 5) {
      inputs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: React.ClipboardEvent) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);

    if (pasted.length === 6) {
      setDigits(pasted.split(''));
      inputs.current[5]?.focus();
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    const token = digits.join('');
    if (token.length < 6) {
      setError('Veuillez entrer les 6 chiffres du code MFA.');
      return;
    }

    try {
      await onSubmit(token);
    } catch {
      setError('Code invalide ou expire.');
      setDigits(Array(6).fill(''));
      inputs.current[0]?.focus();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: 'rgba(37,99,235,0.15)' }}>
          <ShieldCheck className="h-7 w-7 text-blue-400" />
        </div>
        <p className="text-xs text-slate-400">
          Entrez le code a 6 chiffres genere par votre application d'authentification.
        </p>
      </div>

      <div className="flex justify-center gap-3" onPaste={handlePaste}>
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              inputs.current[index] = element;
            }}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={digit}
            onChange={(event) => handleChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            className="h-12 w-10 rounded-xl border text-center text-lg font-bold text-white transition-all duration-150"
            style={{
              background: digit ? 'rgba(37,99,235,0.20)' : 'rgba(255,255,255,0.05)',
              borderColor: digit ? 'rgba(59,130,246,0.60)' : 'rgba(255,255,255,0.12)',
              caretColor: '#60a5fa',
            }}
          />
        ))}
      </div>

      {error && <p className="alert-error text-center text-xs">{error}</p>}

      <button type="submit" disabled={isLoading || digits.join('').length < 6} className="btn-primary w-full">
        {isLoading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            Verification en cours...
          </span>
        ) : (
          'Verifier le code'
        )}
      </button>
    </form>
  );
}
