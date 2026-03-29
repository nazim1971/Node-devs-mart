// ── Event types ───────────────────────────────────────────────────────────────

export type EventType = 'pageview' | 'add_to_cart' | 'checkout_started' | 'order_completed';

export type EntityType = 'product' | 'category' | 'homepage' | 'search';

// ── Query result row shapes (raw SQL) ─────────────────────────────────────────

export interface RevenueRow {
  date: string;
  revenue: string; // NUMERIC comes back as string from Prisma
  orders: string;
}

export interface TopProductRow {
  product_id: string;
  title: string;
  units_sold: string;
  revenue: string;
}

export interface FunnelRow {
  event_type: string;
  event_count: string;
}

export interface RecentOrderRow {
  order_id: string;
  order_number: string;
  customer_name: string;
  total: string;
  currency: string;
  status: string;
  created_at: Date;
}

export interface LowStockRow {
  product_id: string;
  title: string;
  sku: string | null;
  stock: number;
}

// ── API response shapes ───────────────────────────────────────────────────────

export interface RevenueDataPoint {
  /** ISO date: YYYY-MM-DD (daily), YYYY-MM (monthly), YYYY-WNN (weekly) */
  date: string;
  revenue: number;
  orders: number;
}

export interface TopProduct {
  productId: string;
  title: string;
  unitsSold: number;
  revenue: number;
}

export interface FunnelStep {
  step: EventType;
  label: string;
  count: number;
  /** Fraction of pageviews that reached this step (0–100). */
  conversionRate: number;
}

export interface RecentOrder {
  orderId: string;
  orderNumber: number;
  customerName: string;
  total: number;
  currency: string;
  status: string;
  createdAt: string;
}

export interface LowStockProduct {
  productId: string;
  title: string;
  sku: string | null;
  stock: number;
}

export interface AnalyticsSummary {
  totalRevenue: number;
  totalOrders: number;
  totalPageviews: number;
  /** (orders / pageviews) × 100, capped at 100. */
  conversionRate: number;
}

export interface DashboardData {
  summary: AnalyticsSummary;
  revenue: RevenueDataPoint[];
  topProducts: TopProduct[];
  funnel: FunnelStep[];
  recentOrders: RecentOrder[];
  lowStockAlerts: LowStockProduct[];
}
