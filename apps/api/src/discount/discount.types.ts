// ── Per-row shapes returned from raw SQL queries ──────────────────────────────

export interface DiscountRow {
  id: string;
  code: string | null;
  type: string; // 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING' | 'BXGY'
  value: number;
  min_order_amount: number | null;
  max_discount_amount: number | null;
  usage_limit: number | null;
  usage_count: number;
  per_customer_limit: number | null;
  is_active: boolean;
  starts_at: Date | null;
  ends_at: Date | null;
  applies_to: string; // 'ORDER' | 'PRODUCT' | 'CATEGORY'
  applies_to_ids: string[];
  rule_config: BxgyRuleConfig | Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface BxgyRuleConfig {
  buy_quantity: number;
  get_quantity: number;
}

// ── Discount evaluation result ────────────────────────────────────────────────

export interface DiscountResult {
  discountId: string;
  /** Monetary amount to subtract from order subtotal. */
  discountAmount: number;
  /** If true, the shipping cost for this order should be zeroed out. */
  freeShipping: boolean;
  description: string;
}

// ── Cart item shape exposed to the engine (no price-manipulation possible) ────

export interface CartItemForDiscount {
  productId: string;
  variantId: string | null;
  price: number;
  quantity: number;
  /** Populated by DiscountService when evaluating CATEGORY discounts. */
  categoryId?: string | null;
}

// ── API response shapes ───────────────────────────────────────────────────────

export interface DiscountSummary {
  id: string;
  code: string | null;
  type: string;
  value: number;
  minOrderAmount: number | null;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  usageCount: number;
  perCustomerLimit: number | null;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  appliesTo: string;
  appliesToIds: string[];
  ruleConfig: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface ValidateCouponResult {
  valid: boolean;
  discountAmount: number;
  freeShipping: boolean;
  description: string;
}
