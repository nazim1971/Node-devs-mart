import { Logger, UnprocessableEntityException } from '@nestjs/common';
import Stripe from 'stripe';

import type {
  CreatePaymentParams,
  CreatePaymentResult,
  PaymentGateway,
  RefundParams,
  RefundResult,
  VerifyPaymentResult,
} from './payment-gateway.interface';

export interface StripeGatewayConfig {
  secretKey: string;
  webhookSecret: string;
}

/**
 * Stripe payment gateway implementation.
 *
 * Payment flow:
 *  1. createPayment()  → returns a PaymentIntent clientSecret
 *  2. Frontend uses Stripe.js to confirm the payment with that secret
 *  3. Stripe sends a webhook → verifyWebhook() confirms + extracts orderId
 *
 * Raw body MUST be passed to verifyWebhook() untouched — Stripe uses HMAC
 * on the original bytes.  Do NOT let the framework JSON-parse it first.
 */
export class StripeGateway implements PaymentGateway {
  readonly provider = 'STRIPE' as const;

  private readonly stripe: Stripe;
  private readonly webhookSecret: string;
  private readonly logger = new Logger(StripeGateway.name);

  constructor(config: StripeGatewayConfig) {
    if (!config.secretKey.startsWith('sk_')) {
      throw new Error('STRIPE secret key must start with sk_test_ or sk_live_');
    }
    this.stripe = new Stripe(config.secretKey, {
      // Pin the API version so behavior is deterministic regardless of SDK upgrades.
      // Update this string when intentionally upgrading to a new Stripe API version.
      apiVersion: '2026-02-25.clover',
      telemetry: false,
      maxNetworkRetries: 2,
    });
    this.webhookSecret = config.webhookSecret;
  }

  // ── createPayment ──────────────────────────────────────────────────────────

  async createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult> {
    const intent = await this.stripe.paymentIntents.create({
      // Stripe always works in the smallest currency unit (cents)
      amount: toCents(params.amount),
      currency: params.currency.toLowerCase(),
      receipt_email: params.customerEmail,
      description: `Order ${params.orderId}`,
      // Automatic payment methods = let Stripe show the best methods for the customer's locale
      automatic_payment_methods: { enabled: true },
      metadata: {
        orderId: params.orderId,
        tenantId: params.tenantId,
        ...params.metadata,
      },
    });

    return {
      gatewayRef: intent.id,
      clientSecret: intent.client_secret ?? undefined,
    };
  }

  // ── verifyWebhook ──────────────────────────────────────────────────────────

  async verifyWebhook(rawBody: Buffer, signature: string): Promise<VerifyPaymentResult> {
    let event: Stripe.Event;

    try {
      // constructEvent throws if signature is invalid or body was tampered with
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    } catch (err) {
      this.logger.warn(`Stripe signature verification failed: ${(err as Error).message}`);
      throw new UnprocessableEntityException('Invalid Stripe webhook signature');
    }

    this.logger.log(`Stripe event received: ${event.type}`);

    // We only process payment success/failure events; all others are acknowledged
    // with a PENDING status so the caller can skip processing.
    if (
      event.type !== 'payment_intent.succeeded' &&
      event.type !== 'payment_intent.payment_failed'
    ) {
      return {
        orderId: '',
        gatewayRef: '',
        status: 'PENDING',
        amount: 0,
        currency: '',
        rawResponse: { eventType: event.type },
      };
    }

    const intent = event.data.object as Stripe.PaymentIntent;
    const orderId = intent.metadata['orderId'] ?? '';

    return {
      orderId,
      gatewayRef: intent.id,
      status: event.type === 'payment_intent.succeeded' ? 'COMPLETED' : 'FAILED',
      amount: fromCents(intent.amount),
      currency: intent.currency.toUpperCase(),
      rawResponse: event as unknown as Record<string, unknown>,
    };
  }

  // ── refund ─────────────────────────────────────────────────────────────────

  async refund(params: RefundParams): Promise<RefundResult> {
    const refund = await this.stripe.refunds.create({
      payment_intent: params.gatewayRef,
      amount: toCents(params.amount),
      reason: 'requested_by_customer',
    });

    this.logger.log(`Stripe refund created: ${refund.id}, status: ${refund.status}`);

    return {
      refundRef: refund.id,
      amount: fromCents(refund.amount ?? 0),
      status: refund.status === 'succeeded' ? 'REFUNDED' : 'PENDING',
    };
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Convert major currency units to cents, rounding half-up */
function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/** Convert cents back to major currency units */
function fromCents(cents: number): number {
  return cents / 100;
}
