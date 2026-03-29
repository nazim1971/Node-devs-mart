import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { getApiErrorMessage } from '../../lib/api';
import { categoriesApi } from '../../lib/categories.api';
import type { ProductListItem, ProductListResponse, ProductQueryParams } from '../../lib/products.api';
import { productsApi } from '../../lib/products.api';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtPrice(str: string | null | undefined): string {
  if (!str) return '—';
  const n = parseFloat(str);
  if (Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
}

// ── CSV import modal ───────────────────────────────────────────────────────────

interface CsvImportModalProps {
  onClose: () => void;
  onDone: () => void;
}

function CsvImportModal({ onClose, onDone }: CsvImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ imported: number; errors: string[] } | null>(null);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const res = await productsApi.bulkImport(file);
      setResult(res);
      onDone();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <h2 className="text-lg font-semibold mb-4">Bulk Import via CSV</h2>
        <p className="text-sm text-gray-500 mb-4">
          CSV columns (header required):{' '}
          <code className="bg-gray-100 px-1 rounded text-xs">
            title, price, stock, sku, description, category_id, tags, is_active
          </code>
        </p>

        {result ? (
          <div className="space-y-3">
            <p className="text-green-700 font-medium">{result.imported} products imported.</p>
            {result.errors.length > 0 && (
              <div className="bg-red-50 rounded p-3 space-y-1 max-h-40 overflow-y-auto">
                {result.errors.map((e, i) => (
                  <p key={i} className="text-xs text-red-600">{e}</p>
                ))}
              </div>
            )}
            <button type="button" onClick={onClose} className="btn btn-primary w-full">
              Close
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center cursor-pointer hover:border-primary-400 transition-colors"
              onClick={() => inputRef.current?.click()}
            >
              {file ? (
                <p className="text-sm font-medium text-gray-700">{file.name}</p>
              ) : (
                <p className="text-sm text-gray-400">Click to select a CSV file</p>
              )}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />

            {error && <p className="text-sm text-red-600">{error}</p>}

            <div className="flex gap-3">
              <button type="button" onClick={onClose} className="btn btn-ghost flex-1">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleImport()}
                disabled={!file || loading}
                className="btn btn-primary flex-1"
              >
                {loading ? 'Importing…' : 'Import'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Delete confirm modal ───────────────────────────────────────────────────────

interface DeleteModalProps {
  product: ProductListItem;
  onClose: () => void;
  onDeleted: () => void;
}

function DeleteModal({ product, onClose, onDeleted }: DeleteModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDelete = async () => {
    setLoading(true);
    setError('');
    try {
      await productsApi.remove(product.id);
      onDeleted();
    } catch (err) {
      setError(getApiErrorMessage(err));
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-4">
        <h2 className="text-lg font-semibold">Delete product?</h2>
        <p className="text-sm text-gray-600">
          <strong>{product.title}</strong> will be permanently deleted. This cannot be undone.
        </p>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-3 justify-end">
          <button type="button" onClick={onClose} className="btn btn-ghost">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={loading}
            className="btn btn-danger"
          >
            {loading ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function ProductsPage(): JSX.Element {
  const navigate = useNavigate();
  const [response, setResponse] = useState<ProductListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [isActive, setIsActive] = useState('');
  const [page, setPage] = useState(1);
  const LIMIT = 20;

  // Modals
  const [deletingProduct, setDeletingProduct] = useState<ProductListItem | null>(null);
  const [showCsvImport, setShowCsvImport] = useState(false);

  // Trigger to force a re-fetch after mutations
  const [refreshTick, setRefreshTick] = useState(0);
  const refresh = () => setRefreshTick((t) => t + 1);

  // Category options for filter
  const [categoryOptions, setCategoryOptions] = useState<{ id: string; name: string }[]>([]);

  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    categoriesApi.getTree().then((tree) => {
      const flat: { id: string; name: string }[] = [];
      const walk = (nodes: typeof tree) => {
        for (const n of nodes) {
          flat.push({ id: n.id, name: n.name });
          walk(n.children);
        }
      };
      walk(tree);
      setCategoryOptions(flat);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (searchTimeout.current) clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => {
      if (searchTimeout.current) clearTimeout(searchTimeout.current);
    };
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      setLoading(true);
      setError('');
      const params: ProductQueryParams = { page, limit: LIMIT };
      if (debouncedSearch) params.search = debouncedSearch;
      if (categoryId) params.categoryId = categoryId;
      if (isActive !== '') params.isActive = isActive === 'true';
      try {
        const res = await productsApi.list(params);
        if (!cancelled) setResponse(res);
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchData();
    return () => { cancelled = true; };
  }, [page, debouncedSearch, categoryId, isActive, refreshTick]);

  const products = response?.data ?? [];
  const totalPages = response?.totalPages ?? 1;

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          {response && (
            <p className="text-sm text-gray-500 mt-0.5">
              {response.total} total product{response.total !== 1 ? 's' : ''}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setShowCsvImport(true)}
            className="btn btn-ghost text-sm"
          >
            Import CSV
          </button>
          <button
            type="button"
            onClick={() => navigate('/products/new')}
            className="btn btn-primary text-sm"
          >
            + New product
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Search products…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="input flex-1 min-w-[200px] max-w-xs"
        />
        <select
          value={categoryId}
          onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
          className="input w-48"
        >
          <option value="">All categories</option>
          {categoryOptions.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={isActive}
          onChange={(e) => { setIsActive(e.target.value); setPage(1); }}
          className="input w-36"
        >
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-4 py-3 text-sm">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-400 text-sm">
            Loading…
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400">
            <p className="text-sm">No products found</p>
            <button
              type="button"
              onClick={() => navigate('/products/new')}
              className="mt-3 btn btn-primary text-sm"
            >
              Create your first product
            </button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-3 font-medium text-gray-600 w-12" />
                <th className="text-left px-4 py-3 font-medium text-gray-600">Product</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Price</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Stock</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Status</th>
                <th className="text-left px-4 py-3 font-medium text-gray-600">Updated</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                  {/* Thumbnail */}
                  <td className="px-4 py-3">
                    {p.thumbnail ? (
                      <img
                        src={p.thumbnail}
                        alt={p.title}
                        className="w-10 h-10 rounded-lg object-cover border border-gray-200"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-300">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M13.5 10.5h.008v.008H13.5V10.5z" />
                        </svg>
                      </div>
                    )}
                  </td>

                  {/* Title + tags */}
                  <td className="px-4 py-3">
                    <Link
                      to={`/products/${p.id}/edit`}
                      className="font-medium text-gray-900 hover:text-primary-600 transition-colors"
                    >
                      {p.title}
                    </Link>
                    {p.is_featured && (
                      <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-700 font-medium uppercase">
                        Featured
                      </span>
                    )}
                    {p.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {p.tags.slice(0, 3).map((t) => (
                          <span key={t} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-500">
                            {t}
                          </span>
                        ))}
                        {p.tags.length > 3 && (
                          <span className="text-[10px] text-gray-400">+{p.tags.length - 3}</span>
                        )}
                      </div>
                    )}
                  </td>

                  {/* Price */}
                  <td className="px-4 py-3 text-gray-700">
                    <span>{fmtPrice(p.price)}</span>
                    {p.compare_price && (
                      <span className="ml-1.5 text-xs text-gray-400 line-through">
                        {fmtPrice(p.compare_price)}
                      </span>
                    )}
                  </td>

                  {/* Stock */}
                  <td className="px-4 py-3">
                    <span
                      className={[
                        'font-medium',
                        p.stock === 0 ? 'text-red-600' : p.stock < 10 ? 'text-yellow-600' : 'text-gray-700',
                      ].join(' ')}
                    >
                      {p.stock}
                    </span>
                  </td>

                  {/* Status */}
                  <td className="px-4 py-3">
                    <span
                      className={[
                        'inline-flex items-center text-xs px-2 py-0.5 rounded-full font-medium',
                        p.is_active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-100 text-gray-500',
                      ].join(' ')}
                    >
                      {p.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>

                  {/* Date */}
                  <td className="px-4 py-3 text-gray-400 whitespace-nowrap">
                    {new Date(p.updated_at).toLocaleDateString()}
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Link
                      to={`/products/${p.id}/edit`}
                      className="text-primary-600 hover:text-primary-800 font-medium mr-3"
                    >
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeletingProduct(p)}
                      className="text-red-500 hover:text-red-700 font-medium"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="btn btn-ghost"
          >
            ← Previous
          </button>
          <span className="text-gray-500">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="btn btn-ghost"
          >
            Next →
          </button>
        </div>
      )}

      {/* Modals */}
      {showCsvImport && (
        <CsvImportModal
          onClose={() => setShowCsvImport(false)}
          onDone={() => refresh()}
        />
      )}
      {deletingProduct && (
        <DeleteModal
          product={deletingProduct}
          onClose={() => setDeletingProduct(null)}
          onDeleted={() => { setDeletingProduct(null); refresh(); }}
        />
      )}
    </div>
  );
}
