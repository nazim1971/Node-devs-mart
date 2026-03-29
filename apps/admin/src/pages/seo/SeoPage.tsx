import { isAxiosError } from 'axios';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { SeoMeta, SeoRedirect, UpsertSeoMetaPayload } from '../../lib/seo.api';
import { seoApi } from '../../lib/seo.api';

// ── Tab type ──────────────────────────────────────────────────────────────────

type Tab = 'meta' | 'redirects' | 'sitemap' | 'robots';

// ─────────────────────────────────────────────────────────────────────────────
// Root page
// ─────────────────────────────────────────────────────────────────────────────

export function SeoPage(): JSX.Element {
  const [activeTab, setActiveTab] = useState<Tab>('meta');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'meta', label: 'Meta Editor' },
    { id: 'redirects', label: 'Redirects' },
    { id: 'sitemap', label: 'Sitemap' },
    { id: 'robots', label: 'Robots.txt' },
  ];

  return (
    <div className="space-y-6">
      {/* Tab bar */}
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

      {/* Tab panels */}
      {activeTab === 'meta' && <MetaEditorTab />}
      {activeTab === 'redirects' && <RedirectsTab />}
      {activeTab === 'sitemap' && <SitemapTab />}
      {activeTab === 'robots' && <RobotsTab />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Meta Editor tab
// ─────────────────────────────────────────────────────────────────────────────

interface MetaForm {
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  canonicalUrl: string;
  noIndex: boolean;
}

const EMPTY_FORM: MetaForm = {
  title: '',
  description: '',
  ogTitle: '',
  ogDescription: '',
  ogImage: '',
  canonicalUrl: '',
  noIndex: false,
};

function MetaEditorTab(): JSX.Element {
  const [entityType, setEntityType] = useState<'product' | 'category'>('product');
  const [entityId, setEntityId] = useState('');
  const [form, setForm] = useState<MetaForm>(EMPTY_FORM);
  const [meta, setMeta] = useState<SeoMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadMeta = useCallback(async () => {
    if (!entityId.trim()) return;
    setLoading(true);
    setError('');
    try {
      const data = await seoApi.getMeta(entityType, entityId.trim());
      setMeta(data);
      setForm({
        title: data.title ?? '',
        description: data.description ?? '',
        ogTitle: data.og_title ?? '',
        ogDescription: data.og_description ?? '',
        ogImage: data.og_image ?? '',
        canonicalUrl: data.canonical_url ?? '',
        noIndex: data.no_index,
      });
    } catch {
      setError('Entity not found or ID is invalid.');
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

  const handleSave = async (): Promise<void> => {
    if (!entityId.trim() || !meta) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const payload: UpsertSeoMetaPayload = {
        title: form.title || undefined,
        description: form.description || undefined,
        ogTitle: form.ogTitle || undefined,
        ogDescription: form.ogDescription || undefined,
        ogImage: form.ogImage || undefined,
        canonicalUrl: form.canonicalUrl || undefined,
        noIndex: form.noIndex,
      };
      const updated = await seoApi.upsertMeta(entityType, entityId.trim(), payload);
      setMeta(updated);
      setSuccess('SEO meta saved successfully.');
    } catch (err) {
      setError(isAxiosError(err) ? (err.response?.data?.message ?? 'Save failed.') : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof MetaForm>(key: K, value: MetaForm[K]): void =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Left column — form */}
      <div className="space-y-5">
        {/* Entity selector */}
        <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-gray-900">Select Entity</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Entity Type</label>
              <select
                value={entityType}
                onChange={(e) => {
                  setEntityType(e.target.value as 'product' | 'category');
                  setMeta(null);
                  setForm(EMPTY_FORM);
                }}
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                <option value="product">Product</option>
                <option value="category">Category</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Entity ID (UUID)</label>
              <input
                type="text"
                value={entityId}
                onChange={(e) => setEntityId(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void loadMeta()}
                placeholder="Paste UUID..."
                className="w-full text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
          </div>
          <button
            onClick={() => void loadMeta()}
            disabled={!entityId.trim() || loading}
            className="w-full py-2 text-sm font-medium bg-gray-100 hover:bg-gray-200 disabled:opacity-50 rounded-md transition-colors"
          >
            {loading ? 'Loading…' : 'Load SEO Data'}
          </button>
        </div>

        {error && (
          <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-4 py-2">
            {error}
          </p>
        )}
        {success && (
          <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-md px-4 py-2">
            {success}
          </p>
        )}

        {meta !== null && (
          <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold text-gray-900">SEO Fields</h2>

            <Field label="Page Title" hint="55–60 characters recommended">
              <input
                type="text"
                value={form.title}
                onChange={(e) => set('title', e.target.value)}
                maxLength={255}
                className={inputCls}
              />
              <CharCount value={form.title} warn={60} max={80} />
            </Field>

            <Field label="Meta Description" hint="150–160 characters recommended">
              <textarea
                value={form.description}
                onChange={(e) => set('description', e.target.value)}
                maxLength={500}
                rows={3}
                className={inputCls}
              />
              <CharCount value={form.description} warn={160} max={500} />
            </Field>

            <Field label="OG Title">
              <input
                type="text"
                value={form.ogTitle}
                onChange={(e) => set('ogTitle', e.target.value)}
                placeholder="Defaults to page title"
                className={inputCls}
              />
            </Field>

            <Field label="OG Description">
              <textarea
                value={form.ogDescription}
                onChange={(e) => set('ogDescription', e.target.value)}
                rows={2}
                placeholder="Defaults to meta description"
                className={inputCls}
              />
            </Field>

            <Field label="OG Image URL">
              <input
                type="url"
                value={form.ogImage}
                onChange={(e) => set('ogImage', e.target.value)}
                placeholder="https://..."
                className={inputCls}
              />
            </Field>

            <Field label="Canonical URL">
              <input
                type="url"
                value={form.canonicalUrl}
                onChange={(e) => set('canonicalUrl', e.target.value)}
                placeholder="https://..."
                className={inputCls}
              />
            </Field>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.noIndex}
                onChange={(e) => set('noIndex', e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">No-index (hide from search engines)</span>
            </label>

            <button
              onClick={() => void handleSave()}
              disabled={saving}
              className="w-full py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-md transition-colors"
            >
              {saving ? 'Saving…' : 'Save SEO Meta'}
            </button>
          </div>
        )}
      </div>

      {/* Right column — Google snippet preview */}
      <div className="space-y-5">
        <div className="bg-white border border-gray-200 rounded-lg p-5">
          <h2 className="text-sm font-semibold text-gray-900 mb-4">Google Search Preview</h2>
          <GoogleSnippet
            title={form.ogTitle || form.title || 'Page Title'}
            description={form.ogDescription || form.description || 'Meta description will appear here.'}
            url={form.canonicalUrl || 'https://your-store.com/page-slug'}
          />
        </div>

        {meta !== null && (
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 text-xs text-gray-500 space-y-1">
            <p className="font-medium text-gray-700 text-xs">Stored record</p>
            {meta.id ? (
              <>
                <p>ID: <span className="font-mono">{meta.id}</span></p>
                <p>Updated: {new Date(meta.updated_at).toLocaleString()}</p>
              </>
            ) : (
              <p className="italic">Auto-generated fallback — not yet saved to DB</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Google Snippet Preview
// ─────────────────────────────────────────────────────────────────────────────

interface GoogleSnippetProps {
  title: string;
  description: string;
  url: string;
}

function GoogleSnippet({ title, description, url }: GoogleSnippetProps): JSX.Element {
  const displayUrl = url
    .replace(/^https?:\/\//, '')
    .split('?')[0]
    ?.slice(0, 60) ?? url;

  const displayTitle = title.slice(0, 60) + (title.length > 60 ? '…' : '');
  const displayDesc = description.slice(0, 160) + (description.length > 160 ? '…' : '');

  return (
    <div className="font-sans max-w-xl bg-white">
      {/* URL breadcrumb */}
      <p className="text-xs text-gray-500 mb-0.5 truncate">{displayUrl}</p>

      {/* Blue title */}
      <p className="text-lg text-blue-700 font-normal leading-snug cursor-pointer hover:underline truncate">
        {displayTitle || <span className="italic text-gray-400">Page Title</span>}
      </p>

      {/* Description */}
      <p className="text-sm text-gray-600 leading-relaxed mt-1">
        {displayDesc || <span className="italic text-gray-400">Meta description…</span>}
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Redirects tab
// ─────────────────────────────────────────────────────────────────────────────

function RedirectsTab(): JSX.Element {
  const [redirects, setRedirects] = useState<SeoRedirect[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromPath, setFromPath] = useState('');
  const [toPath, setToPath] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setRedirects(await seoApi.getRedirects());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleCreate = async (): Promise<void> => {
    if (!fromPath.startsWith('/') || !toPath) return;
    setCreating(true);
    setError('');
    try {
      await seoApi.createRedirect({ fromPath, toPath });
      setFromPath('');
      setToPath('');
      await reload();
    } catch (err) {
      setError(
        isAxiosError(err) ? (err.response?.data?.message ?? 'Failed to create redirect.') : 'Failed.',
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Add redirect form */}
      <div className="bg-white border border-gray-200 rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-gray-900">Add 301 Redirect</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              From Path <span className="text-gray-400">(must start with /)</span>
            </label>
            <input
              type="text"
              value={fromPath}
              onChange={(e) => setFromPath(e.target.value)}
              placeholder="/old-page"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">To Path / URL</label>
            <input
              type="text"
              value={toPath}
              onChange={(e) => setToPath(e.target.value)}
              placeholder="/new-page"
              className={inputCls}
            />
          </div>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <button
          onClick={() => void handleCreate()}
          disabled={!fromPath.startsWith('/') || !toPath || creating}
          className="px-4 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-md transition-colors"
        >
          {creating ? 'Creating…' : 'Add Redirect'}
        </button>
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">
            All Redirects{' '}
            <span className="ml-1 text-gray-400 font-normal">({redirects.length})</span>
          </h2>
        </div>
        {loading ? (
          <p className="px-5 py-8 text-sm text-gray-400 text-center">Loading…</p>
        ) : redirects.length === 0 ? (
          <p className="px-5 py-8 text-sm text-gray-400 text-center">No redirects configured.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left text-xs font-medium text-gray-500 px-5 py-3">From</th>
                <th className="text-left text-xs font-medium text-gray-500 px-5 py-3">To</th>
                <th className="text-left text-xs font-medium text-gray-500 px-5 py-3">Code</th>
                <th className="text-left text-xs font-medium text-gray-500 px-5 py-3">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {redirects.map((r) => (
                <tr key={r.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-mono text-xs text-gray-800">{r.from_path}</td>
                  <td className="px-5 py-3 font-mono text-xs text-gray-600 max-w-xs truncate">
                    {r.to_path}
                  </td>
                  <td className="px-5 py-3">
                    <span className="inline-block px-2 py-0.5 bg-amber-100 text-amber-800 text-xs rounded font-medium">
                      {r.status_code}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-gray-400">
                    {new Date(r.created_at).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sitemap tab
// ─────────────────────────────────────────────────────────────────────────────

function SitemapTab(): JSX.Element {
  const [xml, setXml] = useState('');
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setXml(await seoApi.getSitemap());
    } catch {
      setError('Failed to load sitemap.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRegenerate = async (): Promise<void> => {
    setRegenerating(true);
    setError('');
    try {
      setXml(await seoApi.regenerateSitemap());
    } catch {
      setError('Regeneration failed.');
    } finally {
      setRegenerating(false);
    }
  };

  // Extract <loc> entries for the preview list
  const urls = xml
    ? Array.from(xml.matchAll(/<loc>(.*?)<\/loc>/g)).map((m) => m[1] ?? '')
    : [];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-gray-900">Sitemap</h2>
          <p className="text-xs text-gray-500 mt-0.5">
            Auto-generated from all active products and categories. Cached for 1 hour.
          </p>
        </div>
        <button
          onClick={() => void handleRegenerate()}
          disabled={regenerating}
          className="px-4 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-md transition-colors"
        >
          {regenerating ? 'Regenerating…' : 'Force Regenerate'}
        </button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {loading ? (
        <p className="text-sm text-gray-400">Loading sitemap…</p>
      ) : (
        <>
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100">
              <p className="text-xs font-medium text-gray-500">{urls.length} URLs indexed</p>
            </div>
            <ul className="divide-y divide-gray-50 max-h-80 overflow-y-auto">
              {urls.map((url, i) => (
                <li key={i} className="px-5 py-2 text-xs font-mono text-gray-700 hover:bg-gray-50">
                  {url}
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-4">
            <p className="text-xs font-medium text-gray-500 mb-2">Raw XML</p>
            <pre className="text-xs text-gray-600 bg-gray-50 p-3 rounded overflow-x-auto max-h-64 whitespace-pre-wrap">
              {xml}
            </pre>
          </div>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Robots.txt tab
// ─────────────────────────────────────────────────────────────────────────────

function RobotsTab(): JSX.Element {
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    seoApi
      .getRobots()
      .then(setContent)
      .catch(() => setError('Failed to load robots.txt.'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (): Promise<void> => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await seoApi.updateRobots(content);
      setSuccess('robots.txt saved successfully.');
    } catch {
      setError('Save failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h2 className="text-sm font-semibold text-gray-900">robots.txt</h2>
        <p className="text-xs text-gray-500 mt-0.5">
          Controls which pages search engine crawlers can access. Changes take effect within 1 hour.
        </p>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {success && <p className="text-sm text-green-700">{success}</p>}

      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : (
        <>
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={16}
            spellCheck={false}
            className="w-full font-mono text-sm border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary-500 resize-y"
          />
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="px-5 py-2 text-sm font-semibold bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-md transition-colors"
          >
            {saving ? 'Saving…' : 'Save robots.txt'}
          </button>
        </>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared UI primitives
// ─────────────────────────────────────────────────────────────────────────────

const inputCls =
  'w-full text-sm border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500';

interface FieldProps {
  label: string;
  hint?: string;
  children: React.ReactNode;
}

function Field({ label, hint, children }: FieldProps): JSX.Element {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 mb-1">
        {label}
        {hint && <span className="ml-1 text-gray-400 font-normal">— {hint}</span>}
      </label>
      {children}
    </div>
  );
}

function CharCount({
  value,
  warn,
  max,
}: {
  value: string;
  warn: number;
  max: number;
}): JSX.Element {
  const len = value.length;
  const color = len > max ? 'text-red-500' : len > warn ? 'text-amber-500' : 'text-gray-400';
  return (
    <p className={`text-xs mt-0.5 text-right ${color}`}>
      {len}/{max}
    </p>
  );
}
