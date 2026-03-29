import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { PrismaService } from '../../prisma/prisma.service';

import type { PaymentGateway } from './payment-gateway.interface';
import { SslCommerzGateway, type SslCommerzGatewayConfig } from './sslcommerz.gateway';
import { StripeGateway, type StripeGatewayConfig } from './stripe.gateway';

export type SupportedProvider = 'STRIPE' | 'SSLCOMMERZ';

/**
 * Persisted gateway configuration shape stored in
 * store_settings.payment_gateways JSONB column.
 *
 * Each key is a SupportedProvider; the value contains provider-specific
 * credentials plus an `enabled` flag.
 *
 * Example:
 * {
 *   "STRIPE": {
 *     "enabled": true,
 *     "secretKey": "sk_test_...",
 *     "publishableKey": "pk_test_...",
 *     "webhookSecret": "whsec_..."
 *   },
 *   "SSLCOMMERZ": {
 *     "enabled": false,
 *     "storeId": "teststore",
 *     "storePassword": "teststore@ssl",
 *     "isSandbox": true
 *   }
 * }
 *
 * NOTE: In production these credentials should be encrypted at rest using
 * KMS or a secrets manager.  The DB itself should have encryption at rest
 * enabled (AWS RDS encryption / PostgreSQL TDE).
 */
export interface TenantPaymentGateways {
  STRIPE?: StripeGatewayConfig & { enabled: boolean; publishableKey?: string };
  SSLCOMMERZ?: SslCommerzGatewayConfig & { enabled: boolean };
}

@Injectable()
export class PaymentGatewayFactory {
  private readonly logger = new Logger(PaymentGatewayFactory.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Load the tenant's gateway config from store_settings and return an
   * instantiated, ready-to-use PaymentGateway.
   *
   * Throws BadRequestException if:
   *  - The gateway is not configured for this tenant
   *  - The gateway is configured but `enabled` is false
   *  - Required credentials are missing
   */
  async forProvider(schemaName: string, provider: SupportedProvider): Promise<PaymentGateway> {
    const config = await this.loadGatewayConfig(schemaName);
    const apiBaseUrl = this.config.getOrThrow<string>('API_BASE_URL');

    switch (provider) {
      case 'STRIPE': {
        const stripeConfig = config.STRIPE;
        if (!stripeConfig?.enabled) {
          throw new BadRequestException('Stripe gateway is not enabled for this store');
        }
        if (!stripeConfig.secretKey || !stripeConfig.webhookSecret) {
          throw new BadRequestException('Stripe gateway credentials are incomplete');
        }
        return new StripeGateway({
          secretKey: stripeConfig.secretKey,
          webhookSecret: stripeConfig.webhookSecret,
        });
      }

      case 'SSLCOMMERZ': {
        const sslConfig = config.SSLCOMMERZ;
        if (!sslConfig?.enabled) {
          throw new BadRequestException('SSLCommerz gateway is not enabled for this store');
        }
        if (!sslConfig.storeId || !sslConfig.storePassword) {
          throw new BadRequestException('SSLCommerz gateway credentials are incomplete');
        }
        return new SslCommerzGateway({
          storeId: sslConfig.storeId,
          storePassword: sslConfig.storePassword,
          isSandbox: sslConfig.isSandbox ?? true,
          apiBaseUrl,
        });
      }

      default: {
        const _exhaustive: never = provider;
        throw new BadRequestException(`Unsupported payment gateway: ${String(_exhaustive)}`);
      }
    }
  }

  /**
   * Return a Stripe gateway using the WEBHOOK SECRET only — used in the webhook
   * handler before we know which tenant the webhook belongs to.
   *
   * We resolve the tenant after signature verification using the orderId
   * embedded in the PaymentIntent metadata.
   */
  stripeForWebhook(webhookSecret: string, secretKey: string): StripeGateway {
    return new StripeGateway({ secretKey, webhookSecret });
  }

  /**
   * Return the raw gateway config for a tenant (for the admin panel to read
   * enabled/disabled state and publishableKey without exposing secret keys).
   */
  async getGatewayConfig(schemaName: string): Promise<TenantPaymentGateways> {
    return this.loadGatewayConfig(schemaName);
  }

  /**
   * Persist updated gateway config back to the tenant's store_settings row.
   */
  async saveGatewayConfig(
    schemaName: string,
    provider: SupportedProvider,
    providerConfig: Record<string, unknown>,
  ): Promise<void> {
    const existing = await this.loadGatewayConfig(schemaName);
    const updated: TenantPaymentGateways = {
      ...existing,
      [provider]: providerConfig,
    };

    const db = this.prisma.forTenant();
    await db.$executeRawUnsafe(
      `UPDATE "${schemaName}".store_settings SET payment_gateways = $1::jsonb`,
      JSON.stringify(updated),
    );

    this.logger.log(`Updated ${provider} gateway config for schema ${schemaName}`);
  }

  // ── Private helpers ──────────────────────────────────────────────────────

  private async loadGatewayConfig(schemaName: string): Promise<TenantPaymentGateways> {
    const db = this.prisma.forTenant();

    const rows = await db.$queryRawUnsafe<Array<{ payment_gateways: unknown }>>(
      `SELECT payment_gateways FROM "${schemaName}".store_settings LIMIT 1`,
    );

    const raw = rows[0]?.payment_gateways;

    // Graceful fallback — column may be NULL on legacy tenants provisioned
    // before this migration was applied.
    if (!raw || typeof raw !== 'object') {
      return {};
    }

    return raw as TenantPaymentGateways;
  }
}
