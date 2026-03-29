import { BadGatewayException, Logger, UnprocessableEntityException } from '@nestjs/common';

import type {
  CreatePaymentParams,
  CreatePaymentResult,
  PaymentGateway,
  RefundParams,
  RefundResult,
  VerifyPaymentResult,
} from './payment-gateway.interface';

export interface SslCommerzGatewayConfig {
  storeId: string;
  storePassword: string;
  isSandbox: boolean;
  /** Full base URL of THIS API, e.g. https://api.yourstore.com  Used for IPN callback URL */
  apiBaseUrl: string;
}

interface SslCommerzSessionResponse {
  status: string;
  sessionkey?: string;
  GatewayPageURL?: string;
  failedreason?: string;
}

interface SslCommerzValidationResponse {
  status: string;
  val_id?: string;
  amount?: string;
  store_amount?: string;
  currency_type?: string;
  bank_tran_id?: string;
  tran_id?: string;
  error?: string;
}

/**
 * SSLCommerz payment gateway implementation (Bangladesh).
 *
 * Payment flow:
 *  1. createPayment()       → creates a session, returns a redirectUrl
 *  2. Customer is redirected to SSLCommerz's hosted payment page
 *  3. SSLCommerz sends IPN POST → verifyWebhook() validates via API call
 *
 * SSLCommerz IPN validation works by calling the SSLCommerz validation API
 * with the val_id from the IPN payload (no HMAC signature on raw body).
 * The rawBody parameter is kept in the interface for consistency but is
 * unused here — we parse the URL-encoded body instead.
 */
export class SslCommerzGateway implements PaymentGateway {
  readonly provider = 'SSLCOMMERZ' as const;

  private readonly storeId: string;
  private readonly storePassword: string;
  private readonly baseUrl: string;
  private readonly apiBaseUrl: string;
  private readonly logger = new Logger(SslCommerzGateway.name);

  constructor(config: SslCommerzGatewayConfig) {
    this.storeId = config.storeId;
    this.storePassword = config.storePassword;
    this.apiBaseUrl = config.apiBaseUrl;
    this.baseUrl = config.isSandbox
      ? 'https://sandbox.sslcommerz.com'
      : 'https://securepay.sslcommerz.com';
  }

  // ── createPayment ──────────────────────────────────────────────────────────

  async createPayment(params: CreatePaymentParams): Promise<CreatePaymentResult> {
    const ipnUrl = `${this.apiBaseUrl}/api/v1/payments/webhook/sslcommerz`;

    const formBody = new URLSearchParams({
      store_id: this.storeId,
      store_passwd: this.storePassword,
      total_amount: params.amount.toFixed(2),
      currency: params.currency,
      // tran_id doubles as our orderId — SSLCommerz sends it back in the IPN
      tran_id: params.orderId,
      cus_name: params.customerName,
      cus_email: params.customerEmail,
      cus_phone: params.metadata?.['phone'] ?? 'NA',
      cus_add1: params.metadata?.['address'] ?? 'NA',
      cus_city: params.metadata?.['city'] ?? 'NA',
      cus_country: params.metadata?.['country'] ?? 'BD',
      shipping_method: 'NO',
      product_name: 'Order',
      product_category: 'General',
      product_profile: 'general',
      success_url: params.successUrl,
      fail_url: params.failUrl,
      cancel_url: params.cancelUrl,
      ipn_url: ipnUrl,
    });

    const response = await fetch(`${this.baseUrl}/gwprocess/v4/api.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      this.logger.error(`SSLCommerz session request failed: HTTP ${response.status}`);
      throw new BadGatewayException('SSLCommerz payment initiation failed');
    }

    const data = (await response.json()) as SslCommerzSessionResponse;

    if (data.status !== 'SUCCESS' || !data.GatewayPageURL) {
      this.logger.error('SSLCommerz session creation error', data);
      throw new BadGatewayException(`SSLCommerz error: ${data.failedreason ?? 'Unknown error'}`);
    }

    return {
      gatewayRef: data.sessionkey ?? params.orderId,
      redirectUrl: data.GatewayPageURL,
    };
  }

  // ── verifyWebhook ──────────────────────────────────────────────────────────

  async verifyWebhook(rawBody: Buffer, _signature: string): Promise<VerifyPaymentResult> {
    // IPN payload is URL-encoded form data
    const ipnData = Object.fromEntries(new URLSearchParams(rawBody.toString('utf8'))) as Record<
      string,
      string
    >;

    const valId = ipnData['val_id'];
    // tran_id is what we set as orderId during createPayment
    const tranId = ipnData['tran_id'];

    if (!valId || !tranId) {
      this.logger.warn('SSLCommerz IPN missing val_id or tran_id', ipnData);
      throw new UnprocessableEntityException('Invalid SSLCommerz IPN payload');
    }

    // Validate against SSLCommerz's validation API — this is the authoritative check
    const validationUrl = new URL(`${this.baseUrl}/validator/api/validationserverAPI.php`);
    validationUrl.searchParams.set('val_id', valId);
    validationUrl.searchParams.set('store_id', this.storeId);
    validationUrl.searchParams.set('store_passwd', this.storePassword);
    validationUrl.searchParams.set('v', '1');
    validationUrl.searchParams.set('format', 'json');

    const response = await fetch(validationUrl.toString(), {
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      throw new BadGatewayException('SSLCommerz validation API unavailable');
    }

    const data = (await response.json()) as SslCommerzValidationResponse;
    this.logger.log(`SSLCommerz IPN validation status: ${data.status} for order ${tranId}`);

    let status: 'COMPLETED' | 'FAILED' | 'PENDING' = 'PENDING';
    if (data.status === 'VALID' || data.status === 'VALIDATED') {
      status = 'COMPLETED';
    } else if (data.status === 'FAILED' || data.status === 'CANCELLED') {
      status = 'FAILED';
    }

    return {
      orderId: tranId,
      gatewayRef: data.bank_tran_id ?? valId,
      status,
      amount: parseFloat(data.amount ?? '0'),
      currency: (data.currency_type ?? 'BDT').toUpperCase(),
      rawResponse: data as unknown as Record<string, unknown>,
    };
  }

  // ── refund ─────────────────────────────────────────────────────────────────

  async refund(params: RefundParams): Promise<RefundResult> {
    const formBody = new URLSearchParams({
      store_id: this.storeId,
      store_passwd: this.storePassword,
      bank_tran_id: params.gatewayRef,
      refund_amount: params.amount.toFixed(2),
      refund_remarks: params.reason ?? 'Refund requested by customer',
      v: '1',
      format: 'json',
    });

    const response = await fetch(`${this.baseUrl}/validator/api/merchantTransIDvalidationAPI.php`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formBody.toString(),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      throw new BadGatewayException('SSLCommerz refund API unavailable');
    }

    const data = (await response.json()) as Record<string, unknown>;

    if (data['APIConnect'] !== 'DONE') {
      this.logger.error('SSLCommerz refund failed', data);
      throw new BadGatewayException('SSLCommerz refund initiation failed');
    }

    return {
      refundRef: (data['Bank_Tran_Id'] as string | undefined) ?? params.gatewayRef,
      amount: params.amount,
      // SSLCommerz initiates refunds asynchronously; final confirmation via IPN
      status: 'PENDING',
    };
  }
}
