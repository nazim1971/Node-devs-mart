import type { AuthTokens } from '@mart/types';
import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';

import { getSuperAdminAuthState } from '../store/super-admin-auth.store';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

export const superAdminApi = axios.create({
  baseURL: `${BASE_URL}/api/v1/super-admin`,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20_000,
});

// ── Request: inject Bearer token ──────────────────────────────────────────────
superAdminApi.interceptors.request.use((config) => {
  const { accessToken } = getSuperAdminAuthState();
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return config;
});

// ── Response: transparent token refresh on 401 ───────────────────────────────
let isRefreshing = false;
let refreshQueue: Array<{ resolve: (t: string) => void; reject: (e: unknown) => void }> = [];

function drain(token: string) {
  refreshQueue.forEach(({ resolve }) => resolve(token));
  refreshQueue = [];
}
function reject(err: unknown) {
  refreshQueue.forEach(({ reject: r }) => r(err));
  refreshQueue = [];
}

superAdminApi.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as InternalAxiosRequestConfig & { _retried?: boolean };

    if (error.response?.status !== 401 || original._retried) {
      return Promise.reject(error);
    }
    original._retried = true;

    const { refreshToken, setTokens, logout } = getSuperAdminAuthState();
    if (!refreshToken) {
      logout();
      return Promise.reject(error);
    }

    if (isRefreshing) {
      return new Promise<string>((res, rej) => refreshQueue.push({ resolve: res, reject: rej }))
        .then((newToken) => {
          original.headers.set('Authorization', `Bearer ${newToken}`);
          return superAdminApi(original);
        })
        .catch(() => Promise.reject(error));
    }

    isRefreshing = true;
    try {
      const { data } = await axios.post<AuthTokens>(`${BASE_URL}/api/v1/super-admin/auth/refresh`, {
        refreshToken,
      });
      setTokens(data);
      drain(data.accessToken);
      original.headers.set('Authorization', `Bearer ${data.accessToken}`);
      return superAdminApi(original);
    } catch (refreshError) {
      reject(refreshError);
      getSuperAdminAuthState().logout();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

// ── Typed API helpers ─────────────────────────────────────────────────────────

export const superAdminAuthApi = {
  setup: (body: { email: string; password: string; firstName: string; lastName: string }) =>
    superAdminApi.post('/auth/setup', body).then((r) => r.data),

  login: (body: { email: string; password: string }) =>
    superAdminApi.post('/auth/login', body).then((r) => r.data),

  logout: () => superAdminApi.post('/auth/logout').then((r) => r.data),

  me: () => superAdminApi.get('/auth/me').then((r) => r.data),
};

export const tenantsApi = {
  list: (params?: Record<string, unknown>) =>
    superAdminApi.get('/tenants', { params }).then((r) => r.data),

  get: (id: string) => superAdminApi.get(`/tenants/${id}`).then((r) => r.data),

  updateStatus: (id: string, body: { status: string; reason?: string }) =>
    superAdminApi.patch(`/tenants/${id}/status`, body).then((r) => r.data),

  updatePlan: (id: string, body: { plan: string }) =>
    superAdminApi.patch(`/tenants/${id}/plan`, body).then((r) => r.data),

  updateFeatureFlags: (id: string, body: { flags: Record<string, boolean | string | number> }) =>
    superAdminApi.patch(`/tenants/${id}/feature-flags`, body).then((r) => r.data),
};

export const revenueApi = {
  get: (params?: { from?: string; to?: string }) =>
    superAdminApi.get('/revenue', { params }).then((r) => r.data),
};

export const platformApi = {
  getSettings: () => superAdminApi.get('/platform/settings').then((r) => r.data),
  updateSettings: (body: { name?: string; supportEmail?: string; commissionRate?: number }) =>
    superAdminApi.put('/platform/settings', body).then((r) => r.data),
};

export const logsApi = {
  getAll: (params?: Record<string, unknown>) =>
    superAdminApi.get('/logs', { params }).then((r) => r.data),

  getForTenant: (tenantId: string, params?: Record<string, unknown>) =>
    superAdminApi.get(`/logs/${tenantId}`, { params }).then((r) => r.data),
};
