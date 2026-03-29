import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';
import { getTenantStore } from '../tenant/tenant.context';

/** Inferred type of the per-tenant Prisma client returned by PrismaService.forTenant() */
type TenantDb = ReturnType<PrismaService['forTenant']>;

import type {
  DashboardData,
  FunnelRow,
  FunnelStep,
  LowStockRow,
  RecentOrderRow,
  RevenueDataPoint,
  RevenueRow,
  TopProduct,
  TopProductRow,
} from './analytics.types';
import type { DashboardQueryDto } from './dto/dashboard-query.dto';
import type { TrackEventDto } from './dto/track-event.dto';

const FUNNEL_ORDER: Array<{ step: string; label: string }> = [
  { step: 'pageview', label: 'Page Views' },
  { step: 'add_to_cart', label: 'Add to Cart' },
  { step: 'checkout_started', label: 'Checkout Started' },
  { step: 'order_completed', label: 'Orders Completed' },
];

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ── Public: event tracking ────────────────────────────────────────────────

  /**
   * Insert a raw analytics event for the current tenant.
   * Called from the controller and (for order_completed) from the BullMQ processor.
   */
  async trackEvent(dto: TrackEventDto): Promise<void> {
    const db = this.prisma.forTenant();
    const store = getTenantStore();
    const schemaName = store?.schemaName;

    if (!schemaName) {
      throw new Error('trackEvent called without tenant context');
    }

    // Ensure this month's partition exists before inserting
    await this.ensureCurrentMonthPartition(db, schemaName);

    await db.$executeRawUnsafe(
      `INSERT INTO "${schemaName}"."analytics_events"
         (event_type, entity_type, entity_id, customer_id, session_id, revenue, metadata)
       VALUES ($1, $2, $3::uuid, $4::uuid, $5, $6, $7::jsonb)`,
      dto.eventType,
      dto.entityType ?? null,
      dto.entityId ?? null,
      dto.customerId ?? null,
      dto.sessionId ?? null,
      dto.revenue ?? null,
      JSON.stringify({}),
    );
  }

  /**
   * Insert an order_completed event from a background job (no HTTP context).
   * Uses the explicit schemaName from the job payload.
   */
  async trackOrderCompleted(
    schemaName: string,
    orderId: string,
    amount: number,
    currency: string,
    gateway: string,
  ): Promise<void> {
    const db = this.prisma.forTenant();

    await this.ensureCurrentMonthPartition(db, schemaName);

    await db.$executeRawUnsafe(
      `INSERT INTO "${schemaName}"."analytics_events"
         (event_type, entity_id, revenue, metadata)
       VALUES ('order_completed', $1::uuid, $2, $3::jsonb)`,
      orderId,
      amount,
      JSON.stringify({ currency, gateway }),
    );
  }

  // ── Public: dashboard data ────────────────────────────────────────────────

  async getDashboard(query: DashboardQueryDto): Promise<DashboardData> {
    const db = this.prisma.forTenant();
    const store = getTenantStore();
    const schemaName = store!.schemaName;

    const { fromDate, toDate } = this.resolveDateRange(query.from, query.to);

    const [revenue, topProducts, funnelRows, recentOrders, lowStockAlerts] = await Promise.all([
      this.queryRevenue(db, schemaName, query.period ?? 'daily', fromDate, toDate),
      this.queryTopProducts(db, schemaName, fromDate, toDate, query.topProductsLimit ?? 10),
      this.queryFunnel(db, schemaName, fromDate, toDate),
      this.queryRecentOrders(db, schemaName, query.recentOrdersLimit ?? 10),
      this.queryLowStock(db, schemaName, query.lowStockThreshold ?? 10),
    ]);

    const funnel = this.buildFunnelSteps(funnelRows);
    const summary = this.buildSummary(revenue, funnelRows);

    return { summary, revenue, topProducts, funnel, recentOrders, lowStockAlerts };
  }

  // ── Partition management ──────────────────────────────────────────────────

  /**
   * Creates the current month's partition for analytics_events if it does not
   * already exist.  PostgreSQL's "IF NOT EXISTS" makes this idempotent.
   *
   * Naming convention: analytics_events_YYYY_MM
   */
  async ensureCurrentMonthPartition(db: TenantDb, schemaName: string): Promise<void> {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;

    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;

    const suffix = `${year}_${String(month).padStart(2, '0')}`;
    const partName = `analytics_events_${suffix}`;
    const fromDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const toDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;

    try {
      await db.$executeRawUnsafe(
        `CREATE TABLE IF NOT EXISTS "${schemaName}"."${partName}"
           PARTITION OF "${schemaName}"."analytics_events"
           FOR VALUES FROM ('${fromDate}') TO ('${toDate}')`,
      );
    } catch (err) {
      // Partition may already exist on a race — log and continue
      this.logger.warn(`Partition create skipped: ${(err as Error).message}`);
    }
  }

  // ── Private query helpers ─────────────────────────────────────────────────

  private async queryRevenue(
    db: TenantDb,
    schema: string,
    period: 'daily' | 'weekly' | 'monthly',
    from: Date,
    to: Date,
  ): Promise<RevenueDataPoint[]> {
    const trunc = period === 'monthly' ? 'month' : period === 'weekly' ? 'week' : 'day';

    const rows = await db.$queryRawUnsafe<RevenueRow[]>(
      `SELECT
         date_trunc('${trunc}', created_at AT TIME ZONE 'UTC')::date::text AS date,
         COALESCE(SUM(revenue), 0)::text                                   AS revenue,
         COUNT(*)::text                                                     AS orders
       FROM "${schema}"."analytics_events"
       WHERE event_type = 'order_completed'
         AND created_at >= $1::timestamptz
         AND created_at <  $2::timestamptz
       GROUP BY 1
       ORDER BY 1`,
      from.toISOString(),
      to.toISOString(),
    );

    return rows.map((r: RevenueRow) => ({
      date: r.date,
      revenue: parseFloat(r.revenue),
      orders: parseInt(r.orders, 10),
    }));
  }

  private async queryTopProducts(
    db: TenantDb,
    schema: string,
    from: Date,
    to: Date,
    limit: number,
  ): Promise<TopProduct[]> {
    const rows = await db.$queryRawUnsafe<TopProductRow[]>(
      `SELECT
         oi.product_id::text,
         MAX(oi.title)                         AS title,
         SUM(oi.quantity)::text                AS units_sold,
         SUM(oi.price * oi.quantity)::text     AS revenue
       FROM "${schema}"."order_items" oi
       JOIN "${schema}"."orders" o ON o.id = oi.order_id
       WHERE o.status NOT IN ('CANCELLED', 'REFUNDED')
         AND o.created_at >= $1::timestamptz
         AND o.created_at <  $2::timestamptz
       GROUP BY oi.product_id
       ORDER BY units_sold DESC
       LIMIT $3`,
      from.toISOString(),
      to.toISOString(),
      limit,
    );

    return rows.map((r: TopProductRow) => ({
      productId: r.product_id,
      title: r.title,
      unitsSold: parseInt(r.units_sold, 10),
      revenue: parseFloat(r.revenue),
    }));
  }

  private async queryFunnel(
    db: TenantDb,
    schema: string,
    from: Date,
    to: Date,
  ): Promise<FunnelRow[]> {
    return db.$queryRawUnsafe<FunnelRow[]>(
      `SELECT
         event_type,
         COUNT(*)::text AS event_count
       FROM "${schema}"."analytics_events"
       WHERE event_type = ANY(ARRAY['pageview','add_to_cart','checkout_started','order_completed'])
         AND created_at >= $1::timestamptz
         AND created_at <  $2::timestamptz
       GROUP BY event_type`,
      from.toISOString(),
      to.toISOString(),
    );
  }

  private async queryRecentOrders(db: TenantDb, schema: string, limit: number) {
    const rows = await db.$queryRawUnsafe<RecentOrderRow[]>(
      `SELECT
         o.id          AS order_id,
         o.order_number::text,
         COALESCE(c.first_name || ' ' || c.last_name, 'Guest') AS customer_name,
         o.total::text,
         o.currency,
         o.status,
         o.created_at
       FROM "${schema}"."orders" o
       LEFT JOIN "${schema}"."customers" c ON c.id = o.customer_id
       ORDER BY o.created_at DESC
       LIMIT $1`,
      limit,
    );

    return rows.map((r: RecentOrderRow) => ({
      orderId: r.order_id,
      orderNumber: parseInt(r.order_number, 10),
      customerName: r.customer_name,
      total: parseFloat(r.total),
      currency: r.currency,
      status: r.status,
      createdAt: r.created_at.toISOString(),
    }));
  }

  private async queryLowStock(db: TenantDb, schema: string, threshold: number) {
    const rows = await db.$queryRawUnsafe<LowStockRow[]>(
      `SELECT
         id::text  AS product_id,
         title,
         sku,
         stock
       FROM "${schema}"."products"
       WHERE is_active = TRUE
         AND stock <= $1
       ORDER BY stock ASC
       LIMIT 50`,
      threshold,
    );

    return rows.map((r: LowStockRow) => ({
      productId: r.product_id,
      title: r.title,
      sku: r.sku,
      stock: r.stock,
    }));
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private buildFunnelSteps(rows: FunnelRow[]): FunnelStep[] {
    const countMap = new Map<string, number>(
      rows.map((r) => [r.event_type, parseInt(r.event_count, 10)]),
    );
    const pageviews = countMap.get('pageview') ?? 0;

    return FUNNEL_ORDER.map(({ step, label }) => {
      const count = countMap.get(step) ?? 0;
      return {
        step: step as FunnelStep['step'],
        label,
        count,
        conversionRate: pageviews > 0 ? Math.min(100, (count / pageviews) * 100) : 0,
      };
    });
  }

  private buildSummary(revenue: RevenueDataPoint[], funnelRows: FunnelRow[]) {
    const totalRevenue = revenue.reduce((s, r) => s + r.revenue, 0);
    const totalOrders = revenue.reduce((s, r) => s + r.orders, 0);
    const pageviewRow = funnelRows.find((r) => r.event_type === 'pageview');
    const totalPageviews = pageviewRow ? parseInt(pageviewRow.event_count, 10) : 0;
    const conversionRate =
      totalPageviews > 0 ? Math.min(100, (totalOrders / totalPageviews) * 100) : 0;

    return { totalRevenue, totalOrders, totalPageviews, conversionRate };
  }

  private resolveDateRange(fromStr?: string, toStr?: string): { fromDate: Date; toDate: Date } {
    const toDate = toStr ? new Date(toStr) : new Date();
    toDate.setUTCHours(23, 59, 59, 999);

    const fromDate = fromStr
      ? new Date(fromStr)
      : new Date(toDate.getTime() - 30 * 24 * 60 * 60 * 1000);
    fromDate.setUTCHours(0, 0, 0, 0);

    return { fromDate, toDate };
  }
}
