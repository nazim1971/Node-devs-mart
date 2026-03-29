import { Outlet, useLocation } from 'react-router-dom';

import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

/** Maps route pathnames to human-readable page titles for the Topbar. */
const PAGE_TITLES: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/products': 'Products',
  '/orders': 'Orders',
  '/customers': 'Customers',
  '/discounts': 'Discounts',
  '/seo': 'SEO Manager',
  '/settings': 'Settings',
};

function getPageTitle(pathname: string): string {
  // Exact match first
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  // Prefix match for nested paths (e.g. /products/new → "Products")
  const prefix = Object.keys(PAGE_TITLES).find((key) => pathname.startsWith(`${key}/`));
  return prefix ? (PAGE_TITLES[prefix] ?? 'Mart Admin') : 'Mart Admin';
}

/**
 * DashboardLayout
 *
 * The authenticated app shell. Renders:
 *   ┌──────────┬───────────────────────────────┐
 *   │  Sidebar │  Topbar (fixed height 64px)   │
 *   │  (240px) ├───────────────────────────────┤
 *   │          │  <Outlet /> (page content)    │
 *   └──────────┴───────────────────────────────┘
 *
 * React Router renders the matched child route into <Outlet />.
 */
export function DashboardLayout(): JSX.Element {
  const { pathname } = useLocation();
  const title = getPageTitle(pathname);

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar />

      {/* Right column: topbar + scrollable content */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Topbar title={title} />

        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
