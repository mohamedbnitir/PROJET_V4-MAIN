const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "L'email est requis";
  if (!EMAIL_RE.test(trimmed)) return "Format d'email invalide";
  return null;
}

export function validatePassword(value: string): string | null {
  if (!value) return 'Le mot de passe est requis';
  if (value.length < 8) return 'Minimum 8 caracteres requis';
  if (!/[A-Z]/.test(value)) return 'Ajoutez au moins une majuscule';
  if (!/[a-z]/.test(value)) return 'Ajoutez au moins une minuscule';
  if (!/\d/.test(value)) return 'Ajoutez au moins un chiffre';
  return null;
}

export function validateProfileName(value: string, label: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `${label} requis`;
  if (trimmed.length > 100) return `${label} trop long (max 100 caracteres)`;
  return null;
}

export function validateMessageBody(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Le message ne peut pas etre vide';
  if (trimmed.length > 4000) return 'Message trop long (max 4000 caracteres)';
  return null;
}
