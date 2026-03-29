import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { DashboardLayout } from './components/layout/DashboardLayout';
import { SuperAdminLayout } from './components/layout/SuperAdminLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { AnalyticsPage } from './pages/analytics/AnalyticsPage';
import { CategoriesPage } from './pages/categories/CategoriesPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { DiscountFormPage } from './pages/discounts/DiscountFormPage';
import { DiscountsPage } from './pages/discounts/DiscountsPage';
import { ProductFormPage } from './pages/products/ProductFormPage';
import { ProductsPage } from './pages/products/ProductsPage';
import { SeoPage } from './pages/seo/SeoPage';
import { SuperAdminLoginPage } from './pages/super-admin/SuperAdminLoginPage';
import { SuperAdminDashboardPage } from './pages/super-admin/SuperAdminDashboardPage';
import { TenantsPage } from './pages/super-admin/TenantsPage';
import { TenantDetailPage } from './pages/super-admin/TenantDetailPage';
import { RevenuePage } from './pages/super-admin/RevenuePage';
import { PlatformLogsPage } from './pages/super-admin/PlatformLogsPage';
import { PlatformSettingsPage } from './pages/super-admin/PlatformSettingsPage';
import { ProtectedRoute } from './router/ProtectedRoute';
import { SuperAdminRoute } from './router/SuperAdminRoute';

export function App(): JSX.Element {
  return (
    <BrowserRouter>
      <Routes>
        {/* ── Public auth routes (tenant admin) ───────────────────────── */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        {/* ── Protected routes (require valid tenant-admin session) ────── */}
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/products/new" element={<ProductFormPage />} />
            <Route path="/products/:id/edit" element={<ProductFormPage />} />
            <Route path="/seo" element={<SeoPage />} />
            <Route path="/discounts" element={<DiscountsPage />} />
            <Route path="/discounts/new" element={<DiscountFormPage />} />
            <Route path="/discounts/:id/edit" element={<DiscountFormPage />} />
          </Route>
        </Route>

        {/* ── Super-admin panel ────────────────────────────────────────── */}
        <Route path="/super-admin/login" element={<SuperAdminLoginPage />} />
        <Route element={<SuperAdminRoute />}>
          <Route element={<SuperAdminLayout />}>
            <Route path="/super-admin/dashboard" element={<SuperAdminDashboardPage />} />
            <Route path="/super-admin/tenants" element={<TenantsPage />} />
            <Route path="/super-admin/tenants/:id" element={<TenantDetailPage />} />
            <Route path="/super-admin/revenue" element={<RevenuePage />} />
            <Route path="/super-admin/settings" element={<PlatformSettingsPage />} />
            <Route path="/super-admin/logs" element={<PlatformLogsPage />} />
            <Route path="/super-admin/logs/:tenantId" element={<PlatformLogsPage />} />
          </Route>
        </Route>

        {/* ── Fallback redirects ───────────────────────────────────────── */}
        <Route path="/super-admin" element={<Navigate to="/super-admin/dashboard" replace />} />
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

