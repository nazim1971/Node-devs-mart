import type { AuthTokens, AuthUser } from '@mart/types';

import { api } from './api';

// ── Request / response shapes ─────────────────────────────────────────────────

interface RegisterPayload {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  storeName: string;
  subdomain: string;
}

interface LoginPayload {
  email: string;
  password: string;
  subdomain: string;
}

interface AuthResponse {
  tokens: AuthTokens;
  user: AuthUser;
}

// ── API calls ─────────────────────────────────────────────────────────────────

export async function registerMerchant(payload: RegisterPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/register', payload);
  return data;
}

export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', payload);
  return data;
}

export async function logoutUser(): Promise<void> {
  await api.post('/auth/logout');
}

export async function getMe(): Promise<AuthUser> {
  const { data } = await api.get<AuthUser>('/auth/me');
  return data;
}
