import { Request, Response, NextFunction } from 'express';

const HTML_ENTITY_MAP: Record<string, string> = {
  '<': '&lt;',
  '>': '&gt;',
  '`': '&#96;',
};
const HTML_ESCAPE_RE = /[<>`]/g;

const DANGEROUS_PATTERNS = [
  /javascript\s*:/gi,
  /vbscript\s*:/gi,
  /data\s*:\s*text\/html/gi,
  /\bon[a-z]+\s*=/gi,
  /<\s*script/gi,
  /<\s*iframe/gi,
  /<\s*object/gi,
  /<\s*embed/gi,
  /<\s*svg[\s>]/gi,
  /<\s*math[\s>]/gi,
  /expression\s*\(/gi,
  /-moz-binding\s*:/gi,
];

const escapeHtml = (str: unknown): string => {
  if (str == null || typeof str !== 'string') return String(str ?? '');
  let cleaned = str;
  for (const pattern of DANGEROUS_PATTERNS) {
    cleaned = cleaned.replace(pattern, '');
  }
  return cleaned.replace(HTML_ESCAPE_RE, (char) => HTML_ENTITY_MAP[char] ?? char);
};

// Champs sensibles à ne pas modifier (mots de passe, jetons JWT/MFA/reset)
const SKIP_SANITIZE_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'confirmPassword',
  'token',
  'refreshToken',
  'pendingToken',
  'totpToken',
  'secret',
  'otpauthUrl',
]);

const sanitizeObject = (obj: unknown, depth = 0, parentKey?: string): unknown => {
  if (depth > 20) return obj;
  if (obj == null) return obj;
  if (typeof obj === 'string') {
    // Ne pas échapper les mots de passe — bcrypt a besoin de la valeur brute
    if (parentKey && SKIP_SANITIZE_KEYS.has(parentKey)) return obj;
    return escapeHtml(obj);
  }
  if (Array.isArray(obj)) return obj.map((item) => sanitizeObject(item, depth + 1, parentKey));
  if (typeof obj === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      const safeKey = SKIP_SANITIZE_KEYS.has(k) ? k : escapeHtml(k);
      sanitized[safeKey] = sanitizeObject(v, depth + 1, k);
    }
    return sanitized;
  }
  return obj;
};

export const sanitize = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body) as Request['body'];
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query) as Request['query'];
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params) as Request['params'];
  }
  next();
};
