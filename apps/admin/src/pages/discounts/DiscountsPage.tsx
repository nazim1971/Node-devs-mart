import { isAxiosError } from 'axios';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import type { Discount, DiscountQueryParams } from '../../lib/discounts.api';
import { discountsApi } from '../../lib/discounts.api';

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' });
}

function typeLabel(type: string): string {
  const labels: Record<string, string> = {
    PERCENTAGE: '% Off',
    FIXED_AMOUNT: 'Fixed',
    FREE_SHIPPING: 'Free Ship',
    BXGY: 'Buy X Get Y',
  };
  return labels[type] ?? type;
}

function typeBadgeClass(type: string): string {
  const classes: Record<string, string> = {
    PERCENTAGE: 'bg-blue-100 text-blue-700',
    FIXED_AMOUNT: 'bg-emerald-100 text-emerald-700',
    FREE_SHIPPING: 'bg-purple-100 text-purple-700',
    BXGY: 'bg-orange-100 text-orange-700',
  };
  return classes[type] ?? 'bg-gray-100 text-gray-700';
}

function formatValue(discount: Discount): string {
  if (discount.type === 'PERCENTAGE') return `${discount.value}%`;
  if (discount.type === 'FIXED_AMOUNT') return `$${discount.value.toFixed(2)}`;
  if (discount.type === 'FREE_SHIPPING') return 'Free shipping';
  const cfg = discount.ruleConfig as { buy_quantity?: number; get_quantity?: number };
  if (cfg?.buy_quantity && cfg?.get_quantity) {
    return `Buy ${cfg.buy_quantity} get ${cfg.get_quantity} free`;
  }
  return '—';
}

// ── Main page ─────────────────────────────────────────────────────────────────

type Tab = 'coupons' | 'automatic';

export function DiscountsPage(): JSX.Element {
  const [activeTab, setActiveTab] = useState<Tab>('coupons');

  const tabs: { id: Tab; label: string; desc: string }[] = [
    { id: 'coupons', label: 'Coupon Codes', desc: 'Manual codes customers enter at checkout' },
    {
      id: 'automatic',
      label: 'Automatic Rules',
      desc: 'Flash sales, BXGY offers, free shipping thresholds',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Discounts & Promotions</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Manage coupon codes, flash sales, and promotional rules.
          </p>
        </div>
        <Link
          to="/discounts/new"
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
          </svg>
          New Discount
        </Link>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex gap-6">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={[
                'pb-3 text-sm font-medium border-b-2 transition-colors',
                activeTab === tab.id
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300',
              ].join(' ')}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab content */}
      {activeTab === 'coupons' && <DiscountTable hasCode={true} />}
      {activeTab === 'automatic' && <DiscountTable hasCode={false} />}
    </div>
  );
}

// ── Discount table ────────────────────────────────────────────────────────────

