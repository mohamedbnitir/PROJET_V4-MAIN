import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Settings, Lock, Shield, Bell, Copy, CheckCircle2, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';

import { useAuth } from '@/hooks/useAuth';
import { authService } from '@/services/authService';
import { notificationService } from '@/services/notificationService';
import type { NotificationItem, NotificationPreferences } from '@/types/notification.types';
import { ROLE_LABELS } from '@/utils/constants';
import { cn } from '@/utils/helpers';
import { validatePassword } from '@/utils/validators';

type SettingsTab = 'account' | 'security' | 'notifications';

const SETTINGS_TABS: SettingsTab[] = ['account', 'security', 'notifications'];

export function SettingsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, loadUser } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChanging, setIsChanging] = useState(false);
  const [error, setError] = useState('');
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);
  const [recentUnread, setRecentUnread] = useState<NotificationItem[]>([]);
  const [isLoadingRecentUnread, setIsLoadingRecentUnread] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<{ secret: string; otpauthUrl: string; qrData: string } | null>(null);
  const [mfaToken, setMfaToken] = useState('');
  const [isPreparingMFA, setIsPreparingMFA] = useState(false);
  const [isSavingMFA, setIsSavingMFA] = useState(false);
  const urlTab = searchParams.get('tab');
  const activeTab: SettingsTab = SETTINGS_TABS.includes(urlTab as SettingsTab) ? (urlTab as SettingsTab) : 'account';

  useEffect(() => {
    notificationService
      .getPreferences()
      .then(setPreferences)
      .catch(() => {});

    setIsLoadingRecentUnread(true);
    notificationService
      .list({ unread: true, limit: 3 })
      .then((result) => setRecentUnread(result.data))
      .catch(() => {})
      .finally(() => setIsLoadingRecentUnread(false));
  }, []);

  const setActiveTab = (tab: SettingsTab) => {
    const nextParams = new URLSearchParams(searchParams);
    if (tab === 'account') {
      nextParams.delete('tab');
    } else {
      nextParams.set('tab', tab);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleChangePassword = async () => {
    setError('');
    if (!currentPassword) {
      setError('Le mot de passe actuel est requis');
      return;
    }

    const pwErr = validatePassword(newPassword);
    if (pwErr) {
      setError(pwErr);
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Les mots de passe ne correspondent pas');
      return;
    }

    setIsChanging(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      toast.success('Mot de passe mis a jour');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Erreur');
    } finally {
      setIsChanging(false);
    }
  };

  const handleTogglePreference = async (key: keyof Omit<NotificationPreferences, 'userId' | 'updatedAt'>) => {
    if (!preferences) return;

    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    setIsSavingPrefs(true);

    try {
      const updated = await notificationService.updatePreferences({
        [key]: next[key],
      });
      setPreferences(updated ?? next);
      toast.success('Preferences mises a jour');
    } catch {
      setPreferences(preferences);
      toast.error('Erreur lors de la mise a jour des preferences');
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleBulkPreferences = async (enabled: boolean) => {
    if (!preferences) return;

    const payload = {
      emailEnabled: enabled,
      inAppEnabled: enabled,
      docApprovedNotif: enabled,
      docRejectedNotif: enabled,
      workflowNotif: enabled,
      securityNotif: enabled,
    };

    const previous = preferences;
    const next = { ...preferences, ...payload };
    setPreferences(next);
    setIsSavingPrefs(true);

    try {
      const updated = await notificationService.updatePreferences(payload);
      setPreferences(updated ?? next);
      toast.success(enabled ? 'Toutes les notifications ont ete activees' : 'Toutes les notifications ont ete desactivees');
    } catch {
      setPreferences(previous);
      toast.error('Erreur lors de la mise a jour des preferences');
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleCopySettingsLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Lien des parametres copie');
    } catch {
      toast.error('Impossible de copier le lien');
    }
  };

  const handleCopyText = async (value: string, successMessage: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(successMessage);
    } catch {
      toast.error('Impossible de copier cette information');
    }
  };

  const notificationSummary = useMemo(() => {
    if (!preferences) return null;

    const enabledFlags = [
      preferences.emailEnabled,
      preferences.inAppEnabled,
      preferences.docApprovedNotif,
      preferences.docRejectedNotif,
      preferences.workflowNotif,
      preferences.securityNotif,
    ];

    return {
      enabledCount: enabledFlags.filter(Boolean).length,
      totalCount: enabledFlags.length,
      securityEnabled: preferences.securityNotif,
    };
  }, [preferences]);

  const handlePrepareMFA = async () => {
    setIsPreparingMFA(true);
    try {
      const setup = await authService.setupMFA();
      setMfaSetup(setup);
      setMfaToken('');
      toast.success('Configuration MFA prete');
    } catch {
      toast.error('Impossible de preparer la MFA');
    } finally {
      setIsPreparingMFA(false);
    }
  };

  const handleEnableMFA = async () => {
    if (!mfaToken.trim()) {
      toast.error('Le code MFA est requis');
      return;
    }

    setIsSavingMFA(true);
    try {
      await authService.enableMFA(mfaToken.trim());
      await loadUser();
      setMfaSetup(null);
      setMfaToken('');
      toast.success('MFA activee');
    } catch {
      toast.error("Impossible d'activer la MFA");
    } finally {
      setIsSavingMFA(false);
    }
  };

  const handleDisableMFA = async () => {
    if (!mfaToken.trim()) {
      toast.error('Le code MFA est requis');
      return;
    }

    setIsSavingMFA(true);
    try {
      await authService.disableMFA(mfaToken.trim());
      await loadUser();
      setMfaSetup(null);
      setMfaToken('');
      toast.success('MFA desactivee');
    } catch {
      toast.error('Impossible de desactiver la MFA');
    } finally {
      setIsSavingMFA(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 animate-fade-in">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div>
        <h1 className="page-title flex items-center gap-2.5">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'rgba(37,99,235,0.15)' }}
          >
            <Settings className="h-4.5 w-4.5 text-blue-400" />
          </div>
          Parametres
        </h1>
        <p className="page-sub mt-1">Gerez votre compte et vos preferences</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleCopySettingsLink} className="btn-ghost h-10 px-4">
            <Copy className="h-4 w-4" />
            Copier le lien
          </button>
          <button type="button" onClick={() => setActiveTab('security')} className="btn-ghost h-10 px-4">
            <Shield className="h-4 w-4" />
            Ouvrir securite
          </button>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <button
          type="button"
          onClick={() => setActiveTab('account')}
          className={cn(
            'rounded-2xl border px-4 py-3 text-left transition',
            activeTab === 'account' ? 'border-blue-500/50 bg-blue-500/10' : 'border-white/8 bg-white/[0.03] hover:bg-white/[0.05]'
          )}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Compte</p>
          <p className="mt-1 text-sm font-semibold text-white">{user?.email ?? '-'}</p>
          <p className="mt-1 text-xs text-slate-400">{user?.role ? ROLE_LABELS[user.role] : 'Profil non charge'}</p>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('security')}
          className={cn(
            'rounded-2xl border px-4 py-3 text-left transition',
            activeTab === 'security' ? 'border-blue-500/50 bg-blue-500/10' : 'border-white/8 bg-white/[0.03] hover:bg-white/[0.05]'
          )}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Securite</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {user?.mfaEnabled ? 'MFA activee' : 'MFA a renforcer'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {user?.mfaEnabled ? 'Votre compte a une seconde couche de protection.' : 'Activez la MFA pour renforcer le compte.'}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={cn(
            'rounded-2xl border px-4 py-3 text-left transition',
            activeTab === 'notifications' ? 'border-blue-500/50 bg-blue-500/10' : 'border-white/8 bg-white/[0.03] hover:bg-white/[0.05]'
          )}
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Notifications</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {notificationSummary ? `${notificationSummary.enabledCount}/${notificationSummary.totalCount} regles actives` : 'Chargement...'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {recentUnread.length > 0 ? `${recentUnread.length} notification(s) non lue(s)` : 'Aucune alerte non lue recente'}
          </p>
        </button>
      </div>

      {activeTab === 'account' && (
      <div className="card p-6 space-y-4">
        <h2 className="text-lg font-semibold text-white">Informations du compte</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <InfoRow label="Email" value={user?.email ?? '-'} />
          <InfoRow label="Role" value={user?.role ? ROLE_LABELS[user.role] : '-'} />
          <InfoRow label="Prenom" value={user?.firstName ?? '-'} />
          <InfoRow label="Nom" value={user?.lastName ?? '-'} />
        </div>
        <div className="flex items-center gap-2 pt-2">
          <Shield className="h-4 w-4 text-slate-500" />
          <span className="text-sm text-slate-400">
            MFA:{' '}
            {user?.mfaEnabled ? (
              <span className="font-medium text-emerald-400">Activee</span>
            ) : (
              <span className="text-slate-500">Desactivee</span>
            )}
          </span>
        </div>
      </div>
      )}

      {activeTab === 'security' && (
      <div className="card p-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Protection MFA</p>
            <p className="mt-2 text-sm font-semibold text-white">
              {user?.mfaEnabled ? 'Activee' : 'Desactivee'}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {user?.mfaEnabled
                ? 'Votre compte profite deja d une verification supplementaire.'
                : 'La MFA reste le prochain palier logique pour securiser l acces.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {!user?.mfaEnabled ? (
                <button
                  type="button"
                  onClick={handlePrepareMFA}
                  disabled={isPreparingMFA || isSavingMFA}
                  className="btn-ghost h-9 px-3 text-xs"
                >
                  {isPreparingMFA ? 'Preparation...' : 'Preparer la MFA'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMfaSetup(null);
                    setMfaToken('');
                  }}
                  className="btn-ghost h-9 px-3 text-xs"
                >
                  Reinitialiser le panneau
                </button>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Signal securite</p>
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-white">
              {user?.mfaEnabled ? (
                <><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Compte bien protege</>
              ) : (
                <><AlertTriangle className="h-4 w-4 text-amber-400" /> Renforcement recommande</>
              )}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              {notificationSummary?.securityEnabled
                ? 'Les notifications de securite sont actives.'
                : 'Les notifications de securite sont desactivees.'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Gestion MFA</p>
              <p className="mt-1 text-sm text-slate-400">
                {user?.mfaEnabled
                  ? "Verifiez votre code temporaire pour desactiver la MFA si necessaire."
                  : "Scannez le QR code, puis confirmez avec un code temporaire pour activer la MFA."}
              </p>
            </div>
            {!user?.mfaEnabled && (
              <button
                type="button"
                onClick={handlePrepareMFA}
                disabled={isPreparingMFA || isSavingMFA}
                className="btn-ghost h-9 px-3 text-xs"
              >
                {mfaSetup ? 'Regenerer la configuration' : isPreparingMFA ? 'Preparation...' : 'Generer le QR code'}
              </button>
            )}
          </div>

          {!user?.mfaEnabled && mfaSetup && (
            <div className="mt-4 grid gap-4 lg:grid-cols-[220px,1fr]">
              <div className="rounded-xl border border-white/8 bg-white p-4">
                <img src={mfaSetup.qrData} alt="QR code MFA" className="mx-auto h-44 w-44 object-contain" />
              </div>
              <div className="space-y-3">
                <div className="rounded-xl border border-white/8 bg-white/[0.02] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Secret TOTP</p>
                  <p className="mt-2 break-all text-sm font-medium text-white">{mfaSetup.secret}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyText(mfaSetup.secret, 'Secret MFA copie')}
                      className="btn-ghost h-8 px-3 text-xs"
                    >
                      Copier le secret
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyText(mfaSetup.otpauthUrl, 'Lien TOTP copie')}
                      className="btn-ghost h-8 px-3 text-xs"
                    >
                      Copier le lien TOTP
                    </button>
                  </div>
                </div>
                <div>
                  <label className="label">Code TOTP de verification</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="input"
                    placeholder="Entrez le code a 6 chiffres"
                    value={mfaToken}
                    onChange={(e) => setMfaToken(e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleEnableMFA}
                    disabled={isSavingMFA}
                    className="btn-primary h-10 px-4"
                  >
                    {isSavingMFA ? 'Activation...' : 'Activer la MFA'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMfaSetup(null);
                      setMfaToken('');
                    }}
                    className="btn-ghost h-10 px-4"
                  >
                    Annuler
                  </button>
                </div>
              </div>
            </div>
          )}

          {user?.mfaEnabled && (
            <div className="mt-4 space-y-3">
              <div>
                <label className="label">Code TOTP pour desactiver la MFA</label>
                <input
                  type="text"
                  inputMode="numeric"
                  className="input"
                  placeholder="Entrez le code a 6 chiffres"
                  value={mfaToken}
                  onChange={(e) => setMfaToken(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDisableMFA}
                  disabled={isSavingMFA}
                  className="btn-primary h-10 px-4"
                >
                  {isSavingMFA ? 'Desactivation...' : 'Desactiver la MFA'}
                </button>
                <button
                  type="button"
                  onClick={() => setMfaToken('')}
                  className="btn-ghost h-10 px-4"
                >
                  Vider le code
                </button>
              </div>
            </div>
          )}
        </div>

      <div className="card p-0 shadow-none border-0 bg-transparent space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
          <Lock className="h-5 w-5 text-slate-400" /> Changer le mot de passe
        </h2>

        {error && <p className="alert-error">{error}</p>}

        <div className="space-y-3">
          <div>
            <label className="label">Mot de passe actuel</label>
            <input type="password" className="input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
          </div>
          <div>
            <label className="label">Nouveau mot de passe</label>
            <input type="password" className="input" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          </div>
          <div>
            <label className="label">Confirmer le mot de passe</label>
            <input type="password" className="input" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button className="btn-primary" disabled={isChanging} onClick={handleChangePassword}>
            {isChanging ? 'Mise a jour...' : 'Mettre a jour le mot de passe'}
          </button>
        </div>
      </div>
      </div>
      )}

      {activeTab === 'notifications' && (
      <div className="card p-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Canaux actifs</p>
            <p className="mt-2 text-sm font-semibold text-white">
              {preferences ? `${Number(preferences.emailEnabled) + Number(preferences.inAppEnabled)} / 2` : '...'}
            </p>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Regles actives</p>
            <p className="mt-2 text-sm font-semibold text-white">
              {notificationSummary ? `${notificationSummary.enabledCount} / ${notificationSummary.totalCount}` : '...'}
            </p>
          </div>
          <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Non lues recentes</p>
            <p className="mt-2 text-sm font-semibold text-white">
              {isLoadingRecentUnread ? '...' : recentUnread.length.toLocaleString('fr-FR')}
            </p>
          </div>
        </div>

        <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
          <Bell className="h-5 w-5 text-slate-400" /> Preferences de notification
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleBulkPreferences(true)}
            disabled={!preferences || isSavingPrefs}
            className="btn-ghost h-9 px-3 text-xs"
          >
            Tout activer
          </button>
          <button
            type="button"
            onClick={() => handleBulkPreferences(false)}
            disabled={!preferences || isSavingPrefs}
            className="btn-ghost h-9 px-3 text-xs"
          >
            Tout desactiver
          </button>
          <button type="button" onClick={() => navigate('/notifications?filter=unread')} className="btn-ghost h-9 px-3 text-xs">
            Ouvrir les notifications
          </button>
        </div>
        {preferences ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <PreferenceRow label="Notifications email" checked={preferences.emailEnabled} disabled={isSavingPrefs} onToggle={() => handleTogglePreference('emailEnabled')} />
            <PreferenceRow label="Notifications in-app" checked={preferences.inAppEnabled} disabled={isSavingPrefs} onToggle={() => handleTogglePreference('inAppEnabled')} />
            <PreferenceRow label="Document approuve" checked={preferences.docApprovedNotif} disabled={isSavingPrefs} onToggle={() => handleTogglePreference('docApprovedNotif')} />
            <PreferenceRow label="Document rejete" checked={preferences.docRejectedNotif} disabled={isSavingPrefs} onToggle={() => handleTogglePreference('docRejectedNotif')} />
            <PreferenceRow label="Workflow" checked={preferences.workflowNotif} disabled={isSavingPrefs} onToggle={() => handleTogglePreference('workflowNotif')} />
            <PreferenceRow label="Securite" checked={preferences.securityNotif} disabled={isSavingPrefs} onToggle={() => handleTogglePreference('securityNotif')} />
          </div>
        ) : (
          <p className="text-sm text-slate-500">Chargement des preferences...</p>
        )}

        <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Alertes recentes non lues</p>
              <p className="mt-1 text-sm text-slate-400">Apercu rapide avant d ouvrir la page complete.</p>
            </div>
            <button type="button" onClick={() => navigate('/notifications?filter=unread')} className="btn-ghost h-8 px-3 text-xs">
              Voir tout
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {isLoadingRecentUnread ? (
              <p className="text-sm text-slate-500">Chargement des notifications...</p>
            ) : recentUnread.length > 0 ? (
              recentUnread.map((item) => (
                <div key={item.id} className="rounded-lg border border-white/8 bg-white/[0.02] px-3 py-2">
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-1 text-xs text-slate-400">{item.message ?? 'Aucun detail supplementaire.'}</p>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">Aucune notification non lue recente.</p>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div
      className="rounded-xl p-3"
      style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
    >
      <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-white">{value}</p>
    </div>
  );
}

function PreferenceRow({
  label,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <label
      className="flex items-center justify-between rounded-xl p-3"
      style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}
    >
      <span className="text-sm text-white">{label}</span>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        className={`h-6 w-11 rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-slate-700'}`}
      >
        <span className={`block h-5 w-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : 'translate-x-0.5'}`} />
      </button>
    </label>
  );
}
