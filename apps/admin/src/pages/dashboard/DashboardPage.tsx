import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@mart/ui';

import { type DashboardData, getDashboard } from '../../lib/analytics.api';
import { useAuthStore } from '../../store/auth.store';

const SETUP_STEPS = [
  { label: 'Create your account', done: true },
  { label: 'Set up store settings', done: false },
  { label: 'Add your first product', done: false },
  { label: 'Configure payment gateway', done: false },
  { label: 'Launch your storefront', done: false },
];

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export function DashboardPage(): JSX.Element {
  const user = useAuthStore((s) => s.user);
  const [analytics, setAnalytics] = useState<DashboardData | null>(null);

  useEffect(() => {
    getDashboard({ period: 'daily' }).then(setAnalytics).catch(() => null);
  }, []);

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Welcome banner */}
      <div className="rounded-xl bg-gradient-to-r from-primary-600 to-primary-700 px-6 py-5 text-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-primary-100 text-sm font-medium mb-1">Welcome back</p>
            <h2 className="text-xl font-bold">
              {user ? `${user.firstName} ${user.lastName}` : 'Loading...'}
            </h2>
            <p className="text-primary-200 text-sm mt-1">
              Your store is ready. Start by adding your first product.
            </p>
          </div>
          <Badge variant="info" className="bg-white/20 text-white border-0 flex-shrink-0">
            {user?.role ?? '—'}
          </Badge>
        </div>
      </div>

      {/* Stats grid — live from analytics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Revenue (30d)',
            value: analytics ? formatCurrency(analytics.summary.totalRevenue) : '—',
            delta: analytics ? `${analytics.summary.totalOrders} orders` : 'Loading…',
            icon: (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            ),
          },
          {
            label: 'Orders (30d)',
            value: analytics ? analytics.summary.totalOrders.toLocaleString() : '—',
            delta: analytics ? `${analytics.summary.conversionRate.toFixed(1)}% conversion` : 'Loading…',
            icon: (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z" />
              </svg>
            ),
          },
          {
            label: 'Page Views (30d)',
            value: analytics ? analytics.summary.totalPageviews.toLocaleString() : '—',
            delta: 'tracked sessions',
            icon: (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
            ),
          },
          {
            label: 'Low Stock Alerts',
            value: analytics ? analytics.lowStockAlerts.length.toLocaleString() : '—',
            delta: analytics?.lowStockAlerts.length === 0 ? 'All stocked' : 'products need attention',
            icon: (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
              </svg>
            ),
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-xl border border-gray-200 px-5 py-4"
          >
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm text-gray-500 font-medium">{card.label}</p>
              <span className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center text-gray-500">
                {card.icon}
              </span>
            </div>
            <p className="text-2xl font-bold text-gray-900">{card.value}</p>
            {card.delta && <p className="mt-1 text-xs text-gray-400">{card.delta}</p>}
          </div>
        ))}
      </div>

      {/* Analytics shortcut */}
      <div className="flex justify-end">
        <Link
          to="/analytics"
          className="inline-flex items-center gap-1.5 text-sm text-primary-600 hover:text-primary-700 font-medium"
        >
          View full analytics report
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </div>

      {/* Two-column: Setup checklist + Quick actions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Setup checklist */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-semibold text-gray-900">Setup checklist</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                1 of {SETUP_STEPS.length} steps completed
              </p>
            </div>
            <span className="text-sm font-semibold text-primary-600">20%</span>
          </div>

          {/* Progress bar */}
          <div className="mb-5 h-1.5 w-full rounded-full bg-gray-100">
            <div className="h-1.5 rounded-full bg-primary-500" style={{ width: '20%' }} />
          </div>

          <ul className="space-y-3">
            {SETUP_STEPS.map((step) => (
              <li key={step.label} className="flex items-center gap-3">
                <span
                  className={[
                    'flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center',
                    step.done
                      ? 'bg-green-500'
                      : 'border-2 border-gray-200',
                  ].join(' ')}
                >
                  {step.done && (
                    <svg
                      className="w-3 h-3 text-white"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={3}
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  )}
                </span>
                <span
                  className={[
                    'text-sm',
                    step.done ? 'text-gray-400 line-through' : 'text-gray-700',
                  ].join(' ')}
                >
                  {step.label}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Quick actions */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="font-semibold text-gray-900 mb-5">Quick actions</h3>

          <div className="space-y-2">
            {[
              {
                label: 'Add a product',
                description: 'Create your first product listing',
                icon: '📦',
                comingSoon: true,
              },
              {
                label: 'Configure store settings',
                description: 'Set your logo, currency, and timezone',
                icon: '⚙️',
                comingSoon: true,
              },
              {
                label: 'Set up payments',
                description: 'Connect Stripe or SSLCommerz',
                icon: '💳',
                comingSoon: true,
              },
              {
                label: 'Customize your storefront',
                description: 'Choose colors, fonts, and layout',
                icon: '🎨',
                comingSoon: true,
              },
            ].map((action) => (
              <button
                key={action.label}
                type="button"
                disabled={action.comingSoon}
                className="w-full flex items-center gap-3.5 px-4 py-3 rounded-lg border border-gray-100 text-left hover:border-primary-200 hover:bg-primary-50/50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:border-gray-100 group"
              >
                <span className="text-xl flex-shrink-0">{action.icon}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-gray-800 group-hover:text-primary-700 transition-colors">
                    {action.label}
                    {action.comingSoon && (
                      <span className="ml-2 text-[10px] px-1 py-0.5 rounded bg-gray-100 text-gray-500 font-semibold uppercase tracking-wide">
                        Soon
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-gray-400 truncate">{action.description}</p>
                </div>
                <svg
                  className="w-4 h-4 text-gray-300 flex-shrink-0 group-hover:text-primary-400 transition-colors"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
