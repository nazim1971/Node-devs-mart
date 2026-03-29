import { api } from './api';

// ── Response types ────────────────────────────────────────────────────────────

export interface RevenueDataPoint {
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
  step: string;
  label: string;
  count: number;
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

export interface DashboardQuery {
  period?: 'daily' | 'weekly' | 'monthly';
  from?: string;
  to?: string;
  topProductsLimit?: number;
  recentOrdersLimit?: number;
  lowStockThreshold?: number;
}

// ── API functions ─────────────────────────────────────────────────────────────

export async function getDashboard(query: DashboardQuery = {}): Promise<DashboardData> {
  const params = new URLSearchParams();
  if (query.period) params.set('period', query.period);
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  if (query.topProductsLimit) params.set('topProductsLimit', String(query.topProductsLimit));
  if (query.recentOrdersLimit) params.set('recentOrdersLimit', String(query.recentOrdersLimit));
  if (query.lowStockThreshold) params.set('lowStockThreshold', String(query.lowStockThreshold));

  const res = await api.get<DashboardData>(`/analytics/dashboard?${params.toString()}`);
  return res.data;
}
