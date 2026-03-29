import { api } from './api';

// ── Shared types ──────────────────────────────────────────────────────────────

export interface ProductVariant {
  id: string;
  product_id: string;
  title: string;
  sku: string | null;
  price: string; // NUMERIC returned as string by Postgres
  stock: number;
  weight: string | null;
  options: Record<string, string> | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  alt_text: string | null;
  sort_order: number;
}

export interface Product {
  id: string;
  store_id: string;
  title: string;
  slug: string;
  description: string | null;
  price: string; // NUMERIC as string
  compare_price: string | null;
  sku: string | null;
  barcode: string | null;
  stock: number;
  weight: string | null;
  is_active: boolean;
  is_featured: boolean;
  category_id: string | null;
  tags: string[];
  created_at: string;
  updated_at: string;
  variants: ProductVariant[];
  images: ProductImage[];
}

export interface ProductListItem {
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
  created_at: string;
  updated_at: string;
}

export interface ProductListResponse {
  data: ProductListItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ── Request payloads ──────────────────────────────────────────────────────────

export interface CreateVariantPayload {
  title: string;
  sku?: string;
  price: number;
  stock: number;
  weight?: number;
  options?: Record<string, string>;
  sortOrder?: number;
}

export interface CreateProductPayload {
  title: string;
  slug?: string;
  description?: string;
  price: number;
  comparePrice?: number;
  sku?: string;
  barcode?: string;
  stock: number;
  weight?: number;
  isActive?: boolean;
  isFeatured?: boolean;
  categoryId?: string;
  tags?: string[];
  variants?: CreateVariantPayload[];
}

export interface UpdateVariantPayload extends Partial<CreateVariantPayload> {
  id?: string;
}

export interface UpdateProductPayload {
  title?: string;
  slug?: string;
  description?: string;
  price?: number;
  comparePrice?: number | null;
  sku?: string;
  barcode?: string;
  stock?: number;
  weight?: number;
  isActive?: boolean;
  isFeatured?: boolean;
  categoryId?: string | null;
  tags?: string[];
  variants?: UpdateVariantPayload[];
}

export interface ImageOrderItem {
  id: string;
  sortOrder: number;
}

export interface ProductQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  isActive?: boolean;
  isFeatured?: boolean;
  tag?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
}

// ── API client ────────────────────────────────────────────────────────────────

export const productsApi = {
  /** List products with pagination and filters */
  list: (params?: ProductQueryParams): Promise<ProductListResponse> =>
    api.get<ProductListResponse>('/products', { params }).then((r) => r.data),

  /** Get single product by slug (with variants + images) */
  getBySlug: (slug: string): Promise<Product> =>
    api.get<Product>(`/products/${slug}`).then((r) => r.data),

  /** Get single product by ID — reuse getBySlug with the ID as slug param */
  getById: (id: string): Promise<Product> =>
    api.get<Product>(`/products/${id}`).then((r) => r.data),

  /** Create a product */
  create: (payload: CreateProductPayload): Promise<Product> =>
    api.post<Product>('/products', payload).then((r) => r.data),

  /** Update a product */
  update: (id: string, payload: UpdateProductPayload): Promise<Product> =>
    api.put<Product>(`/products/${id}`, payload).then((r) => r.data),

  /** Delete a product */
  remove: (id: string): Promise<void> => api.delete(`/products/${id}`).then(() => undefined),

  /** Reorder / delete images */
  updateImages: (id: string, images: ImageOrderItem[]): Promise<Product> =>
    api.put<Product>(`/products/${id}/images`, { images }).then((r) => r.data),

  /** Upload a single product image */
  uploadImage: (id: string, file: File): Promise<Product> => {
    const form = new FormData();
    form.append('image', file);
    return api
      .post<Product>(`/products/${id}/images/upload`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },

  /** Bulk import products from a CSV file */
  bulkImport: (file: File): Promise<{ imported: number; errors: string[] }> => {
    const form = new FormData();
    form.append('file', file);
    return api
      .post<{ imported: number; errors: string[] }>('/products/bulk-import', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
};
