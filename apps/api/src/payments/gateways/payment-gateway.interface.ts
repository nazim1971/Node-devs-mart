/**
 * Unified contract every payment gateway must fulfill.
 *
 * All money values are in *major* currency units:
 *   10.50  →  $10.50 USD  /  10.50 BDT
 *
 * This abstraction lets tenants swap between Stripe, SSLCommerz, or any
 * future gateway without changing a single line of business logic.
 */

export interface CreatePaymentParams {
  /** Internal order UUID */
  orderId: string;
  /** Tenant UUID — stored in gateway metadata for reconciliation */
  tenantId: string;
  /** Amount in major currency units (e.g. 10.50 = $10.50) */
  amount: number;
  /** ISO 4217 currency code (e.g. 'USD', 'BDT') */
  currency: string;
  customerEmail: string;
  customerName: string;
  /** Where the gateway redirects after success (SSLCommerz) */
  successUrl: string;
  /** Where the gateway redirects on failure (SSLCommerz) */
  failUrl: string;
  /** Where the gateway redirects on cancellation */
  cancelUrl: string;
  metadata?: Record<string, string>;
}

export interface CreatePaymentResult {
  /** Gateway-assigned reference stored in payments.gateway_ref */
  gatewayRef: string;
  /**
   * Stripe: client secret used by Stripe.js on the frontend to
   * confirm the PaymentIntent.  Undefined for SSLCommerz.
   */
  clientSecret?: string;
  /**
   * SSLCommerz: hosted payment page URL the customer must be
   * redirected to.  Undefined for Stripe.
   */
  redirectUrl?: string;
}

export interface VerifyPaymentResult {
  /** The orderId stored in the payment metadata when the payment was created */
  orderId: string;
  /** Gateway-assigned reference (PaymentIntent ID, bank_tran_id, etc.) */
  gatewayRef: string;
  status: 'COMPLETED' | 'FAILED' | 'PENDING';
  /** Amount actually charged, in major currency units */
  amount: number;
  /** ISO 4217 currency code */
  currency: string;
  /** Full raw payload from the gateway — stored for audit/dispute purposes */
  rawResponse: Record<string, unknown>;
}

export interface RefundParams {
  /** Gateway-assigned payment reference (PaymentIntent ID / bank_tran_id) */
  gatewayRef: string;
  /** Amount to refund in major currency units; pass full amount for full refund */
  amount: number;
  reason?: string;
}

export interface RefundResult {
  /** Gateway-assigned refund reference */
  refundRef: string;
  /** Amount actually refunded, in major currency units */
  amount: number;
  status: 'REFUNDED' | 'PENDING';
}

export interface PaymentGateway {
  /** Matches the provider column in the payments table */
  readonly provider: 'STRIPE' | 'SSLCOMMERZ';

  /**
   * Initiate a payment session with the gateway.
   * Returns a clientSecret (Stripe) or a redirect URL (SSLCommerz).
   */
  createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult>;

  /**
   * Parse and verify an inbound webhook event.
   *
   * `rawBody` — the unparsed request body Buffer, required by Stripe for
   *             HMAC signature verification.
   * `signature` — the value of the stripe-signature header (Stripe) or
   *               empty string (SSLCommerz, which uses API-side validation).
   *
   * Returns a VerifyPaymentResult; if the event is not a payment event
   * (e.g. a Stripe charge.refunded event) the status will be PENDING and
   * orderId will be empty — callers should discard these gracefully.
   */
  verifyWebhook(rawBody: Buffer, signature: string): Promise<VerifyPaymentResult>;

  /** Issue a full or partial refund for a completed payment */
  refund(params: RefundParams): Promise<RefundResult>;
}
