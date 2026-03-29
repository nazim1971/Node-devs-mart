import * as Joi from 'joi';

/**
 * Joi schema that validates all environment variables at startup.
 * An invalid/missing value will crash the process before any code runs —
 * preventing silent mis-configuration in production.
 */
export const envValidationSchema = Joi.object({
  // ── Runtime ──────────────────────────────────────────────────────────────
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().integer().min(1).max(65535).default(3001),
  API_PREFIX: Joi.string().default('api'),
  CORS_ORIGINS: Joi.string().required().description('Comma-separated list of allowed origins'),

  // ── Database ──────────────────────────────────────────────────────────────
  DATABASE_URL: Joi.string().uri().required(),

  // ── Redis ─────────────────────────────────────────────────────────────────
  REDIS_HOST: Joi.string().required(),
  REDIS_PORT: Joi.number().integer().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  // ── JWT ───────────────────────────────────────────────────────────────────
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
  JWT_CUSTOMER_SECRET: Joi.string().min(32).required(),

  // ── Storage ───────────────────────────────────────────────────────────────
  STORAGE_PROVIDER: Joi.string().valid('local', 's3', 'cloudinary').default('local'),

  // ── API base URL (used for gateway IPN callback URLs) ─────────────────────
  API_BASE_URL: Joi.string().uri().default('http://localhost:3001'),

  // ── Payment — Stripe (platform-level fallback credentials) ────────────────
  // Tenants override these via per-tenant payment_gateways JSONB config.
  // These platform-level keys are used only for webhook signature verification.
  STRIPE_SECRET_KEY: Joi.string().allow('').optional(),
  STRIPE_WEBHOOK_SECRET: Joi.string().allow('').optional(),

  // ── Mail ──────────────────────────────────────────────────────────────────
  MAIL_HOST: Joi.string().optional(),
  MAIL_PORT: Joi.number().integer().default(587),
  MAIL_USER: Joi.string().allow('').optional(),
  MAIL_PASSWORD: Joi.string().allow('').optional(),
  MAIL_FROM: Joi.string().optional(),
}).options({
  // Allow additional env vars (AWS_*, MAIL_*, etc.) that aren't validated here
  allowUnknown: true,
  abortEarly: false, // report ALL missing vars at once, not just the first
});
