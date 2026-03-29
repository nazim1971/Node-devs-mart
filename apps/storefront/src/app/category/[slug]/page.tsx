/**
 * Category page — /category/[slug]
 *
 * SEO:
 *  - generateMetadata() fetches SeoMeta for this category from the API.
 *    Falls back to category name + description if no custom SEO record exists.
 *  - BreadcrumbList JSON-LD for rich results.
 *  - Canonical URL derived from tenant domain.
 *
 * ISR:
 *  - Products cache tag: tenant-{id}-products  (60 s default revalidation)
 *  - Category cache tag: tenant-{id}-category-{slug} (300 s)
 *  - Both tags are purged via POST /api/revalidate after admin edits.
 *
 * Filters:
 *  - Sort, minPrice, maxPrice are read from ?searchParams and forwarded
 *    to the API. The CategoryFilters client component updates them without
 *    a full page reload.
 */

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import Link from 'next/link';

import {
  fetchCategoryBySlug,
  fetchProductsByCategory,
  fetchSeoMeta,
} from '../../../lib/storefront-api';
import { decodeTenantHeader, TENANT_DATA_HEADER } from '../../../lib/tenant';
import {
  buildCanonicalUrl,
  buildBreadcrumbJsonLd,
  type BreadcrumbItem,
} from '../../../lib/seo';
import { ProductCard } from '../../_components/ProductCard';
import { Pagination } from '../../_components/Pagination';
import { CategoryFilters } from '../../_components/CategoryFilters';

// ── Types ─────────────────────────────────────────────────────────────────────

type PageProps = {
  params: { slug: string };
  searchParams: {
    page?: string;
    minPrice?: string;
    maxPrice?: string;
    sort?: string;
  };
};

// ── Metadata ──────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);
  if (!tenantData) return {};

  try {
    const [category, seoMeta] = await Promise.all([
      fetchCategoryBySlug(params.slug, tenantData.tenant.id),
      fetchSeoMeta('category', params.slug, tenantData.tenant.id),
    ]);

    const canonical = buildCanonicalUrl(`/category/${params.slug}`, tenantData);
    const title = seoMeta?.title ?? category.name;
    const description =
      seoMeta?.description ??
      category.description ??
      `Shop ${category.name} products at ${tenantData.store.name}`;
    const ogImage = seoMeta?.ogImage ?? category.image_url;

    return {
      title,
      description,
      alternates: { canonical },
      openGraph: {
        title: seoMeta?.ogTitle ?? title,
        description: seoMeta?.ogDescription ?? description,
        url: canonical,
        type: 'website',
        ...(ogImage ? { images: [{ url: ogImage }] } : {}),
      },
      robots: seoMeta?.noIndex ? { index: false } : undefined,
    };
  } catch {
    return {};
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function CategoryPage({
  params,
  searchParams,
}: PageProps): Promise<JSX.Element> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);
  if (!tenantData) notFound();

  // Parse search params — safe: always coerce to valid defaults
  const page = Math.max(1, parseInt(searchParams.page ?? '1', 10) || 1);
  const [sortBy, sortOrder] = (searchParams.sort ?? 'createdAt:desc').split(':');

  // Resolve category — 404 if not found
  let category;
  try {
    category = await fetchCategoryBySlug(params.slug, tenantData.tenant.id);
  } catch {
    notFound();
  }

  // Fetch products for this category (parallel-safe — errors degrade gracefully)
  const productsPage = await fetchProductsByCategory(
    {
      categoryId: category.id,
      page,
      limit: 24,
      minPrice: searchParams.minPrice,
      maxPrice: searchParams.maxPrice,
      sortBy,
      sortOrder,
    },
    tenantData.tenant.id,
  ).catch(() => ({ data: [], total: 0, page: 1, limit: 24, totalPages: 0 }));

  // ── Structured data ──────────────────────────────────────────────────────────
  const canonical = buildCanonicalUrl(`/category/${params.slug}`, tenantData);
  const breadcrumbs: BreadcrumbItem[] = [
    { name: tenantData.store.name, url: buildCanonicalUrl('/', tenantData) },
    { name: category.name, url: canonical },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  // searchParams as a plain object for the Pagination component
  const baseParams: Record<string, string> = {};
  if (searchParams.sort) baseParams.sort = searchParams.sort;
  if (searchParams.minPrice) baseParams.minPrice = searchParams.minPrice;
  if (searchParams.maxPrice) baseParams.maxPrice = searchParams.maxPrice;

  return (
    <>
      {/* ── BreadcrumbList JSON-LD ─────────────────────────────────────────── */}
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: server-controlled structured data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* ── Breadcrumb nav ─────────────────────────────────────────────────── */}
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-500 flex items-center gap-2">
          <Link href="/" className="hover:text-primary-600 transition-colors">
            {tenantData.store.name}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-gray-900 font-medium">{category.name}</span>
        </nav>

        <div className="flex gap-8">
          {/* ── Sidebar filters (desktop only) ────────────────────────────────── */}
          <aside className="hidden lg:block w-52 flex-shrink-0">
            <CategoryFilters
              currentSort={searchParams.sort ?? 'createdAt:desc'}
              minPrice={searchParams.minPrice ?? ''}
              maxPrice={searchParams.maxPrice ?? ''}
            />
          </aside>

          {/* ── Product grid ──────────────────────────────────────────────────── */}
          <main className="flex-1 min-w-0">
            <div className="flex items-center justify-between mb-5">
              <h1 className="text-2xl font-bold text-gray-900">{category.name}</h1>
              <span className="text-sm text-gray-500">
                {productsPage.total} product{productsPage.total !== 1 ? 's' : ''}
              </span>
            </div>

            {category.description && (
              <p className="text-gray-600 text-sm mb-6 max-w-2xl">{category.description}</p>
            )}

            {productsPage.data.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {productsPage.data.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    currency={tenantData.store.currency}
                  />
                ))}
              </div>
            ) : (
              <div className="py-24 text-center">
                <p className="text-gray-400 text-sm">No products found in this category.</p>
                {(searchParams.minPrice || searchParams.maxPrice) && (
                  <Link
                    href={`/category/${params.slug}`}
                    className="mt-3 inline-block text-sm text-primary-600 hover:underline"
                  >
                    Clear filters
                  </Link>
                )}
              </div>
            )}

            {productsPage.totalPages > 1 && (
              <div className="mt-10">
                <Pagination
                  currentPage={productsPage.page}
                  totalPages={productsPage.totalPages}
                  baseParams={baseParams}
                />
              </div>
            )}
          </main>
        </div>
      </div>
    </>
  );
}
