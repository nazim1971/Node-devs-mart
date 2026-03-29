import { randomUUID } from 'crypto';

import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Queue } from 'bullmq';

import { PrismaService } from '../prisma/prisma.service';
import { POST_PAYMENT_QUEUE, PostPaymentJobName } from '../queue/queue.constants';
import type { PostPaymentJobData } from '../queue/queue.types';
import { requireTenantStore } from '../tenant/tenant.context';

import type { InitiatePaymentDto } from './dto/initiate-payment.dto';
import type { UpdateSslCommerzConfigDto, UpdateStripeConfigDto } from './dto/payment-config.dto';
import {
  PaymentGatewayFactory,
  type SupportedProvider,
  type TenantPaymentGateways,
} from './gateways/payment-gateway.factory';

// ── Row shapes ────────────────────────────────────────────────────────────────

interface OrderRow {
  id: string;
  orderNumber: number;
  status: string;
  total: number;
  currency: string;
  customerId: string | null;
  customerEmail: string | null;
  customerName: string | null;
}

interface PaymentRow {
  id: string;
  orderId: string;
  provider: string;
  status: string;
  gatewayRef: string | null;
  amount: number;
  currency: string;
  refundedAmount: number;
}

// ── Public response shapes ────────────────────────────────────────────────────

export interface InitiatePaymentResponse {
  paymentId: string;
  gateway: SupportedProvider;
  /**
   * Stripe: send to the frontend so Stripe.js can call
   * `stripe.confirmCardPayment(clientSecret)`.
   */
  clientSecret?: string;
  /**
   * SSLCommerz: redirect the customer's browser to this URL to complete payment
   * on SSLCommerz's hosted page.
   */
  redirectUrl?: string;
}

