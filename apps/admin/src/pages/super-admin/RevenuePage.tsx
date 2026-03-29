import { useEffect, useState } from 'react';

import { revenueApi, platformApi } from '../../lib/super-admin-api';

interface TenantRevenue {
  tenantId: string;
  name: string;
  subdomain: string;
  plan: string;
  status: string;
  revenue: number;
  orderCount: number;
}

interface RevenueData {
  totalRevenue: number;
  platformCommission: number;
  commissionRate: number;
  breakdown: TenantRevenue[];
  period: { from: string | null; to: string | null };
}

function fmt(n: number) {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function RevenuePage(): JSX.Element {
  const [data, setData] = useState<RevenueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [savingRate, setSavingRate] = useState(false);
  const [rateInput, setRateInput] = useState('');

  async function loadRevenue() {
    setLoading(true);
    try {
      const res = await revenueApi.get({ ...(from && { from }), ...(to && { to }) });
      setData(res as RevenueData);
      setRateInput(String(res.commissionRate));
    } catch {
      alert('Failed to load revenue data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadRevenue(); }, []); // eslint-disable-line

  async function applyDateFilter(e: React.FormEvent) {
    e.preventDefault();
    await loadRevenue();
  }

  async function saveCommissionRate() {
    const rate = parseFloat(rateInput);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      alert('Commission rate must be between 0 and 100.');
      return;
    }
    setSavingRate(true);
    try {
      await platformApi.updateSettings({ commissionRate: rate });
      await loadRevenue();
    } catch {
      alert('Failed to update commission rate.');
    } finally {
      setSavingRate(false);
    }
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Filters */}
      <form onSubmit={applyDateFilter} className="flex flex-col sm:flex-row gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">From</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-700 mb-1">To</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
        >
          Apply Filter
        </button>
        {(from || to) && (
          <button
            type="button"
            onClick={() => { setFrom(''); setTo(''); void loadRevenue(); }}
            className="px-4 py-2 rounded-lg border border-gray-300 text-sm text-gray-600 hover:bg-gray-50 transition-colors"
          >
            Clear
          </button>
        )}
      </form>

      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : data ? (
        <>
          {/* Summary cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Total Platform Revenue</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{fmt(data.totalRevenue)}</p>
              <p className="text-xs text-gray-400 mt-1">Across all active stores</p>
            </div>
            <div className="rounded-xl border border-indigo-100 bg-indigo-50 p-5">
              <p className="text-xs text-indigo-600 uppercase tracking-wide font-medium">Platform Commission</p>
              <p className="text-3xl font-bold text-indigo-700 mt-1">{fmt(data.platformCommission)}</p>
              <p className="text-xs text-indigo-400 mt-1">At {data.commissionRate}% commission rate</p>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Commission Rate</p>
              <div className="flex items-end gap-2 mt-1">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.1}
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  className="w-20 text-2xl font-bold text-gray-900 border-b-2 border-gray-300 focus:border-indigo-500 focus:outline-none bg-transparent"
                />
                <span className="text-xl font-bold text-gray-600 mb-0.5">%</span>
              </div>
              <button
                type="button"
                disabled={savingRate}
                onClick={() => void saveCommissionRate()}
                className="mt-2 text-xs text-indigo-600 hover:text-indigo-800 font-medium disabled:opacity-40"
              >
                {savingRate ? 'Saving...' : 'Update rate'}
              </button>
            </div>
          </div>

          {/* Per-tenant breakdown */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900">Revenue by Store</h3>
            </div>
            {data.breakdown.length === 0 ? (
              <p className="px-5 py-12 text-center text-sm text-gray-400">No revenue data available.</p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Store</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Plan</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Orders</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Revenue</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wide">Commission</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.breakdown.map((row) => (
                    <tr key={row.tenantId} className="hover:bg-gray-50">
                      <td className="px-5 py-3">
                        <p className="font-medium text-gray-900">{row.name}</p>
                        <p className="text-xs text-gray-400">{row.subdomain}</p>
                      </td>
                      <td className="px-5 py-3 text-gray-600">{row.plan}</td>
                      <td className="px-5 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                          row.status === 'ACTIVE' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                        }`}>
                          {row.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right text-gray-600">{row.orderCount}</td>
                      <td className="px-5 py-3 text-right font-semibold text-gray-900">{fmt(row.revenue)}</td>
                      <td className="px-5 py-3 text-right text-indigo-700 font-medium">
                        {fmt(row.revenue * (data.commissionRate / 100))}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                    <td colSpan={4} className="px-5 py-3 text-sm text-gray-700">Total</td>
                    <td className="px-5 py-3 text-right text-gray-900">{fmt(data.totalRevenue)}</td>
                    <td className="px-5 py-3 text-right text-indigo-700">{fmt(data.platformCommission)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
