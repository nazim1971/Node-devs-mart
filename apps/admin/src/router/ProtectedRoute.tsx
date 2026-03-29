import { Navigate, Outlet } from 'react-router-dom';

import { useAuthStore } from '../store/auth.store';

/**
 * ProtectedRoute
 *
 * Wraps authenticated sections of the app. If the user is not logged in
 * (no user profile or no refresh token in the store), they are redirected
 * to /login.  The `replace` prop prevents the login page from appearing in
 * the browser history after a successful login.
 *
 * Renders <Outlet /> so it can wrap any nested <Route> tree.
 *
 * Usage in the router:
 *   <Route element={<ProtectedRoute />}>
 *     <Route element={<DashboardLayout />}>
 *       <Route path="/dashboard" element={<DashboardPage />} />
 *     </Route>
 *   </Route>
 */
export function ProtectedRoute(): JSX.Element {
  const { user, refreshToken } = useAuthStore();

  if (!user || !refreshToken) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
