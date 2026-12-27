const ACCESS_TOKEN_KEY = 'ged_mobile_access_token';
const REFRESH_TOKEN_KEY = 'ged_mobile_refresh_token';

type SecureStoreLike = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

const memoryStore = new Map<string, string>();

let resolvedStore: SecureStoreLike | null = null;

function getStore(): SecureStoreLike {
  if (resolvedStore) return resolvedStore;

  try {
    // Chargement paresseux pour permettre l'execution des tests Jest hors runtime Expo
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('expo-secure-store') as Partial<SecureStoreLike>;
    if (
      typeof mod.getItemAsync === 'function' &&
      typeof mod.setItemAsync === 'function' &&
      typeof mod.deleteItemAsync === 'function'
    ) {
      resolvedStore = mod as SecureStoreLike;
      return resolvedStore;
    }
  } catch {
    // Fallback memoire pour environnement Node/Jest
  }

  resolvedStore = {
    getItemAsync: async (key: string) => memoryStore.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      memoryStore.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      memoryStore.delete(key);
    },
  };
  return resolvedStore;
}

export const tokenStorage = {
  async getAccessToken(): Promise<string | null> {
    return getStore().getItemAsync(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return getStore().getItemAsync(REFRESH_TOKEN_KEY);
  },

  async saveTokens(accessToken: string, refreshToken: string): Promise<void> {
    const store = getStore();
    await Promise.all([
      store.setItemAsync(ACCESS_TOKEN_KEY, accessToken),
      store.setItemAsync(REFRESH_TOKEN_KEY, refreshToken),
    ]);
  },

  async clearTokens(): Promise<void> {
    const store = getStore();
    await Promise.all([
      store.deleteItemAsync(ACCESS_TOKEN_KEY),
      store.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]);
  },
};
