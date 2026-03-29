import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';

import { AnalyticsModule } from './analytics/analytics.module';
import { AuthModule } from './auth/auth.module';
import { CartModule } from './cart/cart.module';
import { CategoriesModule } from './categories/categories.module';
import { envValidationSchema } from './config/env.validation';
import { CustomersModule } from './customers/customers.module';
import { DiscountModule } from './discount/discount.module';
import { HealthModule } from './health/health.module';
import { MailModule } from './mail/mail.module';
import { OrdersModule } from './orders/orders.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
import { RedisModule } from './redis/redis.module';
import { SeoModule } from './seo/seo.module';
import { StorefrontModule } from './storefront/storefront.module';
import { StoreModule } from './store/store.module';
import { SuperAdminModule } from './super-admin/super-admin.module';
import { TenantMiddleware } from './tenant/tenant.middleware';
import { TenantModule } from './tenant/tenant.module';
import { UploadModule } from './upload/upload.module';

@Module({
  imports: [
    // ── Configuration ──────────────────────────────────────────────────────
    // isGlobal: true  → ConfigService injectable everywhere without re-importing
    // validationSchema → crashes at startup if any required var is missing
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validationSchema: envValidationSchema,
      validationOptions: {
        abortEarly: false, // report all errors at once
      },
    }),

    // ── Rate limiting ──────────────────────────────────────────────────────
    // Default throttler — a generous baseline that won't affect normal traffic.
    // The login endpoint applies a stricter @Throttle() override (5 req/min).
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 200 }]),

    // ── Data layer ─────────────────────────────────────────────────────────
    // @Global() on PrismaModule means PrismaService is available everywhere
    PrismaModule,

    // ── Tenant infrastructure ──────────────────────────────────────────────
    TenantModule,

    // ── Auth (registers global JwtAuthGuard + RolesGuard) ─────────────────
    AuthModule,

    // ── Platform endpoints ─────────────────────────────────────────────────
    HealthModule,

    // ── Shared upload infrastructure ───────────────────────────────────────
    // @Global() — ImageService is injectable everywhere without re-importing
    UploadModule,

    // ── Store settings ────────────────────────────────────────────────────
    StoreModule,

    // ── Redis (global — injected by CartModule and future modules) ─────────
    RedisModule,

    // ── Catalog ───────────────────────────────────────────────────────────
    CategoriesModule,
    ProductsModule,

    // ── Storefront public API ─────────────────────────────────────────────
    StorefrontModule,

    // ── Mail (global — MailService injectable everywhere) ──────────────────
    MailModule,

    // ── Customer account + cart + orders ──────────────────────────────────
    CustomersModule,
    CartModule,
    OrdersModule,
    // ── Discounts + promotions engine ────────────────────────────────
    DiscountModule,
    // ── Payments + BullMQ post-payment jobs ───────────────────────────────
    PaymentsModule,

    // ── SEO: meta, sitemap, robots.txt, redirects ─────────────────────────
    SeoModule,

    // ── Analytics: event tracking + dashboard reporting ───────────────────
    AnalyticsModule,

    // ── Platform super-admin panel ────────────────────────────────────────
    SuperAdminModule,
  ],
})
export class AppModule implements NestModule {
  /**
   * Apply TenantMiddleware globally so EVERY route gets tenant context
   * resolution before reaching a controller.
   *
   * Routes excluded from tenant resolution:
   *  - /health          → platform-level liveness probe (no tenant)
   *  - /storefront/*    → public storefront API (tenant resolved by subdomain elsewhere)
   *  - /super-admin/*   → platform admin panel (no tenant context)
   */
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(TenantMiddleware)
      .exclude(
        { path: 'health', method: RequestMethod.ALL },
        { path: 'storefront/(.*)', method: RequestMethod.ALL },
        { path: 'super-admin/(.*)', method: RequestMethod.ALL },
      )
      .forRoutes('*');
  }
}