export interface GatewayConfigResponse {
  STRIPE?: { enabled: boolean; publishableKey?: string };
  SSLCOMMERZ?: { enabled: boolean; isSandbox?: boolean; storeId?: string };
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gatewayFactory: PaymentGatewayFactory,
    @InjectQueue(POST_PAYMENT_QUEUE)
    private readonly postPaymentQueue: Queue<PostPaymentJobData>,
  ) {}

  // ── Initiate payment ──────────────────────────────────────────────────────

  /**
   * Creates a payment intent / session with the requested gateway and
   * persists a PENDING payment row.
   *
   * Returns a clientSecret (Stripe) or redirectUrl (SSLCommerz) so the
   * frontend can complete the payment flow.
   */
  async initiatePayment(
    orderId: string,
    dto: InitiatePaymentDto,
    customerId: string | null,
  ): Promise<InitiatePaymentResponse> {
    const { tenant, schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    // ── Load order ──────────────────────────────────────────────────────────
    const order = await this.fetchOrder(orderId, schemaName, customerId);

    if (order.status !== 'PENDING') {
      throw new BadRequestException(
        `Order is in status "${order.status}" — only PENDING orders can be paid`,
      );
    }

    // ── Prevent duplicate payment initiation ────────────────────────────────
    const existingPayment = await this.findExistingCompletedPayment(orderId, schemaName);
    if (existingPayment) {
      throw new BadRequestException('Order has already been paid');
    }

    // ── Resolve gateway instance ────────────────────────────────────────────
    const provider = dto.gateway as SupportedProvider;
    const gateway = await this.gatewayFactory.forProvider(schemaName, provider);

    const customerName = order.customerName ?? order.customerEmail?.split('@')[0] ?? 'Customer';
    const customerEmail = order.customerEmail ?? '';

    const storeDomain = tenant.customDomain ?? `${tenant.subdomain}.mart.dev`;
    const successUrl =
      dto.successUrl ?? `https://${storeDomain}/checkout/success?orderId=${orderId}`;
    const failUrl = dto.failUrl ?? `https://${storeDomain}/checkout/failed?orderId=${orderId}`;
    const cancelUrl =
      dto.cancelUrl ?? `https://${storeDomain}/checkout/cancelled?orderId=${orderId}`;

    // ── Call gateway ────────────────────────────────────────────────────────
    const result = await gateway.createPayment({
      orderId,
      tenantId: tenant.id,
      amount: order.total,
      currency: order.currency,
      customerEmail,
      customerName,
      successUrl,
      failUrl,
      cancelUrl,
    });

    // ── Persist payment row ─────────────────────────────────────────────────
    const paymentId = randomUUID();

    await db.$executeRawUnsafe(
      `INSERT INTO "${schemaName}".payments
         (id, order_id, provider, status, amount, currency, gateway_ref)
       VALUES
         ($1::uuid, $2::uuid, $3, 'PENDING', $4, $5, $6)`,
      paymentId,
      orderId,
      provider,
      order.total,
      order.currency,
      result.gatewayRef,
    );

    this.logger.log(
      `Payment initiated: id=${paymentId} order=${orderId} gateway=${provider} ref=${result.gatewayRef}`,
    );

    return {
      paymentId,
      gateway: provider,
      clientSecret: result.clientSecret,
      redirectUrl: result.redirectUrl,
    };
  }

  // ── Stripe webhook ────────────────────────────────────────────────────────

  /**
   * Called by PaymentsController with the raw (unparsed) request body and the
   * stripe-signature header.  Delegates to the StripeGateway for signature
   * verification, then updates order/payment status and dispatches BullMQ jobs.
   *
   * IMPORTANT: rawBody must be the original bytes before JSON parsing.
   */
  async handleStripeWebhook(
    rawBody: Buffer,
    signature: string,
    webhookSecret: string,
    stripeSecretKey: string,
  ): Promise<void> {
    const stripeGateway = this.gatewayFactory.stripeForWebhook(webhookSecret, stripeSecretKey);
    const result = await stripeGateway.verifyWebhook(rawBody, signature);

    // Non-payment events (e.g. charge.refunded) — acknowledge and move on
    if (!result.orderId) {
      this.logger.log(`Stripe non-payment event received — no action taken`);
      return;
    }

    await this.finalisePayment({
      orderId: result.orderId,
      gatewayRef: result.gatewayRef,
      provider: 'STRIPE',
      status: result.status,
      amount: result.amount,
      currency: result.currency,
      rawResponse: result.rawResponse,
    });
  }

  // ── SSLCommerz IPN webhook ────────────────────────────────────────────────

  /**
   * Handles SSLCommerz Instant Payment Notifications (IPN).
   * The rawBody contains URL-encoded form data sent by SSLCommerz after payment.
   * SSLCommerz validates the transaction via their API (no HMAC signature).
   */
  async handleSslCommerzWebhook(rawBody: Buffer, schemaName: string): Promise<void> {
    // Parse the URL-encoded body to extract the tran_id (orderId) for factory lookup
    const ipnFields = Object.fromEntries(new URLSearchParams(rawBody.toString('utf8')));
    const orderId = ipnFields['tran_id'];

    if (!orderId) {
      this.logger.warn('SSLCommerz IPN missing tran_id field');
      return;
    }

    const sslGateway = await this.gatewayFactory.forProvider(schemaName, 'SSLCOMMERZ');
    const result = await sslGateway.verifyWebhook(rawBody, '');

    if (!result.orderId) {
      this.logger.log('SSLCommerz IPN verification returned no orderId');
      return;
    }

    await this.finalisePayment({
      orderId: result.orderId,
      gatewayRef: result.gatewayRef,
      provider: 'SSLCOMMERZ',
      status: result.status,
      amount: result.amount,
      currency: result.currency,
      rawResponse: result.rawResponse,
    });
  }

  // ── Refund ────────────────────────────────────────────────────────────────

  async refundOrder(orderId: string, reason?: string): Promise<void> {
    const { schemaName } = requireTenantStore();
    const db = this.prisma.forTenant();

    // ── Load completed payment ──────────────────────────────────────────────
    const payments = await db.$queryRawUnsafe<PaymentRow[]>(
      `SELECT
         id,
         order_id         AS "orderId",
         provider,
         status,
         gateway_ref      AS "gatewayRef",
         amount::float    AS "amount",
         currency,
         refunded_amount::float AS "refundedAmount"
       FROM "${schemaName}".payments
       WHERE order_id = $1::uuid AND status = 'COMPLETED'
       ORDER BY created_at DESC
       LIMIT 1`,
      orderId,
    );

    if (!payments.length) {
      throw new NotFoundException('No completed payment found for this order');
    }

    const payment = payments[0]!;

    if (!payment.gatewayRef) {
      throw new BadRequestException('Payment has no gateway reference — cannot refund');
    }

    const refundable = payment.amount - payment.refundedAmount;
    if (refundable <= 0) {
      throw new BadRequestException('This order has already been fully refunded');
    }

    // ── Call gateway refund ─────────────────────────────────────────────────
    const provider = payment.provider as SupportedProvider;
    const gateway = await this.gatewayFactory.forProvider(schemaName, provider);

    const refundResult = await gateway.refund({
      gatewayRef: payment.gatewayRef,
      amount: refundable,
      reason,
    });

    this.logger.log(
      `Refund initiated: order=${orderId} ref=${refundResult.refundRef} amount=${refundResult.amount}`,
    );

    // ── Update payment + order status ───────────────────────────────────────
    await db.$executeRawUnsafe(
      `UPDATE "${schemaName}".payments
       SET status = 'REFUNDED',
           refunded_amount = refunded_amount + $1,
           gateway_response = COALESCE(gateway_response, '{}'::jsonb) || $2::jsonb
       WHERE id = $3::uuid`,
      refundResult.amount,
      JSON.stringify({ refundRef: refundResult.refundRef }),
      payment.id,
    );

    await db.$executeRawUnsafe(
      `UPDATE "${schemaName}".orders SET status = 'REFUNDED' WHERE id = $1::uuid`,
      orderId,
    );
  }

  // ── Gateway configuration (admin panel) ──────────────────────────────────

  async getGatewayConfig(): Promise<GatewayConfigResponse> {
    const { schemaName } = requireTenantStore();
    const fullConfig: TenantPaymentGateways =
      await this.gatewayFactory.getGatewayConfig(schemaName);

    // Strip secret keys from the response — only expose safe fields
    return {
      STRIPE: fullConfig.STRIPE
        ? {
            enabled: fullConfig.STRIPE.enabled,
            publishableKey: fullConfig.STRIPE.publishableKey,
          }
        : undefined,
      SSLCOMMERZ: fullConfig.SSLCOMMERZ
        ? {
            enabled: fullConfig.SSLCOMMERZ.enabled,
            isSandbox: fullConfig.SSLCOMMERZ.isSandbox,
            storeId: fullConfig.SSLCOMMERZ.storeId,
          }
        : undefined,
    };
  }

  async updateStripeConfig(dto: UpdateStripeConfigDto): Promise<void> {
    const { schemaName } = requireTenantStore();
    await this.gatewayFactory.saveGatewayConfig(schemaName, 'STRIPE', {
      enabled: dto.enabled,
      secretKey: dto.secretKey,
      publishableKey: dto.publishableKey,
      webhookSecret: dto.webhookSecret,
    });
  }

  async updateSslCommerzConfig(dto: UpdateSslCommerzConfigDto): Promise<void> {
    const { schemaName } = requireTenantStore();
    await this.gatewayFactory.saveGatewayConfig(schemaName, 'SSLCOMMERZ', {
      enabled: dto.enabled,
      storeId: dto.storeId,
      storePassword: dto.storePassword,
      isSandbox: dto.isSandbox ?? true,
    });
  }

  // ── Shared payment finalisation ───────────────────────────────────────────

  private async finalisePayment(params: {
    orderId: string;
    gatewayRef: string;
    provider: SupportedProvider;
    status: 'COMPLETED' | 'FAILED' | 'PENDING';
    amount: number;
    currency: string;
    rawResponse: Record<string, unknown>;
  }): Promise<void> {
    const { orderId, gatewayRef, provider, status, amount, currency, rawResponse } = params;

    // We need the schemaName to identify which tenant owns this order.
    // For webhooks we resolve it by finding the payment row using gateway_ref.
    const schemaName = await this.resolveSchemaByGatewayRef(gatewayRef, orderId);

    if (!schemaName) {
      this.logger.error(`Could not resolve tenant schema for gateway_ref=${gatewayRef}`);
      return;
    }

    const db = this.prisma.forTenant();

    // ── Update payment record ───────────────────────────────────────────────
    const newPaymentStatus = status === 'COMPLETED' ? 'COMPLETED' : 'FAILED';

    await db.$executeRawUnsafe(
      `UPDATE "${schemaName}".payments
       SET status = $1,
           gateway_response = $2::jsonb
       WHERE order_id = $3::uuid AND provider = $4`,
      newPaymentStatus,
      JSON.stringify(rawResponse),
      orderId,
      provider,
    );

    // ── Update order status ─────────────────────────────────────────────────
    if (status === 'COMPLETED') {
      await db.$executeRawUnsafe(
        `UPDATE "${schemaName}".orders SET status = 'CONFIRMED' WHERE id = $1::uuid`,
        orderId,
      );

      this.logger.log(`Order ${orderId} confirmed after successful ${provider} payment`);

      // ── Fetch order + customer for BullMQ jobs ──────────────────────────
      const orderRows = await db.$queryRawUnsafe<OrderRow[]>(
        `SELECT
           o.id,
           o.order_number    AS "orderNumber",
           o.status,
           o.total::float    AS "total",
           o.currency,
           o.customer_id     AS "customerId",
           c.email           AS "customerEmail",
           c.first_name || ' ' || c.last_name AS "customerName"
         FROM "${schemaName}".orders o
         LEFT JOIN "${schemaName}".customers c ON c.id = o.customer_id
         WHERE o.id = $1::uuid
         LIMIT 1`,
        orderId,
      );

      const order = orderRows[0];
      if (order) {
        await this.dispatchPostPaymentJobs({
          schemaName,
          orderId,
          orderNumber: order.orderNumber,
          customerEmail: order.customerEmail ?? '',
          customerName: order.customerName ?? 'Customer',
          total: amount,
          currency,
          gateway: provider,
        });
      }
    } else if (status === 'FAILED') {
      // Restore order to PENDING so the customer can retry with a different card
      await db.$executeRawUnsafe(
        `UPDATE "${schemaName}".orders SET status = 'PENDING' WHERE id = $1::uuid`,
        orderId,
      );
      this.logger.warn(`Payment FAILED for order ${orderId} via ${provider}`);
    }
  }

  private async dispatchPostPaymentJobs(params: {
    schemaName: string;
    orderId: string;
    orderNumber: number;
    customerEmail: string;
    customerName: string;
    total: number;
    currency: string;
    gateway: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    const tenantId = params.schemaName; // schemaName is derived from tenantId

    await Promise.all([
      this.postPaymentQueue.add(PostPaymentJobName.CONFIRMATION_EMAIL, {
        jobName: 'confirmation-email',
        schemaName: params.schemaName,
        tenantId,
        orderId: params.orderId,
        orderNumber: params.orderNumber,
        customerEmail: params.customerEmail,
        customerName: params.customerName,
        orderTotal: params.total,
        currency: params.currency,
        paidAt: now,
      } satisfies PostPaymentJobData),

      this.postPaymentQueue.add(
        PostPaymentJobName.INVENTORY_UPDATE,
        {
          jobName: 'inventory-update',
          schemaName: params.schemaName,
          tenantId,
          orderId: params.orderId,
        } satisfies PostPaymentJobData,
        { delay: 2_000 }, // slight delay so DB write is fully committed
      ),

      this.postPaymentQueue.add(PostPaymentJobName.ANALYTICS_EVENT, {
        jobName: 'analytics-event',
        schemaName: params.schemaName,
        tenantId,
        orderId: params.orderId,
        amount: params.total,
        currency: params.currency,
        gateway: params.gateway,
      } satisfies PostPaymentJobData),
    ]);

    this.logger.log(`3 post-payment jobs queued for order ${params.orderId}`);
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  private async fetchOrder(
    orderId: string,
    schemaName: string,
    customerId: string | null,
  ): Promise<OrderRow> {
    const db = this.prisma.forTenant();

    const rows = await db.$queryRawUnsafe<OrderRow[]>(
      `SELECT
         o.id,
         o.order_number       AS "orderNumber",
         o.status,
         o.total::float       AS "total",
         o.currency,
         o.customer_id        AS "customerId",
         c.email              AS "customerEmail",
         c.first_name || ' ' || c.last_name AS "customerName"
       FROM "${schemaName}".orders o
       LEFT JOIN "${schemaName}".customers c ON c.id = o.customer_id
       WHERE o.id = $1::uuid
       LIMIT 1`,
      orderId,
    );

    if (!rows.length) {
      throw new NotFoundException('Order not found');
    }

    const order = rows[0]!;

    // For authenticated customers, enforce ownership
    if (customerId && order.customerId && order.customerId !== customerId) {
      throw new NotFoundException('Order not found');
    }

    return order;
  }

  private async findExistingCompletedPayment(
    orderId: string,
    schemaName: string,
  ): Promise<PaymentRow | null> {
    const db = this.prisma.forTenant();

    const rows = await db.$queryRawUnsafe<PaymentRow[]>(
      `SELECT id FROM "${schemaName}".payments
       WHERE order_id = $1::uuid AND status = 'COMPLETED'
       LIMIT 1`,
      orderId,
    );

    return rows[0] ?? null;
  }

  /**
   * Resolves the PostgreSQL schema name for a given gateway_ref or orderId.
   * Used in webhook handlers where we don't have request-scoped tenant context.
   *
   * Strategy: scan the payments table in each active tenant schema.
   * In production with thousands of tenants, use a platform-level
   * "gateway_ref → tenant" lookup table for O(1) resolution.
   */
  private async resolveSchemaByGatewayRef(
    gatewayRef: string,
    orderId: string,
  ): Promise<string | null> {
    // Find all active tenant schema names from the platform schema
    const tenants = await this.prisma.tenant.findMany({
      where: { status: 'ACTIVE' },
      select: { schemaName: true },
    });

    for (const { schemaName } of tenants) {
      try {
        const db = this.prisma.forTenant();
        const rows = await db.$queryRawUnsafe<Array<{ id: string }>>(
          `SELECT id FROM "${schemaName}".payments
           WHERE (gateway_ref = $1 OR order_id = $2::uuid)
           LIMIT 1`,
          gatewayRef,
          orderId,
        );
        if (rows.length > 0) {
          return schemaName;
        }
      } catch {
        // Schema may not have the payments table yet — skip
      }
    }

    return null;
  }
}
