import { useEffect, useState } from 'react';

import { platformApi } from '../../lib/super-admin-api';

interface PlatformSettings {
  id: string;
  name: string;
  supportEmail: string;
  settings: Record<string, unknown>;
}

export function PlatformSettingsPage(): JSX.Element {
  const [settings, setSettings] = useState<PlatformSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', supportEmail: '', commissionRate: '' });
  const [success, setSuccess] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const data = await platformApi.getSettings() as PlatformSettings;
      setSettings(data);
      setForm({
        name: data.name,
        supportEmail: data.supportEmail,
        commissionRate: String((data.settings?.commissionRate as number | undefined) ?? 0),
      });
    } catch {
      alert('Failed to load platform settings.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []); // eslint-disable-line

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const rate = parseFloat(form.commissionRate);
    if (isNaN(rate) || rate < 0 || rate > 100) {
      alert('Commission rate must be a number between 0 and 100.');
      return;
    }
    setSaving(true);
    setSuccess(false);
    try {
      await platformApi.updateSettings({
        name: form.name,
        supportEmail: form.supportEmail,
        commissionRate: rate,
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch {
      alert('Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-base font-semibold text-gray-900">General Settings</h2>
        <p className="text-sm text-gray-500 mt-0.5">Platform-wide configuration and commission management.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Platform Name</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Mart Platform"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Support Email</label>
          <input
            type="email"
            required
            value={form.supportEmail}
            onChange={(e) => setForm((f) => ({ ...f, supportEmail: e.target.value }))}
            className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="support@yourplatform.com"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Commission Rate (%)
          </label>
          <p className="text-xs text-gray-500 mb-2">
            Percentage of each store's revenue that the platform earns. Set to 0 for no commission.
          </p>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={100}
              step={0.1}
              required
              value={form.commissionRate}
              onChange={(e) => setForm((f) => ({ ...f, commissionRate: e.target.value }))}
              className="w-28 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <span className="text-sm text-gray-500">%</span>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
          {success && (
            <span className="text-sm text-green-600 font-medium">Settings saved successfully.</span>
          )}
        </div>
      </form>

      {/* Computed settings read-only */}
      {settings && (
        <div className="bg-white rounded-xl border border-gray-200 p-6">
          <h3 className="text-sm font-semibold text-gray-900 mb-3">Current Settings JSON</h3>
          <pre className="bg-gray-50 rounded-lg p-3 text-xs text-gray-700 overflow-auto max-h-48">
            {JSON.stringify(settings.settings, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
