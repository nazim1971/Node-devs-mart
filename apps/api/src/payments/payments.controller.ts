import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FastifyRequest } from 'fastify';

import { Public } from '../auth/decorators/public.decorator';
import type { CustomerPayload } from '../customers/customer.types';
import { CurrentCustomer } from '../customers/decorators/current-customer.decorator';
import { CustomerOptionalJwtGuard } from '../customers/guards/customer-optional-jwt.guard';
import { requireTenantStore } from '../tenant/tenant.context';

import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import {
  RefundDto,
  UpdateSslCommerzConfigDto,
  UpdateStripeConfigDto,
} from './dto/payment-config.dto';
import type { GatewayConfigResponse, InitiatePaymentResponse } from './payments.service';
import { PaymentsService } from './payments.service';

/**
 * PaymentsController
 *
 * Route access matrix:
 *  POST /payments/initiate                — customer JWT (optional) + tenant context
 *  POST /payments/webhook/stripe          — public, verified via Stripe HMAC
 *  POST /payments/webhook/sslcommerz      — public, verified via SSLCommerz API
 *  POST /payments/refund/:orderId         — staff JWT (global JwtAuthGuard)
 *  GET  /payments/gateways                — staff JWT
 *  PUT  /payments/gateways/stripe         — staff JWT
 *  PUT  /payments/gateways/sslcommerz     — staff JWT
 */
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly config: ConfigService,
  ) {}

  // ── POST /payments/initiate ───────────────────────────────────────────────

  /**
   * Initiates a payment for an existing PENDING order.
   *
   * For Stripe: returns a `clientSecret` → frontend uses Stripe.js to confirm.
   * For SSLCommerz: returns a `redirectUrl` → frontend redirects the customer.
   *
   * Query param: ?orderId=<uuid>
   */
  @Public()
  @Post('initiate')
  @UseGuards(CustomerOptionalJwtGuard)
  @HttpCode(HttpStatus.OK)
  async initiate(
    @Body() dto: InitiatePaymentDto,
    @Headers('x-order-id') orderId: string,
    @CurrentCustomer() customer: CustomerPayload | null,
  ): Promise<InitiatePaymentResponse> {
    if (!orderId) {
      throw new Error('x-order-id header is required');
    }
    return this.paymentsService.initiatePayment(orderId, dto, customer?.sub ?? null);
  }

  // ── POST /payments/webhook/stripe ─────────────────────────────────────────

  /**
   * Stripe sends signed POST requests here after a payment succeeds or fails.
   *
   * CRITICAL: the request body MUST reach this handler as raw bytes — do NOT
   * let the framework JSON-parse it before this point, or signature verification
   * will fail.  This is handled by `rawBody: true` in main.ts.
   *
   * Stripe automatically retries on non-2xx responses.
   */
  @Public()
  @Post('webhook/stripe')
  @HttpCode(HttpStatus.OK)
  async stripeWebhook(
    @Req() req: RawBodyRequest<FastifyRequest>,
    @Headers('stripe-signature') signature: string,
  ): Promise<{ received: boolean }> {
    const rawBody = req.rawBody;

    if (!rawBody?.length) {
      throw new Error('Empty webhook body');
    }
    if (!signature) {
      throw new Error('Missing stripe-signature header');
    }

    // These are the PLATFORM-level Stripe credentials used for webhook verification.
    // Replace with per-tenant credentials from gateway factory in a full implementation.
    const webhookSecret = this.config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET');
    const secretKey = this.config.getOrThrow<string>('STRIPE_SECRET_KEY');

    await this.paymentsService.handleStripeWebhook(rawBody, signature, webhookSecret, secretKey);

    // Returning { received: true } with 200 tells Stripe the webhook was processed
    return { received: true };
  }

  // ── POST /payments/webhook/sslcommerz ─────────────────────────────────────

  /**
   * SSLCommerz sends form-encoded POST (IPN) here after payment.
   *
   * The `tran_id` field in the body is the orderId we passed at session creation.
   * SSLCommerz validation is done by calling back to their validation API.
   */
  @Public()
  @Post('webhook/sslcommerz')
  @HttpCode(HttpStatus.OK)
  async sslCommerzWebhook(
    @Req() req: RawBodyRequest<FastifyRequest>,
  ): Promise<{ received: boolean }> {
    const rawBody = req.rawBody;

    if (!rawBody?.length) {
      return { received: true }; // empty ping — acknowledge
    }

    // For SSLCommerz IPN we need the tenant's schema to load gateway config.
    // Resolve via the tran_id (orderId) embedded in the IPN payload.
    const ipnFields = Object.fromEntries(new URLSearchParams(rawBody.toString('utf8')));
    const tenantSchemaName = ipnFields['value1'] ?? ''; // custom field we set at session creation

    // If we can resolve the schema from the IPN, great.
    // Otherwise, PaymentsService.handleSslCommerzWebhook will scan active tenants.
    let schemaName = tenantSchemaName;

    if (!schemaName) {
      // Fallback: try to resolve from active tenant context (works only if
      // SSLCommerz is configured to call the correct tenant subdomain).
      try {
        schemaName = requireTenantStore().schemaName;
      } catch {
        // No tenant context on this route — will be resolved in the service
        schemaName = '';
      }
    }

    await this.paymentsService.handleSslCommerzWebhook(rawBody, schemaName);

    return { received: true };
  }

  // ── POST /payments/refund/:orderId ────────────────────────────────────────

  /**
   * Initiates a full refund on a completed order.
   * Requires staff authentication (global JwtAuthGuard — no @Public() here).
   */
  @Post('refund/:orderId')
  @HttpCode(HttpStatus.OK)
  async refund(
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() dto: RefundDto,
  ): Promise<{ message: string }> {
    await this.paymentsService.refundOrder(orderId, dto.reason);
    return { message: 'Refund initiated successfully' };
  }

  // ── GET /payments/gateways ────────────────────────────────────────────────

  /**
   * Returns the enabled/disabled state and safe public fields of each
   * configured payment gateway for this tenant.  Secret keys are never returned.
   */
  @Get('gateways')
  async getGateways(): Promise<GatewayConfigResponse> {
    return this.paymentsService.getGatewayConfig();
  }

  // ── PUT /payments/gateways/stripe ─────────────────────────────────────────

  @Put('gateways/stripe')
  @HttpCode(HttpStatus.OK)
  async updateStripe(@Body() dto: UpdateStripeConfigDto): Promise<{ message: string }> {
    await this.paymentsService.updateStripeConfig(dto);
    return { message: 'Stripe configuration updated' };
  }

  // ── PUT /payments/gateways/sslcommerz ─────────────────────────────────────

  @Put('gateways/sslcommerz')
  @HttpCode(HttpStatus.OK)
  async updateSslCommerz(@Body() dto: UpdateSslCommerzConfigDto): Promise<{ message: string }> {
    await this.paymentsService.updateSslCommerzConfig(dto);
    return { message: 'SSLCommerz configuration updated' };
  }
}
