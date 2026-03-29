import type { AuthTokens, PlatformAdminUser } from '@mart/types';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface SuperAdminAuthState {
  admin: PlatformAdminUser | null;
  accessToken: string | null;
  refreshToken: string | null;

  login(tokens: AuthTokens, admin: PlatformAdminUser): void;
  setTokens(tokens: AuthTokens): void;
  logout(): void;
}

export const useSuperAdminAuthStore = create<SuperAdminAuthState>()(
  persist(
    (set) => ({
      admin: null,
      accessToken: null,
      refreshToken: null,

      login(tokens, admin) {
        set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, admin });
      },

      setTokens(tokens) {
        set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
      },

      logout() {
        set({ admin: null, accessToken: null, refreshToken: null });
      },
    }),
    {
      name: 'mart-super-admin-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        admin: s.admin,
        accessToken: s.accessToken,
        refreshToken: s.refreshToken,
      }),
    },
  ),
);

/** Non-hook access — safe to call inside Axios interceptors. */
export const getSuperAdminAuthState = () => useSuperAdminAuthStore.getState();
