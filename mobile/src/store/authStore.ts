import { create } from 'zustand';
import type { UserProfile } from '@/types';
import {
  DEMO_MODE_AVAILABLE,
  normalizeApiError,
  setSessionExpiredHandler,
} from '@/services/apiClient';
import { authService } from '@/services/authService';
import { tokenStorage } from '@/services/tokenStorage';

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
  loginDemo: () => Promise<void>;
  verifyMFA: (totpToken: string) => Promise<void>;
  updateProfile: (input: { firstName: string; lastName: string }) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthStoreState>((set, get) => {
  setSessionExpiredHandler(() => {
    set({
      user: null,
      isAuthenticated: false,
      pendingMfa: null,
      error: 'Votre session a expire. Veuillez vous reconnecter.',
    });
  });

  return {
    user: null,
    isAuthenticated: false,
    isLoading: true,
    isDemoMode: DEMO_MODE_AVAILABLE,
    pendingMfa: null,
    error: null,

    bootstrap: async () => {
      try {
        const accessToken = await tokenStorage.getAccessToken();
        if (!accessToken) {
          set({ isLoading: false, isAuthenticated: false });
          return;
        }
        const user = await authService.getMe(false);
        set({
          user,
          isAuthenticated: true,
          isDemoMode: false,
          isLoading: false,
          error: null,
        });
      } catch {
        await tokenStorage.clearTokens();
        set({
          user: null,
          isAuthenticated: false,
          isLoading: false,
        });
      }
    },

    setDemoMode: (enabled) => set({ isDemoMode: enabled, error: null }),

    login: async (email, password) => {
      const isDemo = get().isDemoMode;
      set({ error: null });

      try {
        const result = await authService.login(email, password, isDemo);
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
        set({
          user,
          isAuthenticated: true,
          pendingMfa: null,
          error: null,
        });
        return { requiresMFA: false };
      } catch (err) {
        const apiErr = normalizeApiError(err);
        set({ error: apiErr.message });
        throw apiErr;
      }
    },

    loginDemo: async () => {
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

    verifyMFA: async (totpToken) => {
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
        set({
          user,
          isAuthenticated: true,
          pendingMfa: null,
          error: null,
        });
      } catch (err) {
        const apiErr = normalizeApiError(err);
        set({ error: apiErr.message });
        throw apiErr;
      }
    },

    updateProfile: async (input) => {
      const { isDemoMode } = get();
      set({ error: null });
      try {
        const updated = await authService.updateProfile(input, isDemoMode);
        set({ user: updated });
      } catch (err) {
        const apiErr = normalizeApiError(err);
        set({ error: apiErr.message });
        throw apiErr;
      }
    },

    logout: async () => {
      const { isDemoMode } = get();
      await authService.logout(isDemoMode);
      set({
        user: null,
        isAuthenticated: false,
        pendingMfa: null,
        error: null,
      });
    },

    clearError: () => set({ error: null }),
  };
});
