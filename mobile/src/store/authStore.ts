import { create } from 'zustand';
import type { UserProfile } from '@/types';
import {
  DEMO_MODE_AVAILABLE,
  normalizeApiError,
  setSessionExpiredHandler,
} from '@/services/apiClient';
import { authService } from '@/services/authService';
import { tokenStorage } from '@/services/tokenStorage';
import { sessionScope } from '@/services/sessionScope';

interface PendingMfaState {
  userId: string;
  pendingToken: string;
  email: string;
}

interface AuthStoreState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isDemoMode: boolean;
  pendingMfa: PendingMfaState | null;
  error: string | null;

  bootstrap: () => Promise<void>;
  setDemoMode: (enabled: boolean) => void;
  login: (email: string, password: string) => Promise<{ requiresMFA: boolean }>;
  register: (input: { email: string; password: string; firstName: string; lastName: string }) => Promise<void>;
  loginDemo: () => Promise<void>;
  verifyMFA: (totpToken: string) => Promise<void>;
  updateProfile: (input: { firstName: string; lastName: string }) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthStoreState>((set, get) => {
  setSessionExpiredHandler(() => {
    sessionScope.reset();
    set({
      user: null,
      isAuthenticated: false,
      pendingMfa: null,
      isLoading: false,
      error: 'Votre session a expire. Veuillez vous reconnecter.',
    });
  });

  return {
    user: null,
    isAuthenticated: false,
    isLoading: true,
    isDemoMode: false,
    pendingMfa: null,
    error: null,

    bootstrap: async () => {
      const session = sessionScope.current();
      try {
        const accessToken = await tokenStorage.getAccessToken();
        if (!sessionScope.isCurrent(session)) return;
        if (!accessToken) {
          set({ isLoading: false, isAuthenticated: false });
          return;
        }
        const user = await authService.getMe(false);
        if (!sessionScope.isCurrent(session)) return;
        set({
          user,
          isAuthenticated: true,
          isDemoMode: false,
          isLoading: false,
          error: null,
        });
      } catch (err) {
        if (!sessionScope.isCurrent(session)) return;
        const apiErr = normalizeApiError(err);
        if (apiErr.status === 401 || apiErr.status === 403) await tokenStorage.clearTokens();
        set({
          user: null,
          isAuthenticated: false,
          isLoading: false,
          error: apiErr.message,
        });
      }
    },

    setDemoMode: (enabled) => {
      if (get().isAuthenticated || (enabled && !DEMO_MODE_AVAILABLE)) return;
      sessionScope.reset();
      set({ isDemoMode: enabled, error: null, pendingMfa: null });
    },

    login: async (email, password) => {
      const session = sessionScope.current();
      const isDemo = get().isDemoMode;
      set({ error: null });

      try {
        const result = await authService.login(email, password, isDemo);
        if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
        if (result.requiresMFA && result.pendingToken) {
          set({
            pendingMfa: {
              userId: result.userId,
              pendingToken: result.pendingToken,
              email,
            },
          });
          return { requiresMFA: true };
        }

        const user = await authService.getMe(isDemo);
        if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
        set({
          user,
          isAuthenticated: true,
          pendingMfa: null,
          error: null,
        });
        return { requiresMFA: false };
      } catch (err) {
        const apiErr = normalizeApiError(err);
        if (sessionScope.isCurrent(session)) set({ error: apiErr.message });
        throw apiErr;
      }
    },

    loginDemo: async () => {
      if (!DEMO_MODE_AVAILABLE) throw new Error('Demonstration desactivee.');
      await tokenStorage.clearTokens();
      sessionScope.reset();
      set({ isDemoMode: true, error: null });
      const user = await authService.getMe(true);
      set({
        user,
        isAuthenticated: true,
        isDemoMode: true,
        isLoading: false,
        pendingMfa: null,
        error: null,
      });
    },

    register: async (input) => {
      const session = sessionScope.current();
      set({ error: null });
      try {
        await authService.register(input);
        const user = await authService.getMe(false);
        if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
        set({ user, isAuthenticated: true, isDemoMode: false, pendingMfa: null });
      } catch (cause) {
        const error = normalizeApiError(cause);
        if (sessionScope.isCurrent(session)) set({ error: error.message });
        throw error;
      }
    },

    verifyMFA: async (totpToken) => {
      const session = sessionScope.current();
      const { pendingMfa, isDemoMode } = get();
      if (!pendingMfa) {
        throw new Error('Aucune verification MFA en attente.');
      }

      set({ error: null });
      try {
        await authService.verifyMFA(
          pendingMfa.userId,
          totpToken,
          pendingMfa.pendingToken,
          isDemoMode
        );
        const user = await authService.getMe(isDemoMode);
        if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
        set({
          user,
          isAuthenticated: true,
          pendingMfa: null,
          error: null,
        });
      } catch (err) {
        const apiErr = normalizeApiError(err);
        if (sessionScope.isCurrent(session)) set({ error: apiErr.message });
        throw apiErr;
      }
    },

    updateProfile: async (input) => {
      const session = sessionScope.current();
      const { isDemoMode } = get();
      set({ error: null });
      try {
        const updated = await authService.updateProfile(input, isDemoMode);
        if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
        set({ user: updated });
      } catch (err) {
        const apiErr = normalizeApiError(err);
        if (sessionScope.isCurrent(session)) set({ error: apiErr.message });
        throw apiErr;
      }
    },

    logout: async () => {
      const { isDemoMode } = get();
      sessionScope.reset();
      set({
        user: null,
        isAuthenticated: false,
        pendingMfa: null,
        isLoading: true,
        error: null,
      });
      try {
        await authService.logout(isDemoMode);
      } finally {
        set({ isLoading: false, isDemoMode: false });
      }
    },

    clearError: () => set({ error: null }),
  };
});
