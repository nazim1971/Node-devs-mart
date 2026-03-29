import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { tenantsApi } from '../../lib/super-admin-api';

type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING' | 'DELETED';
type TenantPlan = 'FREE' | 'PRO' | 'BUSINESS' | 'ENTERPRISE';

interface Tenant {
  id: string;
  name: string;
  subdomain: string;
  customDomain: string | null;
  plan: TenantPlan;
  status: TenantStatus;
  createdAt: string;
  _count: { users: number };
}

interface PageMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const STATUS_COLORS: Record<TenantStatus, string> = {
  ACTIVE: 'bg-green-100 text-green-700',
  SUSPENDED: 'bg-red-100 text-red-700',
  PENDING: 'bg-yellow-100 text-yellow-700',
  DELETED: 'bg-gray-100 text-gray-500',
};

const PLAN_COLORS: Record<TenantPlan, string> = {
  FREE: 'bg-gray-100 text-gray-600',
  PRO: 'bg-blue-100 text-blue-700',
  BUSINESS: 'bg-violet-100 text-violet-700',
  ENTERPRISE: 'bg-amber-100 text-amber-700',
};

export function TenantsPage(): JSX.Element {
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [meta, setMeta] = useState<PageMeta>({ total: 0, page: 1, limit: 20, totalPages: 1 });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<TenantStatus | ''>('');
  const [plan, setPlan] = useState<TenantPlan | ''>('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await tenantsApi.list({
        ...(search && { search }),
        ...(status && { status }),
        ...(plan && { plan }),
        page,
        limit: 20,
      });
      setTenants(res.data);
      setMeta(res.meta);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [search, status, plan, page]);

  useEffect(() => { void load(); }, [load]);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => { setPage(1); void load(); }, 400);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line

  async function toggleStatus(tenant: Tenant) {
    const next: TenantStatus = tenant.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    const reason = next === 'SUSPENDED'
      ? window.prompt(`Reason for suspending "${tenant.name}" (optional):`) ?? undefined
      : undefined;
    setActionLoading(tenant.id);
    try {
      await tenantsApi.updateStatus(tenant.id, { status: next, reason });
      void load();
    } catch {
      alert('Failed to update status. Please try again.');
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div className="space-y-5 max-w-7xl">
      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <input
          type="search"
          placeholder="Search by name, subdomain, or domain..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="flex-1 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <select
          value={status}
          onChange={(e) => { setStatus(e.target.value as TenantStatus | ''); setPage(1); }}
          className="px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
        >
          <option value="">All Statuses</option>
          {(['ACTIVE', 'SUSPENDED', 'PENDING', 'DELETED'] as TenantStatus[]).map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select
          value={plan}
          onChange={(e) => { setPlan(e.target.value as TenantPlan | ''); setPage(1); }}
          className="px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
        >
          <option value="">All Plans</option>
          {(['FREE', 'PRO', 'BUSINESS', 'ENTERPRISE'] as TenantPlan[]).map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
        </select>
      </div>

      {/* Count */}
      <p className="text-sm text-gray-500">
        {loading ? 'Loading...' : `${meta.total} store${meta.total !== 1 ? 's' : ''} found`}
      </p>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50">
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Store</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Plan</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Users</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Created</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-gray-400 text-sm">Loading...</td>
              </tr>
            ) : tenants.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-gray-400 text-sm">No stores found.</td>
              </tr>
            ) : tenants.map((t) => (
              <tr key={t.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-4 py-3">
                  <div>
                    <p className="font-medium text-gray-900">{t.name}</p>
                    <p className="text-xs text-gray-400">{t.subdomain}.mart.dev</p>
                    {t.customDomain && (
                      <p className="text-xs text-indigo-500">{t.customDomain}</p>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${PLAN_COLORS[t.plan]}`}>
                    {t.plan}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${STATUS_COLORS[t.status]}`}>
                    {t.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-600">{t._count.users}</td>
                <td className="px-4 py-3 text-gray-500 text-xs">
                  {new Date(t.createdAt).toLocaleDateString()}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2 justify-end">
                    <Link
                      to={`/super-admin/tenants/${t.id}`}
                      className="text-xs text-indigo-600 hover:text-indigo-800 font-medium"
                    >
                      Details
                    </Link>
                    {t.status !== 'DELETED' && (
                      <button
                        type="button"
                        disabled={actionLoading === t.id}
                        onClick={() => void toggleStatus(t)}
                        className={[
                          'text-xs font-medium px-2 py-1 rounded transition-colors disabled:opacity-50',
                          t.status === 'ACTIVE'
                            ? 'text-red-600 hover:bg-red-50'
                            : 'text-green-600 hover:bg-green-50',
                        ].join(' ')}
                      >
                        {actionLoading === t.id ? '...' : t.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-gray-500">
            Page {meta.page} of {meta.totalPages}
          </p>
          <div className="flex gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
            >
              Previous
            </button>
            <button
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 disabled:opacity-40 hover:bg-gray-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
