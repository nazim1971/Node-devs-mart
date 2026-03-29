import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { tenantsApi } from '../../lib/super-admin-api';

type TenantStatus = 'ACTIVE' | 'SUSPENDED' | 'PENDING' | 'DELETED';
type TenantPlan = 'FREE' | 'PRO' | 'BUSINESS' | 'ENTERPRISE';

interface TenantDetail {
  id: string;
  name: string;
  subdomain: string;
  customDomain: string | null;
  plan: TenantPlan;
  status: TenantStatus;
  featureFlags: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  _count: { users: number };
  users: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: string;
    isActive: boolean;
    lastLoginAt: string | null;
  }[];
}

const PLANS: TenantPlan[] = ['FREE', 'PRO', 'BUSINESS', 'ENTERPRISE'];
const STATUSES: TenantStatus[] = ['ACTIVE', 'SUSPENDED', 'PENDING'];

export function TenantDetailPage(): JSX.Element {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [tenant, setTenant] = useState<TenantDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [flagInput, setFlagInput] = useState('');
  const [flagError, setFlagError] = useState('');

  async function load() {
    setLoading(true);
    try {
      const data = await tenantsApi.get(id!);
      setTenant(data);
    } catch {
      alert('Failed to load tenant.');
      navigate('/super-admin/tenants');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [id]); // eslint-disable-line

  async function updatePlan(plan: TenantPlan) {
    if (!tenant) return;
    setSaving(true);
    try {
      const updated = await tenantsApi.updatePlan(tenant.id, { plan });
      setTenant((t) => t ? { ...t, plan: updated.plan } : t);
    } catch {
      alert('Failed to update plan.');
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(status: TenantStatus) {
    if (!tenant) return;
    const reason = status === 'SUSPENDED'
      ? window.prompt('Reason for suspension (optional):') ?? undefined
      : undefined;
    setSaving(true);
    try {
      const updated = await tenantsApi.updateStatus(tenant.id, { status, reason });
      setTenant((t) => t ? { ...t, status: updated.status } : t);
    } catch {
      alert('Failed to update status.');
    } finally {
      setSaving(false);
    }
  }

  async function saveFeatureFlags() {
    if (!tenant) return;
    setFlagError('');
    let parsed: Record<string, boolean | string | number>;
    try {
      parsed = JSON.parse(flagInput) as Record<string, boolean | string | number>;
    } catch {
      setFlagError('Invalid JSON. Example: { "advancedSeo": true, "maxProducts": 500 }');
      return;
    }
    setSaving(true);
    try {
      const updated = await tenantsApi.updateFeatureFlags(tenant.id, { flags: parsed });
      setTenant((t) => t ? { ...t, featureFlags: updated.featureFlags as Record<string, unknown> } : t);
      setFlagInput('');
    } catch {
      setFlagError('Failed to update feature flags.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!tenant) return <></>;

  const statusColor: Record<TenantStatus, string> = {
    ACTIVE: 'text-green-700 bg-green-100',
    SUSPENDED: 'text-red-700 bg-red-100',
    PENDING: 'text-yellow-700 bg-yellow-100',
    DELETED: 'text-gray-600 bg-gray-100',
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Link to="/super-admin/tenants" className="hover:text-indigo-600">Tenants</Link>
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
        </svg>
        <span className="text-gray-900 font-medium">{tenant.name}</span>
      </div>

      {/* Header */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">{tenant.name}</h2>
            <p className="text-sm text-gray-500 mt-0.5">{tenant.subdomain}.mart.dev</p>
            {tenant.customDomain && (
              <p className="text-sm text-indigo-500">{tenant.customDomain}</p>
            )}
            <p className="text-xs text-gray-400 mt-1">ID: {tenant.id}</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-sm font-semibold ${statusColor[tenant.status]}`}>
            {tenant.status}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-4 mt-6 pt-5 border-t border-gray-100">
          <div>
            <p className="text-xs text-gray-500">Plan</p>
            <p className="text-sm font-semibold text-gray-900 mt-0.5">{tenant.plan}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Staff Members</p>
            <p className="text-sm font-semibold text-gray-900 mt-0.5">{tenant._count.users}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500">Created</p>
            <p className="text-sm font-semibold text-gray-900 mt-0.5">
              {new Date(tenant.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Status management */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Status Management</h3>
          <div className="space-y-2">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                disabled={saving || tenant.status === s}
                onClick={() => void updateStatus(s)}
                className={[
                  'w-full text-left px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors disabled:opacity-40',
                  tenant.status === s
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-700',
                ].join(' ')}
              >
                {tenant.status === s && (
                  <span className="mr-2 text-indigo-500">●</span>
                )}
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Plan management */}
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-4">Plan Management</h3>
          <div className="space-y-2">
            {PLANS.map((p) => (
              <button
                key={p}
                type="button"
                disabled={saving || tenant.plan === p}
                onClick={() => void updatePlan(p)}
                className={[
                  'w-full text-left px-3 py-2.5 rounded-lg border text-sm font-medium transition-colors disabled:opacity-40',
                  tenant.plan === p
                    ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                    : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-700',
                ].join(' ')}
              >
                {tenant.plan === p && (
                  <span className="mr-2 text-indigo-500">●</span>
                )}
                {p}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Feature flags */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-1">Feature Flags</h3>
        <p className="text-xs text-gray-500 mb-4">
          Current flags are shown below. Enter a JSON object with keys to add/override.
          Existing flags not in the input are preserved.
        </p>

        {/* Current flags */}
        <pre className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs text-gray-700 overflow-auto max-h-40 mb-4">
          {JSON.stringify(tenant.featureFlags, null, 2)}
        </pre>

        {/* Update flags */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-gray-700">
            Merge new flags (JSON)
          </label>
          <textarea
            rows={3}
            value={flagInput}
            onChange={(e) => { setFlagInput(e.target.value); setFlagError(''); }}
            placeholder='{ "advancedSeo": true, "maxProducts": 500 }'
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {flagError && <p className="text-xs text-red-600">{flagError}</p>}
          <button
            type="button"
            disabled={saving || !flagInput.trim()}
            onClick={() => void saveFeatureFlags()}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-medium transition-colors"
          >
            {saving ? 'Saving...' : 'Apply Flags'}
          </button>
        </div>
      </div>

      {/* Staff list */}
      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h3 className="text-sm font-semibold text-gray-900 mb-4">Staff Members</h3>
        {tenant.users.length === 0 ? (
          <p className="text-sm text-gray-400">No staff members.</p>
        ) : (
          <div className="divide-y divide-gray-50">
            {tenant.users.map((u) => (
              <div key={u.id} className="flex items-center gap-3 py-3">
                <div className="w-8 h-8 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 text-xs font-bold flex-shrink-0">
                  {u.firstName.charAt(0)}{u.lastName.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {u.firstName} {u.lastName}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{u.email}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded">{u.role}</span>
                  {!u.isActive && (
                    <span className="text-xs text-red-600 bg-red-50 px-2 py-0.5 rounded">Inactive</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Logs link */}
      <Link
        to={`/super-admin/logs/${tenant.id}`}
        className="flex items-center gap-2 text-sm text-indigo-600 hover:text-indigo-800 font-medium"
      >
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 12h16.5m-16.5 3.75h16.5M3.75 19.5h16.5M5.625 4.5h12.75a1.875 1.875 0 010 3.75H5.625a1.875 1.875 0 010-3.75z" />
        </svg>
        View logs for this store
      </Link>
    </div>
  );
}
