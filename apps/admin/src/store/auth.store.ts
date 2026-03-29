import type { AuthTokens, AuthUser } from '@mart/types';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface AuthState {
  /** Authenticated user profile. null when logged out. */
  user: AuthUser | null;
  /** Short-lived JWT (15 min). Kept in memory AND persisted via Zustand persist. */
  accessToken: string | null;
  /** Long-lived token (7 days). Used by the Axios interceptor to obtain a new access token. */
  refreshToken: string | null;

  /** Set both tokens + user after a successful login or register. */
  login(tokens: AuthTokens, user: AuthUser): void;
  /** Update both tokens after a successful token refresh (rotation). */
  setTokens(tokens: AuthTokens): void;
  /** Wipe all auth state (logout, revoked token, etc.). */
  logout(): void;
}

/**
 * Zustand auth store with localStorage persistence.
 *
 * Security notes
 * ──────────────
 * • Storing tokens in localStorage exposes them to XSS. The trade-off is
 *   chosen deliberately here: the access token is short-lived (15 min) and
 *   the refresh token will be rotated on every use.  A future step can add
 *   httpOnly cookie support on the API side to eliminate the XSS surface.
 * • Never log token values.
 * • `partialize` excludes nothing — we want full persistence so the user
 *   stays logged in across page refreshes.
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,

      login(tokens, user) {
        set({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          user,
        });
      },

      setTokens(tokens) {
        set({
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        });
      },

      logout() {
        set({ user: null, accessToken: null, refreshToken: null });
      },
    }),
    {
      name: 'mart-admin-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
      }),
    },
  ),
);

/**
 * Non-hook access to the auth store.
 * Safe to call outside React components (e.g. Axios interceptors).
 */
export const getAuthState = () => useAuthStore.getState();
