import { useEffect, useMemo, useState } from 'react';

import { type DashboardData, type DashboardQuery, getDashboard } from '../../lib/analytics.api';

// ── Types ─────────────────────────────────────────────────────────────────────

type Period = 'daily' | 'weekly' | 'monthly';

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatCurrency(value: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(iso: string, period: Period): string {
  const d = new Date(iso);
  if (period === 'monthly') {
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  if (period === 'weekly') {
    return `W${iso.split('-W')[1] ?? ''} ${d.getUTCFullYear()}`;
  }
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function getDefaultFrom(period: Period): string {
  const d = new Date();
  if (period === 'monthly') d.setMonth(d.getMonth() - 11);
  else if (period === 'weekly') d.setDate(d.getDate() - 83);
  else d.setDate(d.getDate() - 29);
  return d.toISOString().split('T')[0]!;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function SummaryCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}): JSX.Element {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-gray-900 truncate">{value}</p>
      {sub && <p className="mt-1 text-xs text-gray-400">{sub}</p>}
    </div>
  );
}

function RevenueChart({
  data,
  period,
}: {
  data: { date: string; revenue: number }[];
  period: Period;
}): JSX.Element {
  const max = Math.max(...data.map((d) => d.revenue), 1);

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-40 text-gray-400 text-sm">
        No revenue data for this period.
      </div>
    );
  }

  return (
    <div className="flex items-end gap-1 h-40 w-full overflow-x-auto">
      {data.map((d) => {
        const pct = Math.max(4, (d.revenue / max) * 100);
        return (
          <div key={d.date} className="flex flex-col items-center gap-1 flex-1 min-w-[28px] group">
            <span className="text-xs text-primary-600 font-medium opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
              {formatCurrency(d.revenue)}
            </span>
            <div
              className="w-full bg-primary-500 rounded-t hover:bg-primary-600 transition-colors"
              style={{ height: `${pct}%` }}
              title={`${formatDate(d.date, period)}: ${formatCurrency(d.revenue)}`}
            />
            <span className="text-[10px] text-gray-400 truncate w-full text-center">
              {formatDate(d.date, period)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function FunnelChart({
  steps,
}: {
  steps: { label: string; count: number; conversionRate: number }[];
}): JSX.Element {
  const max = steps[0]?.count ?? 1;

  return (
    <div className="space-y-3">
      {steps.map((s, i) => (
        <div key={s.label}>
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm text-gray-700 font-medium">{s.label}</span>
            <span className="text-sm text-gray-500">
              {s.count.toLocaleString()}
              {i > 0 && (
                <span className="ml-2 text-xs text-primary-600">
                  ({s.conversionRate.toFixed(1)}%)
                </span>
              )}
            </span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-2">
            <div
              className="bg-primary-500 h-2 rounded-full transition-all"
              style={{ width: `${max > 0 ? (s.count / max) * 100 : 0}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  CONFIRMED: 'bg-blue-100 text-blue-800',
  PROCESSING: 'bg-indigo-100 text-indigo-800',
  SHIPPED: 'bg-purple-100 text-purple-800',
  DELIVERED: 'bg-green-100 text-green-800',
  CANCELLED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-gray-100 text-gray-800',
};

// ── Main page ─────────────────────────────────────────────────────────────────

export function AnalyticsPage(): JSX.Element {
  const [period, setPeriod] = useState<Period>('daily');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const query = useMemo<DashboardQuery>(
    () => ({ period, from: getDefaultFrom(period) }),
    [period],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    getDashboard(query)
      .then((d) => {
        if (!cancelled) setData(d);
      })
      .catch((e: { message?: string }) => {
        if (!cancelled) setError(e.message ?? 'Failed to load analytics');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [query]);

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Header + period picker */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Analytics</h1>
          <p className="text-sm text-gray-500 mt-0.5">Store performance at a glance</p>
        </div>
        <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
          {(['daily', 'weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                period === p
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary cards */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-white rounded-xl border border-gray-200 p-5 animate-pulse">
              <div className="h-4 bg-gray-200 rounded w-2/3 mb-3" />
              <div className="h-7 bg-gray-200 rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryCard
              label="Total Revenue"
              value={formatCurrency(data.summary.totalRevenue)}
              sub={`${data.summary.totalOrders} orders`}
            />
            <SummaryCard
              label="Total Orders"
              value={data.summary.totalOrders.toLocaleString()}
              sub="completed"
            />
            <SummaryCard
              label="Page Views"
              value={data.summary.totalPageviews.toLocaleString()}
              sub="tracked sessions"
            />
            <SummaryCard
              label="Conversion Rate"
              value={`${data.summary.conversionRate.toFixed(2)}%`}
              sub="views → orders"
            />
          </div>
        )
      )}

      {/* Revenue chart + Top products */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue chart */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Revenue</h2>
          {loading ? (
            <div className="h-40 bg-gray-100 rounded animate-pulse" />
          ) : (
            <RevenueChart data={data?.revenue ?? []} period={period} />
          )}
        </div>

        {/* Top products */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Top Products</h2>
          {loading ? (
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-8 bg-gray-100 rounded animate-pulse" />
              ))}
            </div>
          ) : data?.topProducts.length === 0 ? (
            <p className="text-sm text-gray-400">No sales yet in this period.</p>
          ) : (
            <ol className="space-y-3">
              {data?.topProducts.map((p, i) => (
                <li key={p.productId} className="flex items-start gap-3">
                  <span className="text-xs font-bold text-gray-400 w-4 flex-shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{p.title}</p>
                    <p className="text-xs text-gray-500">
                      {p.unitsSold} sold · {formatCurrency(p.revenue)}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {/* Conversion funnel */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="text-base font-semibold text-gray-900 mb-4">Conversion Funnel</h2>
        {loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-6 bg-gray-100 rounded animate-pulse" />
            ))}
          </div>
        ) : (
          <FunnelChart steps={data?.funnel ?? []} />
        )}
      </div>

      {/* Recent orders + Low stock */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent orders */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h2 className="text-base font-semibold text-gray-900 mb-4">Recent Orders</h2>
          {loading ? (
            <div className="space-y-2">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-12 bg-gray-100 rounded animate-pulse" />
              ))}
            </div>
          ) : data?.recentOrders.length === 0 ? (
            <p className="text-sm text-gray-400">No orders yet.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {data?.recentOrders.map((o) => (
                <div key={o.orderId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      #{o.orderNumber}{' '}
                      <span className="font-normal text-gray-500">{o.customerName}</span>
                    </p>
                    <p className="text-xs text-gray-400">
                      {new Date(o.createdAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        STATUS_COLORS[o.status] ?? 'bg-gray-100 text-gray-700'
                      }`}
                    >
                      {o.status}
                    </span>
                    <span className="text-sm font-semibold text-gray-900">
                      {formatCurrency(o.total, o.currency)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Low stock alerts */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-gray-900">Low Stock Alerts</h2>
            {!loading && (data?.lowStockAlerts.length ?? 0) > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800">
                {data!.lowStockAlerts.length} items
              </span>
            )}
          </div>
          {loading ? (
            <div className="space-y-2">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-10 bg-gray-100 rounded animate-pulse" />
              ))}
            </div>
          ) : data?.lowStockAlerts.length === 0 ? (
            <p className="text-sm text-gray-400">All products are well-stocked.</p>
          ) : (
            <div className="divide-y divide-gray-100">
              {data?.lowStockAlerts.map((p) => (
                <div key={p.productId} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{p.title}</p>
                    {p.sku && <p className="text-xs text-gray-400">SKU: {p.sku}</p>}
                  </div>
                  <span
                    className={`flex-shrink-0 text-sm font-bold ${
                      p.stock === 0 ? 'text-red-600' : 'text-orange-500'
                    }`}
                  >
                    {p.stock === 0 ? 'Out of stock' : `${p.stock} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
