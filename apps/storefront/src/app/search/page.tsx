/**
 * Search results page — /search
 *
 * SEO:
 *  - Search pages are excluded from indexing (robots: noindex) to avoid
 *    thin/duplicate content penalties.
 *  - Canonical URL is set to /search (without query string) so crawlers
 *    don't index paginated variants.
 *
 * ISR:
 *  - Results are fetched with cache: 'no-store' so users always see the
 *    latest inventory. Search pages are never statically cached.
 *
 * Data flow:
 *  - ?q=<query>   — keyword
 *  - ?page=<n>    — pagination (defaults to 1)
 *  - SearchBox client component updates ?q without a full reload.
 */

import type { Metadata } from 'next';
import { headers } from 'next/headers';

import { fetchSearchResults } from '../../lib/storefront-api';
import { decodeTenantHeader, TENANT_DATA_HEADER } from '../../lib/tenant';
import { buildCanonicalUrl } from '../../lib/seo';
import { ProductCard } from '../_components/ProductCard';
import { Pagination } from '../_components/Pagination';
import { SearchBox } from '../_components/SearchBox';

// ── Types ─────────────────────────────────────────────────────────────────────

type PageProps = {
  searchParams: { q?: string; page?: string };
};

// ── Metadata ──────────────────────────────────────────────────────────────────

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);
  if (!tenantData) return {};

  const q = searchParams.q?.trim() ?? '';
  const canonical = buildCanonicalUrl('/search', tenantData);

  return {
    title: q ? `Search: "${q}"` : 'Search',
    description: q
      ? `Search results for "${q}" at ${tenantData.store.name}`
      : `Search ${tenantData.store.name}`,
    alternates: { canonical },
    // Never index search result pages — avoid thin/duplicate content
    robots: { index: false, follow: true },
  };
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function SearchPage({ searchParams }: PageProps): Promise<JSX.Element> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);

  const q = searchParams.q?.trim() ?? '';
  const page = Math.max(1, parseInt(searchParams.page ?? '1', 10) || 1);

  const empty = { data: [] as Awaited<ReturnType<typeof fetchSearchResults>>['data'], total: 0, page: 1, limit: 24, totalPages: 0 };
  let results = empty;

  if (tenantData && q) {
    results = await fetchSearchResults(q, tenantData.tenant.id, { page }).catch(() => empty);
  }

  const baseParams: Record<string, string> = {};
  if (q) baseParams.q = q;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Search</h1>

      {/* ── Search form ────────────────────────────────────────────────────── */}
      <SearchBox initialQuery={q} />

      {/* ── Results summary ────────────────────────────────────────────────── */}
      {q && (
        <p className="mt-4 text-sm text-gray-500">
          {results.total > 0
            ? `${results.total} result${results.total !== 1 ? 's' : ''} for "${q}"`
            : `No results found for "${q}"`}
        </p>
      )}

      {/* ── Product grid ───────────────────────────────────────────────────── */}
      {results.data.length > 0 && tenantData && (
        <>
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {results.data.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                currency={tenantData.store.currency}
              />
            ))}
          </div>

          {results.totalPages > 1 && (
            <div className="mt-10">
              <Pagination
                currentPage={results.page}
                totalPages={results.totalPages}
                baseParams={baseParams}
              />
            </div>
          )}
        </>
      )}

      {/* ── Empty state ────────────────────────────────────────────────────── */}
      {!q && (
        <div className="mt-16 text-center text-gray-400 text-sm">
          Type a keyword above to search our catalog.
        </div>
      )}
    </div>
  );
}
