import { DEMO_CURRENT_USER } from '@/data/demoData';
import type { ApiEnvelope, LoginResponse, UserProfile } from '@/types';
import { apiClient, normalizeApiError } from './apiClient';
import { tokenStorage } from './tokenStorage';
import { sessionScope } from './sessionScope';

let demoProfile: UserProfile = { ...DEMO_CURRENT_USER };

export function resetDemoAuthState(): void {
  demoProfile = { ...DEMO_CURRENT_USER };
}

export const authService = {
  async register(input: { email: string; password: string; firstName: string; lastName: string }): Promise<void> {
    const session = sessionScope.current();
    const res = await apiClient.post<ApiEnvelope<{ tokens?: { accessToken: string; refreshToken: string } }>>(
      '/auth/register',
      { ...input, email: input.email.trim().toLowerCase(), firstName: input.firstName.trim(), lastName: input.lastName.trim() }
    );
    const tokens = res.data.data?.tokens;
    if (!tokens?.accessToken || !tokens?.refreshToken) throw new Error('Session absente de la reponse.');
    await tokenStorage.saveTokens(tokens.accessToken, tokens.refreshToken, session);
  },
  async login(
    email: string,
    password: string,
    isDemo: boolean
  ): Promise<{ requiresMFA: boolean; userId: string; pendingToken?: string }> {
    const session = sessionScope.current();
    if (isDemo) {
      return { requiresMFA: false, userId: demoProfile.id };
    }

    try {
      const res = await apiClient.post<ApiEnvelope<LoginResponse>>('/auth/login', {
        email: email.trim().toLowerCase(),
        password,
      });
      const data = res.data.data;
      if (!data) throw new Error('Reponse de connexion invalide.');

      if (data.requiresMFA) {
        if (!data.pendingToken) throw new Error('Session MFA absente de la reponse.');
        return {
          requiresMFA: true,
          userId: data.userId,
          pendingToken: data.pendingToken,
        };
      }

      if (!data.tokens?.accessToken || !data.tokens?.refreshToken) {
        throw new Error('Jetons de session absents de la reponse.');
      }
      await tokenStorage.saveTokens(data.tokens.accessToken, data.tokens.refreshToken, session);

      return { requiresMFA: false, userId: data.userId };
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async verifyMFA(
    userId: string,
    totpToken: string,
    pendingToken: string,
    isDemo: boolean
  ): Promise<void> {
    const session = sessionScope.current();
    if (isDemo) {
      if (totpToken.replace(/\s/g, '').length !== 6) {
        throw new Error('Code MFA a 6 chiffres requis.');
      }
      return;
    }

    try {
      const res = await apiClient.post<ApiEnvelope<{ verified: boolean; tokens?: { accessToken: string; refreshToken: string } }>>(
        '/auth/mfa/verify',
        { userId, totpToken: totpToken.replace(/\s/g, ''), pendingToken }
      );
      const tokens = res.data.data?.tokens;
      if (!tokens?.accessToken || !tokens?.refreshToken) throw new Error('Reponse MFA invalide.');
      await tokenStorage.saveTokens(tokens.accessToken, tokens.refreshToken, session);
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async getMe(isDemo: boolean): Promise<UserProfile> {
    if (isDemo) {
      return { ...demoProfile };
    }

    try {
      const res = await apiClient.get<ApiEnvelope<UserProfile>>('/auth/me');
      if (!res.data.data) throw new Error('Profil utilisateur introuvable.');
      return res.data.data;
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async updateProfile(
    input: { firstName: string; lastName: string },
    isDemo: boolean
  ): Promise<UserProfile> {
    if (isDemo) {
      demoProfile = {
        ...demoProfile,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        updatedAt: new Date().toISOString(),
      };
      return { ...demoProfile };
    }

    try {
      const res = await apiClient.patch<ApiEnvelope<UserProfile>>('/auth/me', {
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
      });
      if (!res.data.data) throw new Error('Impossible de mettre a jour le profil.');
      return res.data.data;
    } catch (err) {
      throw normalizeApiError(err);
    }
  },

  async logout(isDemo: boolean): Promise<void> {
    if (isDemo) {
      await tokenStorage.clearTokens();
      return;
    }

    try {
      const refreshToken = await tokenStorage.getRefreshToken();
      await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } catch {
      // On efface toujours les jetons locaux meme si le serveur est injoignable
    } finally {
      await tokenStorage.clearTokens();
    }
  },
};
