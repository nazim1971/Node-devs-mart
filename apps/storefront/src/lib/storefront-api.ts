/**
 * Server-side API client for the storefront.
 *
 * Use this only in Server Components / Route Handlers — never in client
 * components. Uses native `fetch` with Next.js cache tags for ISR.
 */

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:3001/api/v1';

import type { StorefrontTenantData } from './tenant';

/** Generic fetch wrapper with error handling */
async function apiFetch<T>(
  path: string,
  options?: RequestInit & { next?: { revalidate?: number; tags?: string[] } },
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message ?? `API error ${res.status}: ${path}`);
  }

  return res.json() as Promise<T>;
}

// ── Storefront read-only API calls (all ISR-cacheable) ────────────────────────

/** Product list item as returned by GET /products */
export interface SfProductListItem {
  id: string;
  title: string;
  slug: string;
  price: string;
  compare_price: string | null;
  stock: number;
  is_active: boolean;
  is_featured: boolean;
  category_id: string | null;
  tags: string[];
  thumbnail: string | null;
}

/** Full product detail */
export interface SfProduct extends SfProductListItem {
  description: string | null;
  sku: string | null;
  barcode: string | null;
  weight: string | null;
  images: Array<{ id: string; url: string; alt_text: string | null; sort_order: number }>;
  variants: Array<{
    id: string;
    title: string;
    sku: string | null;
    price: string;
    stock: number;
    options: Record<string, string> | null;
  }>;
}

export interface SfCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  parent_id: string | null;
  is_active: boolean;
  sort_order: number;
  children: SfCategory[];
}

export interface SfProductPage {
  data: SfProductListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Fetch tenant context by host — called from middleware only (no-store) */
export async function fetchTenantByHost(host: string): Promise<StorefrontTenantData> {
  return apiFetch<StorefrontTenantData>(`/storefront/tenant?host=${encodeURIComponent(host)}`, {
    cache: 'no-store',
  });
}

/** Fetch featured products for homepage */
export async function fetchFeaturedProducts(tenantId: string): Promise<SfProductListItem[]> {
  const data = await apiFetch<SfProductPage>('/products?isFeatured=true&limit=8&isActive=true', {
    headers: { 'x-tenant-id': tenantId },
    next: { revalidate: 60, tags: [`tenant-${tenantId}-products`] },
  });
  return data.data;
}

/** Fetch category tree for navigation / homepage */
export async function fetchCategories(tenantId: string): Promise<SfCategory[]> {
  return apiFetch<SfCategory[]>('/categories', {
    headers: { 'x-tenant-id': tenantId },
    next: { revalidate: 300, tags: [`tenant-${tenantId}-categories`] },
  });
}

/** Fetch product by slug */
export async function fetchProduct(slug: string, tenantId: string): Promise<SfProduct> {
  return apiFetch<SfProduct>(`/products/${slug}`, {
    headers: { 'x-tenant-id': tenantId },
    next: { revalidate: 60, tags: [`tenant-${tenantId}-product-${slug}`] },
  });
}

// ── Extended storefront API calls ─────────────────────────────────────────────

/** SEO meta as returned by GET /seo/:entityType/:entityId */
export interface SfSeoMeta {
  title: string | null;
  description: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  canonicalUrl: string | null;
  noIndex: boolean;
  jsonLd: Record<string, unknown> | null;
}

/** Fetch a single category by slug */
export async function fetchCategoryBySlug(slug: string, tenantId: string): Promise<SfCategory> {
  return apiFetch<SfCategory>(`/categories/${slug}`, {
    headers: { 'x-tenant-id': tenantId },
    next: {
      revalidate: 300,
      tags: [`tenant-${tenantId}-categories`, `tenant-${tenantId}-category-${slug}`],
    },
  });
}

/** Fetch a paginated, filtered product list for a category */
export async function fetchProductsByCategory(
  params: {
    categoryId: string;
    page?: number;
    limit?: number;
    minPrice?: string;
    maxPrice?: string;
    sortBy?: string;
    sortOrder?: string;
  },
  tenantId: string,
): Promise<SfProductPage> {
  const qs = new URLSearchParams({
    categoryId: params.categoryId,
    isActive: 'true',
    page: String(params.page ?? 1),
    limit: String(params.limit ?? 24),
  });
  if (params.minPrice) qs.set('minPrice', params.minPrice);
  if (params.maxPrice) qs.set('maxPrice', params.maxPrice);
  if (params.sortBy) qs.set('sortBy', params.sortBy);
  if (params.sortOrder) qs.set('sortOrder', params.sortOrder);

  return apiFetch<SfProductPage>(`/products?${qs.toString()}`, {
    headers: { 'x-tenant-id': tenantId },
    next: {
      revalidate: 60,
      tags: [`tenant-${tenantId}-products`, `tenant-${tenantId}-cat-products-${params.categoryId}`],
    },
  });
}

/**
 * Fetch SEO meta for an entity (product, category, page).
 * Returns null instead of throwing when the entity has no custom SEO record.
 */
export async function fetchSeoMeta(
  entityType: string,
  entityId: string,
  tenantId: string,
): Promise<SfSeoMeta | null> {
  try {
    return await apiFetch<SfSeoMeta>(`/seo/${entityType}/${entityId}`, {
      headers: { 'x-tenant-id': tenantId },
      next: {
        revalidate: 300,
        tags: [`tenant-${tenantId}-seo-${entityType}-${entityId}`],
      },
    });
  } catch {
    return null;
  }
}

/**
 * Search products by keyword. Always fetches fresh (no ISR cache) since
 * search results must reflect the latest inventory without stale pages.
 */
export async function fetchSearchResults(
  query: string,
  tenantId: string,
  params: { page?: number; limit?: number } = {},
): Promise<SfProductPage> {
  const qs = new URLSearchParams({
    search: query,
    isActive: 'true',
    page: String(params.page ?? 1),
    limit: String(params.limit ?? 24),
  });
  return apiFetch<SfProductPage>(`/products?${qs.toString()}`, {
    headers: { 'x-tenant-id': tenantId },
    cache: 'no-store',
  });
}