function DiscountTable({ hasCode }: { hasCode: boolean }): JSX.Element {
  const [discounts, setDiscounts] = useState<Discount[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const limit = 15;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params: DiscountQueryParams = { page, limit, hasCode };
      const res = await discountsApi.list(params);
      setDiscounts(res.data);
      setTotal(res.total);
    } catch (err) {
      setError(isAxiosError(err) ? (err.response?.data?.message ?? err.message) : 'Failed to load discounts.');
    } finally {
      setLoading(false);
    }
  }, [page, hasCode]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleActive = async (discount: Discount) => {
    try {
      await discountsApi.update(discount.id, { isActive: !discount.isActive });
      void load();
    } catch {
      // silently fail — user can retry
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Permanently delete this discount? This cannot be undone.')) return;
    setDeleting(id);
    try {
      await discountsApi.delete(id);
      void load();
    } catch (err) {
      setError(isAxiosError(err) ? (err.response?.data?.message ?? err.message) : 'Delete failed.');
    } finally {
      setDeleting(null);
    }
  };

  const totalPages = Math.ceil(total / limit);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-40 text-sm text-gray-500">
        Loading...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {error}
        <button className="ml-3 underline" onClick={() => void load()}>Retry</button>
      </div>
    );
  }

  if (discounts.length === 0) {
    return (
      <EmptyState
        title={hasCode ? 'No coupon codes yet' : 'No automatic rules yet'}
        desc={
          hasCode
            ? 'Create a coupon code to offer discounts to your customers.'
            : 'Create automatic rules like flash sales, BXGY offers, or free shipping thresholds.'
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Stats bar */}
      <p className="text-sm text-gray-500">
        {total} discount{total !== 1 ? 's' : ''}
      </p>

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50">
            <tr>
              {hasCode && (
                <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase tracking-wide text-xs">
                  Code
                </th>
              )}
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase tracking-wide text-xs">
                Type
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase tracking-wide text-xs">
                Value
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase tracking-wide text-xs">
                Usage
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase tracking-wide text-xs">
                Validity
              </th>
              <th className="px-4 py-3 text-left font-medium text-gray-500 uppercase tracking-wide text-xs">
                Status
              </th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {discounts.map((d) => (
              <tr key={d.id} className="hover:bg-gray-50 transition-colors">
                {hasCode && (
                  <td className="px-4 py-3">
                    <code className="font-mono font-semibold text-gray-900 bg-gray-100 px-2 py-0.5 rounded text-xs">
                      {d.code ?? '—'}
                    </code>
                  </td>
                )}
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${typeBadgeClass(d.type)}`}>
                    {typeLabel(d.type)}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-700">{formatValue(d)}</td>
                <td className="px-4 py-3">
                  <UsageStat discount={d} />
                </td>
                <td className="px-4 py-3 text-gray-500 text-xs">
                  {d.startsAt || d.endsAt ? (
                    <span>
                      {formatDate(d.startsAt)} → {formatDate(d.endsAt)}
                    </span>
                  ) : (
                    <span className="text-gray-400">No expiry</span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => void handleToggleActive(d)}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-xs font-medium transition-colors ${
                      d.isActive
                        ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                        : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${d.isActive ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                    {d.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2 justify-end">
                    <Link
                      to={`/discounts/${d.id}/edit`}
                      className="text-xs text-primary-600 hover:text-primary-700 font-medium"
                    >
                      Edit
                    </Link>
                    <button
                      onClick={() => void handleDelete(d.id)}
                      disabled={deleting === d.id}
                      className="text-xs text-red-500 hover:text-red-700 font-medium disabled:opacity-50"
                    >
                      {deleting === d.id ? 'Deleting…' : 'Delete'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <p className="text-gray-500">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 border border-gray-300 rounded-lg text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Usage stat cell ───────────────────────────────────────────────────────────

function UsageStat({ discount }: { discount: Discount }): JSX.Element {
  const used = discount.usageCount;
  const limit = discount.usageLimit;
  const pct = limit ? Math.min((used / limit) * 100, 100) : null;

  return (
    <div className="min-w-[80px]">
      <div className="flex items-center gap-1 text-gray-700">
        <span className="font-medium">{used}</span>
        {limit !== null && <span className="text-gray-400">/ {limit}</span>}
      </div>
      {pct !== null && (
        <div className="mt-1 h-1 w-16 bg-gray-200 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full ${pct >= 90 ? 'bg-red-500' : 'bg-primary-500'}`}
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────────────────────

function EmptyState({ title, desc }: { title: string; desc: string }): JSX.Element {
  return (
    <div className="rounded-xl border-2 border-dashed border-gray-200 p-12 text-center">
      <div className="mx-auto w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3">
        <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 14.25l6-6m4.5-3.493V21.75l-3.75-1.5-3.75 1.5-3.75-1.5-3.75 1.5V4.757c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0c1.1.128 1.907 1.077 1.907 2.185z" />
        </svg>
      </div>
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      <p className="text-sm text-gray-500 mt-1 max-w-sm mx-auto">{desc}</p>
      <Link
        to="/discounts/new"
        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 transition-colors"
      >
        Create discount
      </Link>
    </div>
  );
}
