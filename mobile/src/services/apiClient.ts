import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import type { ApiEnvelope, TokenPair } from '@/types';
import { tokenStorage } from './tokenStorage';
import { sessionScope } from './sessionScope';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://10.0.2.2:5000/api/v1';

export const DEMO_MODE_AVAILABLE =
  (process.env.EXPO_PUBLIC_ENABLE_DEMO_MODE ?? 'true').toLowerCase() !== 'false';

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export function normalizeApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<ApiEnvelope<unknown>>;
    if (!axiosErr.response) {
      return new ApiClientError(
        'Serveur inaccessible. Verifiez votre connexion ou activez le mode demonstration.',
        undefined,
        'NETWORK_ERROR'
      );
    }

    const status = axiosErr.response.status;
    const payload = axiosErr.response.data;
    const message =
      payload?.error?.message ||
      payload?.message ||
      axiosErr.message ||
      'Une erreur est survenue lors de la requete.';
    const code = payload?.error?.code;

    return new ApiClientError(message, status, code);
  }

  if (error instanceof Error) {
    return new ApiClientError(error.message);
  }

  return new ApiClientError('Erreur inconnue.');
}

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean; _session?: number };

const AUTH_SKIP_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/mfa/verify',
  '/auth/forgot-password',
  '/auth/reset-password',
] as const;

let isRefreshing = false;
let refreshQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

let onSessionExpired: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  onSessionExpired = handler;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20_000,
  headers: {
    'Content-Type': 'application/json',
    'X-Client-Type': 'mobile',
  },
});

apiClient.interceptors.request.use(async (config: RetryConfig) => {
  config._session ??= sessionScope.current();
  const accessToken = await tokenStorage.getAccessToken();
  if (!sessionScope.isCurrent(config._session)) throw new ApiClientError('Session terminee.');
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  config.headers['X-Client-Type'] = 'mobile';
  return config;
});

async function refreshAccessToken(): Promise<string> {
  const session = sessionScope.current();
  const refreshToken = await tokenStorage.getRefreshToken();
  if (!refreshToken) {
    throw new ApiClientError('Session expiree. Veuillez vous reconnecter.', 401, 'NO_REFRESH_TOKEN');
  }

  const response = await axios.post<ApiEnvelope<{ refreshed: boolean; tokens?: TokenPair }>>(
    `${API_BASE_URL}/auth/refresh`,
    { refreshToken },
    {
      timeout: 20_000,
      headers: {
        'Content-Type': 'application/json',
        'X-Client-Type': 'mobile',
      },
    }
  );

  const tokens = response.data?.data?.tokens;
  if (!tokens?.accessToken || !tokens?.refreshToken) {
    throw new ApiClientError('Reponse de rafraichissement invalide.', 401, 'INVALID_REFRESH');
  }

  if (!sessionScope.isCurrent(session)) throw new ApiClientError('Session terminee.');
  await tokenStorage.saveTokens(tokens.accessToken, tokens.refreshToken, session);
  return tokens.accessToken;
}

apiClient.interceptors.response.use(
  (response) => {
    const session = (response.config as RetryConfig)._session;
    if (session !== undefined && !sessionScope.isCurrent(session)) {
      throw new ApiClientError('Session terminee.');
    }
    return response;
  },
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined;
    const status = error.response?.status;
    const url = original?.url ?? '';
    if (original?._session !== undefined && !sessionScope.isCurrent(original._session)) {
      return Promise.reject(new ApiClientError('Session terminee.'));
    }

    if (
      status !== 401 ||
      !original ||
      original._retry ||
      AUTH_SKIP_PATHS.some((path) => url.includes(path))
    ) {
      return Promise.reject(normalizeApiError(error));
    }

    original._retry = true;

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        refreshQueue.push({
          resolve: (newToken) => {
            original.headers.Authorization = `Bearer ${newToken}`;
            resolve(apiClient(original));
          },
          reject,
        });
      });
    }

    isRefreshing = true;

    try {
      const newAccessToken = await refreshAccessToken();
      refreshQueue.forEach((item) => item.resolve(newAccessToken));
      refreshQueue = [];
      original.headers.Authorization = `Bearer ${newAccessToken}`;
      return apiClient(original);
    } catch (refreshError) {
      refreshQueue.forEach((item) => item.reject(refreshError));
      refreshQueue = [];
      const normalized = normalizeApiError(refreshError);
      if ((normalized.status === 401 || normalized.status === 403) &&
          sessionScope.isCurrent(original._session ?? sessionScope.current())) {
        await tokenStorage.clearTokens();
        onSessionExpired?.();
      }
      return Promise.reject(normalizeApiError(refreshError));
    } finally {
      isRefreshing = false;
    }
  }
);
