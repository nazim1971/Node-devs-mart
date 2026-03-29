import type { AuthTokens } from '@mart/types';
import axios, { isAxiosError, type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { getAuthState } from '../store/auth.store';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export const api = axios.create({
  baseURL: `${BASE_URL}/api/v1`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15_000,
});

// ── Request interceptor: inject Bearer token ─────────────────────────────────
api.interceptors.request.use((config) => {
  const { accessToken } = getAuthState();
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return config;
});

// ── Response interceptor: transparent token refresh on 401 ───────────────────
//
// Pattern: queue any parallel requests that arrive while a refresh is in-flight,
// then drain the queue once the refresh resolves.
//
let isRefreshing = false;
let refreshQueue: Array<{ resolve: (token: string) => void; reject: (err: unknown) => void }> = [];

function drainQueue(newToken: string) {
  refreshQueue.forEach(({ resolve }) => resolve(newToken));
  refreshQueue = [];
}

function rejectQueue(err: unknown) {
  refreshQueue.forEach(({ reject }) => reject(err));
  refreshQueue = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retried?: boolean };

    // Only attempt refresh on 401 and only once per request
    if (error.response?.status !== 401 || original._retried) {
      return Promise.reject(error);
    }

    const { refreshToken, setTokens, logout } = getAuthState();

    if (!refreshToken) {
      logout();
      window.location.replace('/login');
      return Promise.reject(error);
    }

    original._retried = true;

    if (isRefreshing) {
      // Park this request until the in-flight refresh resolves
      return new Promise<string>((resolve, reject) => {
        refreshQueue.push({ resolve, reject });
      }).then((newAccessToken) => {
        original.headers.set('Authorization', `Bearer ${newAccessToken}`);
        return api(original);
      });
    }

    isRefreshing = true;

    try {
      // Use a raw axios call (not the intercepted `api` instance) to avoid loops
      const { data } = await axios.post<AuthTokens>(
        `${BASE_URL}/api/v1/auth/refresh`,
        { refreshToken },
        { headers: { 'Content-Type': 'application/json' } },
      );

      setTokens(data);
      drainQueue(data.accessToken);

      original.headers.set('Authorization', `Bearer ${data.accessToken}`);
      return api(original);
    } catch (refreshError) {
      rejectQueue(refreshError);
      logout();
      window.location.replace('/login');
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

/**
 * Extract a human-readable error message from an Axios error response.
 * The NestJS ValidationPipe returns `message` as a string array; we show the first.
 */
export function getApiErrorMessage(err: unknown): string {
  if (isAxiosError(err)) {
    const data = err.response?.data as { message?: string | string[] } | undefined;
    if (typeof data?.message === 'string') return data.message;
    if (Array.isArray(data?.message) && data.message.length > 0) {
      return data.message[0] ?? 'Something went wrong';
    }
    if (err.response?.status === 429) return 'Too many attempts. Please wait a moment.';
    if (err.response?.status === 503) return 'Service unavailable. Please try again later.';
  }
  return 'Something went wrong. Please try again.';
}
