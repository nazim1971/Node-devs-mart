import { Navigate, Outlet } from 'react-router-dom';

import { useSuperAdminAuthStore } from '../store/super-admin-auth.store';

/**
 * SuperAdminRoute
 *
 * Guards the /super-admin/* section. Redirects unauthenticated visitors
 * to /super-admin/login.
 */
export function SuperAdminRoute(): JSX.Element {
  const { admin, refreshToken } = useSuperAdminAuthStore();

  if (!admin || !refreshToken) {
    return <Navigate to="/super-admin/login" replace />;
  }

  return <Outlet />;
}
