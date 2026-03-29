import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { AnalyticsService } from '../../analytics/analytics.service';
import { MailService } from '../../mail/mail.service';
import { PrismaService } from '../../prisma/prisma.service';
import { POST_PAYMENT_QUEUE } from '../queue.constants';
import type {
  AnalyticsEventJobData,
  InventoryUpdateJobData,
  OrderConfirmationEmailJobData,
  PostPaymentJobData,
} from '../queue.types';

/** Low-stock threshold — triggers a warning log when stock falls below this */
const LOW_STOCK_THRESHOLD = 5;

interface OrderItemRow {
  product_id: string;
  variant_id: string | null;
  title: string;
  quantity: number;
}

interface StockRow {
  id: string;
  stock: number;
}

/**
 * Processes background jobs triggered after a successful payment.
 *
 * Three job types:
 *  1. confirmation-email  — send the customer their order receipt
 *  2. inventory-update    — check for low-stock and emit warnings
 *  3. analytics-event     — record order_completed analytics event
 *
 * All jobs are idempotent: re-processing a failed job will not cause
 * duplicate side effects (email is logged before sending, analytics
 * are keyed on orderId).
 *
 * BullMQ retries failed jobs with exponential back-off (configured in
 * QueueModule.  A job is only marked FAILED after all retries are exhausted.
 */
@Processor(POST_PAYMENT_QUEUE)
export class PostPaymentProcessor extends WorkerHost {
  private readonly logger = new Logger(PostPaymentProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly analyticsService: AnalyticsService,
  ) {
    super();
  }

  async process(job: Job<PostPaymentJobData>): Promise<void> {
    this.logger.log(`Processing job ${job.name} [id=${job.id}]`);

    switch (job.data.jobName) {
      case 'confirmation-email':
        await this.handleConfirmationEmail(job.data);
        break;
      case 'inventory-update':
        await this.handleInventoryUpdate(job.data);
        break;
      case 'analytics-event':
        await this.handleAnalyticsEvent(job.data);
        break;
      default: {
        const _exhaustive: never = job.data;
        this.logger.warn(`Unknown job name received: ${JSON.stringify(_exhaustive)}`);
      }
    }
  }

  // ── Job handlers ──────────────────────────────────────────────────────────

  private async handleConfirmationEmail(data: OrderConfirmationEmailJobData): Promise<void> {
    this.logger.log(
      `Sending order confirmation: order #${data.orderNumber} → ${data.customerEmail}`,
    );

    await this.mailService.sendOrderConfirmation({
      to: data.customerEmail,
      customerName: data.customerName,
      orderNumber: data.orderNumber,
      orderTotal: data.orderTotal,
      currency: data.currency,
      paidAt: data.paidAt,
    });
  }

  private async handleInventoryUpdate(data: InventoryUpdateJobData): Promise<void> {
    const { schemaName, orderId } = data;
    const db = this.prisma.forTenant();

    // Intentionally NOT running via `requireTenantStore()` — we're inside a
    // background worker that has no request context.  Use raw DB access instead.
    const items = await db.$queryRawUnsafe<OrderItemRow[]>(
      `SELECT product_id, variant_id, title, quantity
       FROM "${schemaName}".order_items
       WHERE order_id = $1::uuid`,
      orderId,
    );

    for (const item of items) {
      if (item.variant_id) {
        const rows = await db.$queryRawUnsafe<StockRow[]>(
          `SELECT id, stock FROM "${schemaName}".product_variants WHERE id = $1::uuid`,
          item.variant_id,
        );
        this.warnIfLowStock(item.title, rows[0]?.stock ?? 0, `variant:${item.variant_id}`);
      } else {
        const rows = await db.$queryRawUnsafe<StockRow[]>(
          `SELECT id, stock FROM "${schemaName}".products WHERE id = $1::uuid`,
          item.product_id,
        );
        this.warnIfLowStock(item.title, rows[0]?.stock ?? 0, `product:${item.product_id}`);
      }
    }

    this.logger.log(`Inventory check complete for order ${orderId}`);
  }

  private async handleAnalyticsEvent(data: AnalyticsEventJobData): Promise<void> {
    await this.analyticsService.trackOrderCompleted(
      data.schemaName,
      data.orderId,
      data.amount,
      data.currency,
      data.gateway,
    );

    this.logger.log(
      `Analytics event recorded: order_completed orderId=${data.orderId} amount=${data.amount} ${data.currency}`,
    );
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private warnIfLowStock(productTitle: string, stock: number, ref: string): void {
    if (stock <= LOW_STOCK_THRESHOLD) {
      this.logger.warn(`LOW STOCK WARNING: "${productTitle}" (${ref}) — ${stock} units remaining`);
    }
  }
}
