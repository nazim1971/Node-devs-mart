/**
 * Product detail page — /product/[slug]
 *
 * SEO:
 *  - generateMetadata() fetches SeoMeta from the API (custom title, description,
 *    ogImage). Falls back to product.title / product.description if absent.
 *  - Product schema JSON-LD (price, availability, brand, image).
 *  - BreadcrumbList JSON-LD.
 *  - Canonical URL derived from tenant domain.
 *  - OG image set to first product image (or custom ogImage from SeoMeta).
 *
 * ISR:
 *  - Per-product cache tag: tenant-{id}-product-{slug} (60 s default).
 *  - Purged immediately via POST /api/revalidate on product save.
 */

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import Link from 'next/link';

import { fetchProduct, fetchSeoMeta } from '../../../lib/storefront-api';
import { decodeTenantHeader, TENANT_DATA_HEADER } from '../../../lib/tenant';
import {
  buildCanonicalUrl,
  buildProductJsonLd,
  buildBreadcrumbJsonLd,
  type BreadcrumbItem,
} from '../../../lib/seo';
import { formatPrice, percentOff } from '../../../lib/format';
import { ProductGallery } from '../../_components/ProductGallery';
import { VariantSelector } from '../../_components/VariantSelector';

// ── Types ─────────────────────────────────────────────────────────────────────

type PageProps = { params: { slug: string } };

// ── Metadata ──────────────────────────────────────────────────────────────────

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);
  if (!tenantData) return {};

  try {
    const [product, seoMeta] = await Promise.all([
      fetchProduct(params.slug, tenantData.tenant.id),
      fetchSeoMeta('product', params.slug, tenantData.tenant.id),
    ]);

    const canonical = buildCanonicalUrl(`/product/${params.slug}`, tenantData);

    // Determine title & description — custom SEO > product data > fallback
    const title = seoMeta?.title ?? product.title;
    const rawDesc =
      seoMeta?.description ??
      (product.description
        ? product.description.replace(/<[^>]*>/g, '').slice(0, 155)
        : null) ??
      `Buy ${product.title} at ${tenantData.store.name}`;
    const ogImage = seoMeta?.ogImage ?? product.images[0]?.url ?? null;

    return {
      title,
      description: rawDesc,
      alternates: { canonical },
      openGraph: {
        title: seoMeta?.ogTitle ?? title,
        description: seoMeta?.ogDescription ?? rawDesc,
        url: canonical,
        type: 'website',
        ...(ogImage
          ? { images: [{ url: ogImage, alt: product.title }] }
          : {}),
      },
      robots: seoMeta?.noIndex ? { index: false } : undefined,
    };
  } catch {
    return {};
  }
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function ProductPage({ params }: PageProps): Promise<JSX.Element> {
  const encoded = headers().get(TENANT_DATA_HEADER);
  const tenantData = decodeTenantHeader(encoded);
  if (!tenantData) notFound();

  let product;
  try {
    product = await fetchProduct(params.slug, tenantData.tenant.id);
  } catch {
    notFound();
  }

  const { currency } = tenantData.store;
  const canonical = buildCanonicalUrl(`/product/${params.slug}`, tenantData);

  // ── Structured data ──────────────────────────────────────────────────────────
  const breadcrumbs: BreadcrumbItem[] = [
    { name: tenantData.store.name, url: buildCanonicalUrl('/', tenantData) },
    { name: product.title, url: canonical },
  ];
  const productJsonLd = buildProductJsonLd(product, tenantData.store.name, currency, canonical);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  // ── Pricing ──────────────────────────────────────────────────────────────────
  const priceFormatted = formatPrice(product.price, currency);
  const comparePriceFormatted = product.compare_price
    ? formatPrice(product.compare_price, currency)
    : null;
  const discount = product.compare_price
    ? percentOff(product.price, product.compare_price)
    : 0;
  const inStock = product.stock > 0;

  return (
    <>
      {/* ── Product JSON-LD ────────────────────────────────────────────────── */}
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: server-controlled structured data
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productJsonLd) }}
      />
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
          <span className="text-gray-900 font-medium line-clamp-1">{product.title}</span>
        </nav>

        {/* ── Two-column layout ─────────────────────────────────────────────── */}
        <div className="lg:grid lg:grid-cols-2 lg:gap-12 xl:gap-16">
          {/* Left — image gallery */}
          <ProductGallery images={product.images} title={product.title} />

          {/* Right — product info */}
          <div className="mt-8 lg:mt-0">
            {/* Title */}
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 leading-snug">
              {product.title}
            </h1>

            {/* Price */}
            <div className="mt-4 flex items-baseline gap-3 flex-wrap">
              <span className="text-2xl font-semibold text-gray-900">{priceFormatted}</span>
              {comparePriceFormatted && (
                <span className="text-base text-gray-400 line-through">{comparePriceFormatted}</span>
              )}
              {discount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-xs font-bold">
                  -{discount}%
                </span>
              )}
            </div>

            {/* Availability */}
            <p
              className={`mt-2 text-sm font-medium ${
                inStock ? 'text-green-600' : 'text-red-500'
              }`}
            >
              {inStock ? `In stock (${product.stock} available)` : 'Out of stock'}
            </p>

            {/* Variant selector */}
            {product.variants.length > 0 && (
              <div className="mt-6">
                <VariantSelector variants={product.variants} currency={currency} />
              </div>
            )}

            {/* Add to cart — placeholder (Step 11 adds cart logic) */}
            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={!inStock}
                className="flex-1 py-3 px-6 rounded-full bg-primary-600 text-white font-semibold text-sm hover:bg-primary-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow"
              >
                {inStock ? 'Add to cart' : 'Out of stock'}
              </button>
            </div>

            {/* Tags */}
            {product.tags.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {product.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/search?q=${encodeURIComponent(tag)}`}
                    className="px-3 py-1 text-xs rounded-full bg-gray-100 text-gray-600 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            )}

            {/* Description (rich text from Tiptap — rendered as HTML) */}
            {product.description && (
              <div className="mt-8 border-t border-gray-100 pt-6">
                <h2 className="text-sm font-semibold text-gray-900 mb-3">Description</h2>
                <div
                  className="prose prose-sm text-gray-600 max-w-none"
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: API strips dangerous tags via DOMPurify on input
                  dangerouslySetInnerHTML={{ __html: product.description }}
                />
              </div>
            )}

            {/* SKU / Barcode metadata */}
            {(product.sku ?? product.barcode) && (
              <dl className="mt-6 border-t border-gray-100 pt-4 grid grid-cols-2 gap-y-2 text-xs text-gray-500">
                {product.sku && (
                  <>
                    <dt className="font-medium text-gray-700">SKU</dt>
                    <dd>{product.sku}</dd>
                  </>
                )}
                {product.barcode && (
                  <>
                    <dt className="font-medium text-gray-700">Barcode</dt>
                    <dd>{product.barcode}</dd>
                  </>
                )}
              </dl>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
