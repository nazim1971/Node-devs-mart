/**
 * Homepage — tenant-aware server component.
 *
 * SEO:
 *  - generateMetadata() derives title/description/OG from store settings.
 *  - WebSite JSON-LD with SearchAction enables Google Sitelinks Search Box.
 *  - Canonical URL is set per-tenant (custom domain or subdomain).
 *
 * ISR:
 *  - Featured products: revalidate every 60 s, tag tenant-{id}-products.
 *  - Categories: revalidate every 300 s, tag tenant-{id}-categories.
 *  - On product/category update, the NestJS API calls POST /api/revalidate
 *    with the relevant tag to purge the cache immediately.
 */

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Image from 'next/image';
import Link from 'next/link';

import { fetchCategories, fetchFeaturedProducts } from '../lib/storefront-api';
import { decodeTenantHeader, TENANT_DATA_HEADER } from '../lib/tenant';
import { buildCanonicalUrl, buildWebsiteJsonLd } from '../lib/seo';
import { formatPrice } from '../lib/format';

// ── Dynamic metadata ──────────────────────────────────────────────────────────

export async function generateMetadata(): Promise<Metadata> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);

  if (!tenantData) return { title: 'Store' };

  const canonical = buildCanonicalUrl('/', tenantData);

  return {
    title: {
      template: `%s | ${tenantData.store.name}`,
      default: tenantData.store.name,
    },
    description:
      tenantData.store.description ?? `Shop at ${tenantData.store.name}`,
    alternates: { canonical },
    openGraph: {
      title: tenantData.store.name,
      description:
        tenantData.store.description ?? `Shop at ${tenantData.store.name}`,
      url: canonical,
      type: 'website',
      siteName: tenantData.store.name,
      ...(tenantData.store.logoUrl
        ? { images: [{ url: tenantData.store.logoUrl }] }
        : {}),
    },
  };
}

// ── Homepage ──────────────────────────────────────────────────────────────────

export default async function HomePage(): Promise<JSX.Element> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);

  if (!tenantData) {
    // Middleware did not inject tenant — should not normally happen
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-gray-400 text-sm">
        Store configuration is loading…
      </div>
    );
  }

  const [featuredProducts, categories] = await Promise.all([
    fetchFeaturedProducts(tenantData.tenant.id).catch(() => []),
    fetchCategories(tenantData.tenant.id).catch(() => []),
  ]);

  const currency = tenantData.store.currency;
  const topCategories = categories.slice(0, 8);

  const siteUrl = buildCanonicalUrl('/', tenantData);
  const websiteJsonLd = buildWebsiteJsonLd(tenantData.store.name, siteUrl);

  return (
    <>
      {/* ── Structured data ────────────────────────────────────────────────── */}
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: server-controlled structured data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
      />

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-primary-600 to-primary-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 md:py-28 flex flex-col items-center text-center gap-6">
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold leading-tight tracking-tight">
            Welcome to{' '}
            <span className="text-white/90">{tenantData.store.name}</span>
          </h1>
          {tenantData.store.description && (
            <p className="text-lg text-white/70 max-w-2xl">
              {tenantData.store.description}
            </p>
          )}
          <div className="flex gap-3 flex-wrap justify-center">
            <Link
              href="/search"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-primary-700 font-semibold text-sm shadow hover:bg-gray-50 transition-colors"
            >
              Shop now
            </Link>
            <Link
              href="/categories"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full border border-white/30 text-white font-semibold text-sm hover:bg-white/10 transition-colors"
            >
              Browse categories
            </Link>
          </div>
        </div>
        {/* Decorative blob */}
        <div
          aria-hidden
          className="absolute -top-20 -right-20 w-80 h-80 rounded-full bg-white/5 pointer-events-none"
        />
      </section>

      {/* ── Category strip ────────────────────────────────────────────────── */}
      {topCategories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <h2 className="text-xl font-semibold text-gray-900 mb-5">Shop by category</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {topCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="group flex flex-col items-center gap-2 p-3 rounded-xl border border-gray-100 hover:border-primary-200 hover:bg-primary-50 transition-colors text-center"
              >
                {cat.image_url ? (
                  <div className="w-12 h-12 rounded-full overflow-hidden border border-gray-200">
                    <Image
                      src={cat.image_url}
                      alt={cat.name}
                      width={48}
                      height={48}
                      className="object-cover w-full h-full"
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center text-primary-600 text-lg font-bold group-hover:bg-primary-200 transition-colors">
                    {cat.name[0]?.toUpperCase()}
                  </div>
                )}
                <span className="text-xs font-medium text-gray-700 group-hover:text-primary-700 leading-tight">
                  {cat.name}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Featured products ─────────────────────────────────────────────── */}
      {featuredProducts.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-xl font-semibold text-gray-900">Featured products</h2>
            <Link
              href="/search?isFeatured=true"
              className="text-sm font-medium text-primary-600 hover:text-primary-800 transition-colors"
            >
              View all →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {featuredProducts.map((product) => (
              <Link
                key={product.id}
                href={`/product/${product.slug}`}
                className="group rounded-xl border border-gray-100 overflow-hidden hover:border-primary-200 hover:shadow-md transition-all"
              >
                {/* Thumbnail */}
                <div className="aspect-square bg-gray-50 overflow-hidden">
                  {product.thumbnail ? (
                    <Image
                      src={product.thumbnail}
                      alt={product.title}
                      width={400}
                      height={400}
                      className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-200">
                      <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M13.5 10.5h.008v.008H13.5V10.5z" />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="p-3">
                  <h3 className="text-sm font-medium text-gray-900 leading-snug line-clamp-2 group-hover:text-primary-700 transition-colors">
                    {product.title}
                  </h3>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-base font-semibold text-gray-900">
                      {formatPrice(product.price, currency)}
                    </span>
                    {product.compare_price && (
                      <span className="text-xs text-gray-400 line-through">
                        {formatPrice(product.compare_price, currency)}
                      </span>
                    )}
                  </div>
                  {product.stock === 0 && (
                    <span className="mt-1 inline-block text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-600 font-medium">
                      Out of stock
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Placeholder CTA ───────────────────────────────────────────────── */}
      <section className="bg-gray-50 border-t border-gray-100 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-3">
            Discover everything we offer
          </h2>
          <p className="text-gray-500 text-sm mb-6 max-w-md mx-auto">
            Browse our full catalog of products, handpicked for you.
          </p>
          <Link
            href="/search"
            className="inline-flex items-center gap-2 px-8 py-3 rounded-full bg-primary-600 text-white font-semibold text-sm hover:bg-primary-700 transition-colors shadow"
          >
            See all products
          </Link>
        </div>
      </section>
    </>
  );
}

