import { api } from './api';

export interface FlatCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  parent_id: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CategoryNode extends FlatCategory {
  children: CategoryNode[];
}

export interface CreateCategoryPayload {
  name: string;
  slug?: string;
  description?: string;
  imageUrl?: string;
  parentId?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface UpdateCategoryPayload {
  name?: string;
  slug?: string;
  description?: string;
  imageUrl?: string;
  parentId?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}

export interface ReorderItem {
  id: string;
  sortOrder: number;
}

export const categoriesApi = {
  /** Fetch the full nested category tree */
  getTree: (): Promise<CategoryNode[]> =>
    api.get<CategoryNode[]>('/categories').then((r) => r.data),

  /** Fetch a single category by slug (with direct children) */
  getBySlug: (slug: string): Promise<FlatCategory & { children: FlatCategory[] }> =>
    api.get(`/categories/${slug}`).then((r) => r.data),

  /** Create a new category */
  create: (payload: CreateCategoryPayload): Promise<FlatCategory> =>
    api.post<FlatCategory>('/categories', payload).then((r) => r.data),

  /** Update a category */
  update: (id: string, payload: UpdateCategoryPayload): Promise<FlatCategory> =>
    api.put<FlatCategory>(`/categories/${id}`, payload).then((r) => r.data),

  /** Delete a category (children promoted to root) */
  remove: (id: string): Promise<void> => api.delete(`/categories/${id}`).then(() => undefined),

  /** Batch-update sort_order for reorder */
  reorder: (items: ReorderItem[]): Promise<void> =>
    api.put('/categories/reorder', { items }).then(() => undefined),

  /** Upload a category image */
  uploadImage: (id: string, file: File): Promise<FlatCategory> => {
    const form = new FormData();
    form.append('image', file);
    return api
      .post<FlatCategory>(`/categories/${id}/image`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data);
  },
};
