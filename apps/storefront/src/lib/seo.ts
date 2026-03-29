/**
 * SEO utilities for the storefront.
 *
 * Pure functions — no imports from 'next/*' so they're safe to call
 * from both Server Components and Route Handlers.
 */

import type { StorefrontTenantData } from './tenant';
import type { SfProduct } from './storefront-api';

// ── Canonical URL ─────────────────────────────────────────────────────────────

const SF_DOMAIN =
  process.env.NEXT_PUBLIC_STOREFRONT_DOMAIN?.replace(/^https?:\/\//, '').replace(/\/$/, '') ??
  'localhost:3000';

/**
 * Build a full canonical URL for a given path.
 * Uses the tenant's customDomain if set, otherwise derives from subdomain.
 */
export function buildCanonicalUrl(path: string, tenantData: StorefrontTenantData): string {
  const rawDomain = tenantData.tenant.customDomain ?? `${tenantData.tenant.subdomain}.${SF_DOMAIN}`;
  const protocol = rawDomain.startsWith('localhost') ? 'http' : 'https';
  return `${protocol}://${rawDomain}${path}`;
}

// ── Breadcrumb JSON-LD ────────────────────────────────────────────────────────

export interface BreadcrumbItem {
  name: string;
  url: string;
}

export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

// ── Product JSON-LD (Product schema) ─────────────────────────────────────────

export function buildProductJsonLd(
  product: SfProduct,
  storeName: string,
  currency: string,
  canonicalUrl: string,
): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    ...(product.description ? { description: product.description } : {}),
    image: product.images.map((img) => img.url),
    ...(product.sku ? { sku: product.sku } : {}),
    ...(product.barcode ? { gtin: product.barcode } : {}),
    brand: {
      '@type': 'Brand',
      name: storeName,
    },
    offers: {
      '@type': 'Offer',
      url: canonicalUrl,
      priceCurrency: currency,
      price: product.price,
      availability:
        product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      seller: {
        '@type': 'Organization',
        name: storeName,
      },
    },
  };
}

// ── WebSite JSON-LD ───────────────────────────────────────────────────────────

export function buildWebsiteJsonLd(storeName: string, siteUrl: string): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: storeName,
    url: siteUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${siteUrl}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}
