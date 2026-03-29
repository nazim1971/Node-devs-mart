import { api } from './api';

// ── Types ─────────────────────────────────────────────────────────────────────

export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING' | 'BXGY';
export type DiscountAppliesTo = 'ORDER' | 'PRODUCT' | 'CATEGORY';

export interface Discount {
  id: string;
  code: string | null;
  type: DiscountType;
  value: number;
  minOrderAmount: number | null;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  appliesTo: DiscountAppliesTo;
  appliesToIds: string[];
  ruleConfig: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface DiscountListResponse {
  data: Discount[];
  total: number;
  page: number;
  limit: number;
}

export interface CreateDiscountPayload {
  code?: string;
  type: DiscountType;
  value: number;
  minOrderAmount?: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  perCustomerLimit?: number;
  isActive: boolean;
  startsAt?: string;
  endsAt?: string;
  appliesTo: DiscountAppliesTo;
  appliesToIds: string[];
  ruleConfig: Record<string, unknown>;
}

export type UpdateDiscountPayload = Partial<CreateDiscountPayload>;

export interface DiscountQueryParams {
  page?: number;
  limit?: number;
  type?: DiscountType;
  hasCode?: boolean;
  activeOnly?: boolean;
}

// ── API client ────────────────────────────────────────────────────────────────

export const discountsApi = {
  list: (params?: DiscountQueryParams): Promise<DiscountListResponse> =>
    api.get<DiscountListResponse>('/discounts', { params }).then((r) => r.data),

  get: (id: string): Promise<Discount> => api.get<Discount>(`/discounts/${id}`).then((r) => r.data),

  create: (payload: CreateDiscountPayload): Promise<Discount> =>
    api.post<Discount>('/discounts', payload).then((r) => r.data),

  update: (id: string, payload: UpdateDiscountPayload): Promise<Discount> =>
    api.put<Discount>(`/discounts/${id}`, payload).then((r) => r.data),

  delete: (id: string): Promise<void> => api.delete(`/discounts/${id}`).then(() => undefined),
};
