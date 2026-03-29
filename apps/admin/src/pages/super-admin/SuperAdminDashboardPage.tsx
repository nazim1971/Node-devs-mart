import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { tenantsApi, revenueApi, logsApi } from '../../lib/super-admin-api';

interface Stats {
  totalTenants: number;
  activeTenants: number;
  suspendedTenants: number;
  totalRevenue: number;
  platformCommission: number;
  commissionRate: number;
}

export function SuperAdminDashboardPage(): JSX.Element {
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentErrors, setRecentErrors] = useState<{ id: string; message: string; tenantId: string | null; createdAt: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [tenantsRes, revenueRes, errorsRes] = await Promise.all([
          tenantsApi.list({ limit: 1 }),
          revenueApi.get(),
          logsApi.getAll({ level: 'ERROR', limit: 5 }),
        ]);

        // Get counts for each status
        const [activeRes, suspendedRes] = await Promise.all([
          tenantsApi.list({ status: 'ACTIVE', limit: 1 }),
          tenantsApi.list({ status: 'SUSPENDED', limit: 1 }),
        ]);

        setStats({
          totalTenants: tenantsRes.meta.total,
          activeTenants: activeRes.meta.total,
          suspendedTenants: suspendedRes.meta.total,
          totalRevenue: revenueRes.totalRevenue,
          platformCommission: revenueRes.platformCommission,
          commissionRate: revenueRes.commissionRate,
        });
        setRecentErrors(errorsRes.data);
      } catch {
        // handled silently — individual cards show empty state
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const statCards = [
    { label: 'Total Stores', value: stats?.totalTenants ?? 0, color: 'text-indigo-600', link: '/super-admin/tenants' },
    { label: 'Active Stores', value: stats?.activeTenants ?? 0, color: 'text-green-600', link: '/super-admin/tenants?status=ACTIVE' },
    { label: 'Suspended', value: stats?.suspendedTenants ?? 0, color: 'text-red-600', link: '/super-admin/tenants?status=SUSPENDED' },
    { label: 'Platform Revenue', value: `$${(stats?.totalRevenue ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: 'text-emerald-600', link: '/super-admin/revenue' },
    { label: `Commission (${stats?.commissionRate ?? 0}%)`, value: `$${(stats?.platformCommission ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, color: 'text-violet-600', link: '/super-admin/revenue' },
  ];

  return (
    <div className="space-y-6 max-w-7xl">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Platform Overview</h2>
        <p className="text-sm text-gray-500 mt-0.5">Real-time summary across all merchant stores.</p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {statCards.map((card) => (
          <Link
            key={card.label}
            to={card.link}
            className="bg-white rounded-xl border border-gray-200 p-5 hover:border-indigo-200 hover:shadow-sm transition-all"
          >
            <p className="text-xs text-gray-500 font-medium uppercase tracking-wide">{card.label}</p>
            <p className={`text-2xl font-bold mt-1 ${card.color}`}>{card.value}</p>
          </Link>
        ))}
      </div>

      {/* Quick actions + recent errors */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Quick actions */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Quick Actions</h3>
          <div className="space-y-2">
            {[
              { label: 'Manage Stores', desc: 'Activate, suspend, or update plans', href: '/super-admin/tenants' },
              { label: 'View Revenue', desc: 'Platform-wide income breakdown', href: '/super-admin/revenue' },
              { label: 'Platform Settings', desc: 'Commission rate and platform config', href: '/super-admin/settings' },
              { label: 'System Logs', desc: 'Recent errors and events', href: '/super-admin/logs' },
            ].map((action) => (
              <Link
                key={action.href}
                to={action.href}
                className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors group"
              >
                <div>
                  <p className="text-sm font-medium text-gray-800 group-hover:text-indigo-700">{action.label}</p>
                  <p className="text-xs text-gray-500">{action.desc}</p>
                </div>
                <svg className="w-4 h-4 text-gray-400 group-hover:text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </Link>
            ))}
          </div>
        </div>

        {/* Recent errors */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-900">Recent Errors</h3>
            <Link to="/super-admin/logs?level=ERROR" className="text-xs text-indigo-600 hover:underline">
              View all
            </Link>
          </div>
          {recentErrors.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-gray-400">
              <svg className="w-8 h-8 mb-2 text-green-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-sm">No recent errors</p>
            </div>
          ) : (
            <ul className="space-y-2">
              {recentErrors.map((log) => (
                <li key={log.id} className="p-3 rounded-lg bg-red-50 border border-red-100">
                  <p className="text-xs font-medium text-red-700 truncate">{log.message}</p>
                  <div className="flex items-center gap-2 mt-1">
                    {log.tenantId && (
                      <Link
                        to={`/super-admin/tenants/${log.tenantId}`}
                        className="text-[10px] text-indigo-600 hover:underline truncate"
                      >
                        Tenant: {log.tenantId.slice(0, 8)}…
                      </Link>
                    )}
                    <span className="text-[10px] text-gray-400 ml-auto flex-shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
