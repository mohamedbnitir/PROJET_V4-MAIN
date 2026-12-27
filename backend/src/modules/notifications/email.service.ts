import nodemailer, { type Transporter } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';
import logger from '../../utils/logger';

export interface EmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
}

export interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export function getFrontendUrl(path = ''): string {
  const baseUrl = (process.env['FRONTEND_URL'] ?? 'http://localhost:3000').replace(/\/+$/, '');
  if (!path) return baseUrl;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

function baseLayout(content: string, title: string): string {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f5f5f5; margin: 0; padding: 0; }
    .container { max-width: 600px; margin: 40px auto; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
    .header { background: #1a56db; color: #fff; padding: 24px 32px; }
    .header h1 { margin: 0; font-size: 20px; font-weight: 600; }
    .body { padding: 32px; color: #333; line-height: 1.6; }
    .footer { background: #f9fafb; padding: 16px 32px; text-align: center; font-size: 12px; color: #6b7280; }
    .btn { display: inline-block; padding: 12px 24px; background: #1a56db; color: #fff; text-decoration: none; border-radius: 6px; font-weight: 600; margin: 16px 0; }
    .code { background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 4px; padding: 12px 20px; font-family: monospace; font-size: 22px; letter-spacing: 4px; text-align: center; margin: 16px 0; }
    .warning { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 12px 16px; margin: 16px 0; border-radius: 0 4px 4px 0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header"><h1>GED - Plateforme Documentaire</h1></div>
    <div class="body">${content}</div>
    <div class="footer">&copy; ${new Date().getFullYear()} DSI - Minist&egrave;re de l'&Eacute;ducation Nationale. Email automatique, ne pas r&eacute;pondre.</div>
  </div>
</body>
</html>`;
}

export const emailTemplates = {
  welcomeUser: (firstName: string, email: string, tempPassword: string): EmailOptions => ({
    to: email,
    subject: 'Bienvenue sur la Plateforme GED',
    html: baseLayout(
      `<p>Bonjour <strong>${firstName}</strong>,</p>
       <p>Votre compte a ete cree sur la Plateforme de Gestion Electronique de Documents.</p>
       <p>Vos identifiants de connexion :</p>
       <p><strong>Email :</strong> ${email}</p>
       <div class="code">${tempPassword}</div>
       <div class="warning">Changez votre mot de passe des votre premiere connexion.</div>
       <p>Pour acceder a la plateforme, cliquez ci-dessous :</p>
       <a class="btn" href="${getFrontendUrl('/login')}">Se connecter</a>`,
      'Bienvenue sur la GED'
    ),
    text: `Bienvenue ${firstName}. Email: ${email} | Mot de passe temporaire: ${tempPassword}`,
  }),

  loginAlert: (email: string, ipAddress: string): EmailOptions => ({
    to: email,
    subject: 'Nouvelle connexion detectee sur votre compte',
    html: baseLayout(
      `<p>Une nouvelle connexion a votre compte GED a ete detectee.</p>
       <p><strong>Adresse IP :</strong> ${ipAddress}</p>
       <p><strong>Date :</strong> ${new Date().toLocaleString('fr-FR')}</p>
       <div class="warning">Si vous n'etes pas a l'origine de cette connexion, contactez immediatement l'administrateur.</div>
       <a class="btn" href="${getFrontendUrl('/activity')}">Voir l'activite</a>`,
      'Alerte de connexion'
    ),
    text: `Nouvelle connexion depuis ${ipAddress} le ${new Date().toLocaleString('fr-FR')}`,
  }),

  accountLocked: (email: string, unlockAt: Date): EmailOptions => ({
    to: email,
    subject: 'Compte temporairement verrouille',
    html: baseLayout(
      `<p>Votre compte a ete temporairement verrouille suite a plusieurs tentatives de connexion echouees.</p>
       <p>Reessayez apres : <strong>${unlockAt.toLocaleString('fr-FR')}</strong></p>
       <div class="warning">Si vous n'etes pas a l'origine de ces tentatives, contactez l'administrateur.</div>
       <a class="btn" href="${getFrontendUrl('/login')}">Retour a la connexion</a>`,
      'Compte verrouille'
    ),
    text: `Compte verrouille jusqu'au ${unlockAt.toLocaleString('fr-FR')}`,
  }),

  documentApproved: (to: string, documentTitle: string, documentPath = '/documents'): EmailOptions => ({
    to,
    subject: `Document approuve : ${documentTitle}`,
    html: baseLayout(
      `<p>Votre document a ete <strong style="color:#059669">approuve</strong>.</p>
       <p><strong>Titre :</strong> ${documentTitle}</p>
       <p>Connectez-vous a la plateforme pour consulter votre document.</p>
       <a class="btn" href="${getFrontendUrl(documentPath)}">Voir le document</a>`,
      'Document approuve'
    ),
    text: `Votre document "${documentTitle}" a ete approuve.`,
  }),

  documentRejected: (to: string, documentTitle: string, reason: string, documentPath = '/documents'): EmailOptions => ({
    to,
    subject: `Document rejete : ${documentTitle}`,
    html: baseLayout(
      `<p>Votre document a ete <strong style="color:#dc2626">rejete</strong>.</p>
       <p><strong>Titre :</strong> ${documentTitle}</p>
       <p><strong>Motif :</strong> ${reason}</p>
       <p>Veuillez corriger le document et le soumettre a nouveau.</p>
       <a class="btn" href="${getFrontendUrl(documentPath)}">Modifier le document</a>`,
      'Document rejete'
    ),
    text: `Votre document "${documentTitle}" a ete rejete. Motif : ${reason}`,
  }),

  workflowSubmitted: (to: string, documentTitle: string, submitter: string, workflowPath = '/workflow'): EmailOptions => ({
    to,
    subject: `Document soumis pour validation : ${documentTitle}`,
    html: baseLayout(
      `<p>Un document a ete soumis pour votre validation :</p>
       <p><strong>Titre :</strong> ${documentTitle}</p>
       <p><strong>Soumis par :</strong> ${submitter}</p>
       <a class="btn" href="${getFrontendUrl(workflowPath)}">Examiner le document</a>`,
      'Document soumis'
    ),
    text: `Document "${documentTitle}" soumis par ${submitter} - en attente de validation.`,
  }),

  mfaCode: (to: string, code: string): EmailOptions => ({
    to,
    subject: 'Code de verification MFA',
    html: baseLayout(
      `<p>Votre code de verification :</p>
       <div class="code">${code}</div>
       <div class="warning">Ce code expire dans 5 minutes. Ne le partagez avec personne.</div>`,
      'Code MFA'
    ),
    text: `Votre code MFA : ${code} (valable 5 minutes)`,
  }),

  passwordReset: (to: string, resetUrl: string, firstName?: string): EmailOptions => ({
    to,
    subject: 'Reinitialisation de votre mot de passe',
    html: baseLayout(
      `<p>Bonjour${firstName ? ` <strong>${firstName}</strong>` : ''},</p>
       <p>Vous avez demande la reinitialisation de votre mot de passe sur la Plateforme GED.</p>
       <p>Cliquez sur le bouton ci-dessous pour definir un nouveau mot de passe :</p>
       <a class="btn" href="${resetUrl}">Reinitialiser mon mot de passe</a>
       <div class="warning">Ce lien expire dans <strong>1 heure</strong>. Si vous n'etes pas a l'origine de cette demande, ignorez cet email.</div>
       <p style="font-size:12px;color:#6b7280;margin-top:16px;">Lien direct : ${resetUrl}</p>`,
      'Reinitialisation du mot de passe'
    ),
    text: `Reinitialisez votre mot de passe : ${resetUrl} (valable 1 heure)`,
  }),
};

class EmailService {
  private transporter: Transporter<SMTPTransport.SentMessageInfo> | null = null;
  private initialized = false;

  private init(): boolean {
    if (this.initialized) return this.transporter !== null;

    const smtpHost = process.env['SMTP_HOST'];
    const smtpPort = parseInt(process.env['SMTP_PORT'] ?? '587', 10);
    const smtpUser = process.env['SMTP_USER'] || undefined;
    const smtpPass = process.env['SMTP_PASSWORD'] || process.env['SMTP_PASS'] || undefined;

    if (!smtpHost) {
      logger.warn('[Email] SMTP non configure (SMTP_HOST manquant) - les emails seront loggues uniquement');
      this.initialized = true;
      return false;
    }

    try {
      this.transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: smtpUser && smtpPass ? { user: smtpUser, pass: smtpPass } : undefined,
        tls: { rejectUnauthorized: process.env['NODE_ENV'] === 'production' },
      });

      this.initialized = true;
      logger.info('[Email] Service SMTP initialise');
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('[Email] Echec d\'initialisation SMTP', { error: message });
      this.initialized = true;
      return false;
    }
  }

  async send(options: EmailOptions): Promise<EmailResult> {
    const isReady = this.init();
    const fromName = process.env['SMTP_FROM_NAME'] ?? 'GED Platform';
    const fromEmail = process.env['SMTP_FROM_EMAIL'] ?? process.env['SMTP_USER'] ?? 'noreply@ged.gov.ma';
    const from = `"${fromName}" <${fromEmail}>`;

    if (!isReady || !this.transporter) {
      const recipients = Array.isArray(options.to) ? options.to.join(', ') : options.to;
      logger.info(`[Email] (DEV) To: ${recipients} | Subject: ${options.subject}`);
      return { success: true, messageId: `dev-${Date.now()}` };
    }

    try {
      const info = await this.transporter.sendMail({
        from,
        to: Array.isArray(options.to) ? options.to.join(', ') : options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      logger.info(`[Email] Envoye - MessageId: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('[Email] Echec d\'envoi', { error: message, subject: options.subject });
      return { success: false, error: message };
    }
  }

  async sendMany(emails: EmailOptions[]): Promise<EmailResult[]> {
    return Promise.all(emails.map((email) => this.send(email)));
  }

  async verify(): Promise<boolean> {
    if (!this.init() || !this.transporter) return false;
    try {
      await this.transporter.verify();
      logger.info('[Email] Connexion SMTP verifiee');
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.error('[Email] Verification SMTP echouee', { error: message });
      return false;
    }
  }
}

export const emailService = new EmailService();
export default emailService;
