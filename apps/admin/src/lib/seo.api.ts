import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SeoMeta {
  id: string;
  entity_type: string;
  entity_id: string;
  title: string | null;
  description: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  canonical_url: string | null;
  no_index: boolean;
  json_ld: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface UpsertSeoMetaPayload {
  title?: string;
  description?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  canonicalUrl?: string;
  noIndex?: boolean;
  jsonLd?: Record<string, unknown>;
}

export interface SeoRedirect {
  id: string;
  from_path: string;
  to_path: string;
  status_code: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateRedirectPayload {
  fromPath: string;
  toPath: string;
}

// ── API client ────────────────────────────────────────────────────────────────

export const seoApi = {
  /** GET /seo/:entityType/:entityId — fetch stored meta (with auto-generated fallback) */
  getMeta: (entityType: string, entityId: string): Promise<SeoMeta> =>
    api.get<SeoMeta>(`/seo/${entityType}/${entityId}`).then((r) => r.data),

  /** PUT /seo/:entityType/:entityId — create or update meta */
  upsertMeta: (
    entityType: string,
    entityId: string,
    payload: UpsertSeoMetaPayload,
  ): Promise<SeoMeta> =>
    api.put<SeoMeta>(`/seo/${entityType}/${entityId}`, payload).then((r) => r.data),

  /** GET /seo/redirects — list all redirects */
  getRedirects: (): Promise<SeoRedirect[]> =>
    api.get<SeoRedirect[]>('/seo/redirects').then((r) => r.data),

  /** POST /seo/redirects — create or overwrite a redirect */
  createRedirect: (payload: CreateRedirectPayload): Promise<SeoRedirect> =>
    api.post<SeoRedirect>('/seo/redirects', payload).then((r) => r.data),

  /** GET /seo/sitemap.xml — returns the raw XML string */
  getSitemap: (): Promise<string> =>
    api.get<string>('/seo/sitemap.xml', { responseType: 'text' }).then((r) => r.data as string),

  /** POST /seo/sitemap/regenerate — purge cache and rebuild sitemap */
  regenerateSitemap: (): Promise<string> =>
    api
      .post<string>('/seo/sitemap/regenerate', null, { responseType: 'text' })
      .then((r) => r.data as string),

  /** GET /seo/robots — returns robots.txt content as plain text */
  getRobots: (): Promise<string> =>
    api.get<string>('/seo/robots', { responseType: 'text' }).then((r) => r.data as string),

  /** PUT /seo/robots — update robots.txt content */
  updateRobots: (robotsTxt: string): Promise<void> =>
    api.put('/seo/robots', { robotsTxt }).then(() => undefined),
};
