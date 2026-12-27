import * as SecureStore from 'expo-secure-store';
import { sessionScope } from './sessionScope';

const ACCESS_TOKEN_KEY = 'ged_mobile_access_token';
const REFRESH_TOKEN_KEY = 'ged_mobile_refresh_token';

const getStore = () => SecureStore;
let pendingWrite: Promise<void> = Promise.resolve();

function enqueueWrite(operation: () => Promise<void>): Promise<void> {
  const write = pendingWrite.then(operation);
  pendingWrite = write.catch(() => undefined);
  return write;
}

export const tokenStorage = {
  async getAccessToken(): Promise<string | null> {
    return getStore().getItemAsync(ACCESS_TOKEN_KEY);
  },

  async getRefreshToken(): Promise<string | null> {
    return getStore().getItemAsync(REFRESH_TOKEN_KEY);
  },

  async saveTokens(accessToken: string, refreshToken: string, session = sessionScope.current()): Promise<void> {
    const store = getStore();
    await enqueueWrite(async () => {
      if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
      try {
        await store.setItemAsync(ACCESS_TOKEN_KEY, accessToken);
        await store.setItemAsync(REFRESH_TOKEN_KEY, refreshToken);
        if (!sessionScope.isCurrent(session)) throw new Error('Session terminee.');
      } catch (error) {
        await Promise.all([
          store.deleteItemAsync(ACCESS_TOKEN_KEY),
          store.deleteItemAsync(REFRESH_TOKEN_KEY),
        ]);
        throw error;
      }
    });
  },

  async clearTokens(): Promise<void> {
    const store = getStore();
    await enqueueWrite(async () => { await Promise.all([
      store.deleteItemAsync(ACCESS_TOKEN_KEY),
      store.deleteItemAsync(REFRESH_TOKEN_KEY),
    ]); });
  },
};
