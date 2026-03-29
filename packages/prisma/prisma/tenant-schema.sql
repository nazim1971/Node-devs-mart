-- =============================================================================
-- TENANT SCHEMA DDL TEMPLATE
-- =============================================================================
-- Every occurrence of {{schema}} is replaced with the actual schema name
-- (e.g. "tenant_550e8400e29b41d4a716446655440000") before execution.
--
-- Execution order matters — tables with FK references must come after their
-- targets.  The provisioning utility runs this entire file inside a single
-- transaction so failures roll back cleanly.
--
-- Step 12 migration (existing tenants):
--   Run once per existing tenant schema to add the payment_gateways column:
--   ALTER TABLE "<schema>".store_settings
--     ADD COLUMN IF NOT EXISTS payment_gateways JSONB NOT NULL DEFAULT '{}';
--
-- Step 13 migration (existing tenants):
--   Run once per existing tenant schema to add the seo_settings column:
--   ALTER TABLE "<schema>".store_settings
--     ADD COLUMN IF NOT EXISTS seo_settings JSONB NOT NULL DEFAULT '{}';
--
-- Step 15 migration (existing tenants):
--   1. Add analytics_settings column:
--      ALTER TABLE "<schema>".store_settings
--        ADD COLUMN IF NOT EXISTS analytics_settings JSONB NOT NULL DEFAULT '{}';
--   2. Convert plain analytics_events table to partitioned (recreate with data):
--      BEGIN;
--        CREATE TABLE "<schema>".analytics_events_new ( ... same DDL ... ) PARTITION BY RANGE (created_at);
--        CREATE TABLE "<schema>".analytics_events_default PARTITION OF "<schema>".analytics_events_new DEFAULT;
--        INSERT INTO "<schema>".analytics_events_new SELECT * FROM "<schema>".analytics_events;
--        ALTER TABLE "<schema>".analytics_events RENAME TO analytics_events_old;
--        ALTER TABLE "<schema>".analytics_events_new RENAME TO analytics_events;
--        DROP TABLE "<schema>".analytics_events_old;
--      COMMIT;
-- =============================================================================

-- ── Shared trigger function ────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION "{{schema}}".set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

-- ── Store Settings ────────────────────────────────────────────────────────────
-- One row per tenant, created immediately after schema provisioning.

CREATE TABLE IF NOT EXISTS "{{schema}}"."store_settings" (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name            VARCHAR(255) NOT NULL,
  description     TEXT,
  logo_url        VARCHAR(500),
  favicon_url     VARCHAR(500),
  -- ISO 4217 currency code
  currency        CHAR(3)      NOT NULL DEFAULT 'USD',
  timezone        VARCHAR(100) NOT NULL DEFAULT 'UTC',
  -- BCP 47 language tag
  language        VARCHAR(10)  NOT NULL DEFAULT 'en',
  contact_email   VARCHAR(255),
  contact_phone   VARCHAR(50),
  address_line1   VARCHAR(255),
  address_line2   VARCHAR(255),
  city            VARCHAR(100),
  state           VARCHAR(100),
  postal_code     VARCHAR(20),
  -- ISO 3166-1 alpha-2
  country         CHAR(2)      NOT NULL DEFAULT 'US',
  -- { "facebook": "https://...", "instagram": "...", ... }
  social_links    JSONB        NOT NULL DEFAULT '{}',
  -- { "primaryColor": "#3b82f6", "font": "Inter", "layoutMode": "wide" }
  theme_settings  JSONB        NOT NULL DEFAULT '{}',
  -- Payment gateway credentials per-tenant.
  -- Shape: { "STRIPE": { "enabled": true, "secretKey": "sk_...", ... }, ... }
  -- NOTE: In production, encrypt secret keys at rest using a KMS key.
  payment_gateways JSONB       NOT NULL DEFAULT '{}',
  -- SEO settings: { "robotsTxt": "User-agent: *\nAllow: /" }
  seo_settings    JSONB        NOT NULL DEFAULT '{}',
  -- Analytics script IDs injected into storefronts.
  -- Shape: { "ga4Id": "G-XXXXXXXXXX", "fbPixelId": "1234567890" }
  analytics_settings JSONB     NOT NULL DEFAULT '{}',
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_store_settings_updated_at
  BEFORE UPDATE ON "{{schema}}"."store_settings"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── SEO Meta ─────────────────────────────────────────────────────────────────
-- Created before products/categories so they can reference it via entity_id.

CREATE TABLE IF NOT EXISTS "{{schema}}"."seo_meta" (
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  -- 'product' | 'category' | 'page'
  entity_type     VARCHAR(50)  NOT NULL,
  entity_id       UUID         NOT NULL,
  title           VARCHAR(255),
  description     VARCHAR(500),
  og_title        VARCHAR(255),
  og_description  VARCHAR(500),
  og_image        VARCHAR(500),
  canonical_url   VARCHAR(500),
  no_index        BOOLEAN      NOT NULL DEFAULT FALSE,
  -- Full JSON-LD object (Product schema, BreadcrumbList, etc.)
  json_ld         JSONB,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT seo_meta_entity_unique UNIQUE (entity_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_seo_meta_entity
  ON "{{schema}}"."seo_meta" (entity_type, entity_id);

CREATE TRIGGER trg_seo_meta_updated_at
  BEFORE UPDATE ON "{{schema}}"."seo_meta"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Categories ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."categories" (
  id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(255) NOT NULL,
  slug        VARCHAR(255) NOT NULL,
  description TEXT,
  image_url   VARCHAR(500),
  -- Self-referencing FK for nested categories (tree structure)
  parent_id   UUID         REFERENCES "{{schema}}"."categories" (id) ON DELETE SET NULL,
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  sort_order  INTEGER      NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT categories_slug_unique UNIQUE (slug)
);

CREATE INDEX IF NOT EXISTS idx_categories_parent
  ON "{{schema}}"."categories" (parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_slug
  ON "{{schema}}"."categories" (slug);
CREATE INDEX IF NOT EXISTS idx_categories_active_sort
  ON "{{schema}}"."categories" (is_active, sort_order);

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON "{{schema}}"."categories"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Products ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."products" (
  id            UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  title         VARCHAR(500)   NOT NULL,
  slug          VARCHAR(500)   NOT NULL,
  -- Rich text stored as HTML (Tiptap output)
  description   TEXT,
  -- Stored in minor units of the store currency (e.g. cents)
  price         NUMERIC(12, 2) NOT NULL,
  compare_price NUMERIC(12, 2),
  sku           VARCHAR(255),
  barcode       VARCHAR(255),
  stock         INTEGER        NOT NULL DEFAULT 0,
  -- Weight in kilograms
  weight        NUMERIC(8, 3),
  is_active     BOOLEAN        NOT NULL DEFAULT TRUE,
  is_featured   BOOLEAN        NOT NULL DEFAULT FALSE,
  category_id   UUID           REFERENCES "{{schema}}"."categories" (id) ON DELETE SET NULL,
  -- Denormalised tag list for fast filtering
  tags          TEXT[]         NOT NULL DEFAULT '{}',
  -- Elasticsearch document version for sync tracking
  search_synced_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

  CONSTRAINT products_slug_unique    UNIQUE (slug),
  CONSTRAINT products_sku_unique     UNIQUE (sku)
);

CREATE INDEX IF NOT EXISTS idx_products_slug
  ON "{{schema}}"."products" (slug);
CREATE INDEX IF NOT EXISTS idx_products_category
  ON "{{schema}}"."products" (category_id);
CREATE INDEX IF NOT EXISTS idx_products_active
  ON "{{schema}}"."products" (is_active, is_featured);
CREATE INDEX IF NOT EXISTS idx_products_tags
  ON "{{schema}}"."products" USING GIN (tags);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON "{{schema}}"."products"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Product Variants ──────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."product_variants" (
  id         UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID           NOT NULL REFERENCES "{{schema}}"."products" (id) ON DELETE CASCADE,
  title      VARCHAR(255)   NOT NULL,
  sku        VARCHAR(255),
  -- NULL means "use parent product price"
  price      NUMERIC(12, 2),
  stock      INTEGER        NOT NULL DEFAULT 0,
  weight     NUMERIC(8, 3),
  -- { "size": "M", "color": "Red", "material": "Cotton" }
  options    JSONB          NOT NULL DEFAULT '{}',
  sort_order INTEGER        NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

  CONSTRAINT product_variants_sku_unique UNIQUE (sku)
);

CREATE INDEX IF NOT EXISTS idx_product_variants_product
  ON "{{schema}}"."product_variants" (product_id);

CREATE TRIGGER trg_product_variants_updated_at
  BEFORE UPDATE ON "{{schema}}"."product_variants"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Product Images ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."product_images" (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID        NOT NULL REFERENCES "{{schema}}"."products" (id) ON DELETE CASCADE,
  url        VARCHAR(500) NOT NULL,
  alt_text   VARCHAR(255),
  sort_order INTEGER     NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product
  ON "{{schema}}"."product_images" (product_id, sort_order);

-- ── Customers ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."customers" (
  id                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  email             VARCHAR(255) NOT NULL,
  password_hash     VARCHAR(255),
  first_name        VARCHAR(100) NOT NULL,
  last_name         VARCHAR(100) NOT NULL,
  phone             VARCHAR(50),
  -- Guests have no password and may be upgraded to registered later
  is_guest          BOOLEAN      NOT NULL DEFAULT FALSE,
  is_active         BOOLEAN      NOT NULL DEFAULT TRUE,
  email_verified_at TIMESTAMPTZ,
  last_login_at     TIMESTAMPTZ,
  -- Arbitrary key-value store (shipping addresses, preferences, etc.)
  metadata          JSONB        NOT NULL DEFAULT '{}',
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT customers_email_unique UNIQUE (email)
);

CREATE INDEX IF NOT EXISTS idx_customers_email
  ON "{{schema}}"."customers" (email);

CREATE TRIGGER trg_customers_updated_at
  BEFORE UPDATE ON "{{schema}}"."customers"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Discounts ─────────────────────────────────────────────────────────────────
-- Created before orders so order rows can reference coupon_code.

CREATE TABLE IF NOT EXISTS "{{schema}}"."discounts" (
  id                 UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  -- NULL → automatic discount (no code required)
  code               VARCHAR(100),
  -- 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING' | 'BXGY'
  type               VARCHAR(50)    NOT NULL,
  -- Percentage (0-100) or fixed amount in store currency
  value              NUMERIC(10, 2) NOT NULL DEFAULT 0,
  min_order_amount   NUMERIC(12, 2),
  max_discount_amount NUMERIC(12, 2),
  -- NULL = unlimited
  usage_limit        INTEGER,
  usage_count        INTEGER        NOT NULL DEFAULT 0,
  per_customer_limit INTEGER,
  is_active          BOOLEAN        NOT NULL DEFAULT TRUE,
  starts_at          TIMESTAMPTZ,
  ends_at            TIMESTAMPTZ,
  -- 'ORDER' | 'PRODUCT' | 'CATEGORY'
  applies_to         VARCHAR(50)    NOT NULL DEFAULT 'ORDER',
  -- IDs of products/categories this discount applies to (empty = all)
  applies_to_ids     UUID[]         NOT NULL DEFAULT '{}',
  -- Extra rule config (e.g. buy_quantity/get_quantity for BXGY)
  rule_config        JSONB          NOT NULL DEFAULT '{}',
  created_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

  CONSTRAINT discounts_code_unique UNIQUE (code)
);

CREATE INDEX IF NOT EXISTS idx_discounts_code
  ON "{{schema}}"."discounts" (code);
CREATE INDEX IF NOT EXISTS idx_discounts_active
  ON "{{schema}}"."discounts" (is_active, starts_at, ends_at);

CREATE TRIGGER trg_discounts_updated_at
  BEFORE UPDATE ON "{{schema}}"."discounts"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Orders ────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."orders" (
  id               UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Human-readable sequential order number (shown in emails, admin, etc.)
  order_number     BIGSERIAL,
  customer_id      UUID           REFERENCES "{{schema}}"."customers" (id) ON DELETE SET NULL,
  -- PENDING | CONFIRMED | PROCESSING | SHIPPED | DELIVERED | CANCELLED | REFUNDED
  status           VARCHAR(50)    NOT NULL DEFAULT 'PENDING',
  subtotal         NUMERIC(12, 2) NOT NULL,
  discount_amount  NUMERIC(12, 2) NOT NULL DEFAULT 0,
  shipping_cost    NUMERIC(12, 2) NOT NULL DEFAULT 0,
  tax_amount       NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total            NUMERIC(12, 2) NOT NULL,
  currency         CHAR(3)        NOT NULL DEFAULT 'USD',
  -- Full address snapshot (denormalised so changing address doesn't affect past orders)
  shipping_address JSONB,
  billing_address  JSONB,
  notes            TEXT,
  coupon_code      VARCHAR(100)   REFERENCES "{{schema}}"."discounts" (code) ON DELETE SET NULL,
  -- Arbitrary metadata (shipping tracking, fulfilment provider data, etc.)
  metadata         JSONB          NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer
  ON "{{schema}}"."orders" (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status
  ON "{{schema}}"."orders" (status);
CREATE INDEX IF NOT EXISTS idx_orders_created
  ON "{{schema}}"."orders" (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_number
  ON "{{schema}}"."orders" (order_number);

CREATE TRIGGER trg_orders_updated_at
  BEFORE UPDATE ON "{{schema}}"."orders"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Order Items ───────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."order_items" (
  id         UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id   UUID           NOT NULL REFERENCES "{{schema}}"."orders" (id) ON DELETE CASCADE,
  -- Soft references — product/variant may be deleted after order placed
  product_id UUID           NOT NULL,
  variant_id UUID,
  -- Snapshot of product data at time of purchase
  title      VARCHAR(500)   NOT NULL,
  sku        VARCHAR(255),
  quantity   INTEGER        NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL,
  total      NUMERIC(12, 2) NOT NULL,
  -- { "size": "M", "color": "Red" }
  options    JSONB          NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order
  ON "{{schema}}"."order_items" (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product
  ON "{{schema}}"."order_items" (product_id);

-- ── Payments ──────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."payments" (
  id               UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id         UUID           NOT NULL REFERENCES "{{schema}}"."orders" (id) ON DELETE CASCADE,
  -- 'STRIPE' | 'SSLCOMMERZ'
  provider         VARCHAR(50)    NOT NULL,
  -- 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED'
  status           VARCHAR(50)    NOT NULL DEFAULT 'PENDING',
  amount           NUMERIC(12, 2) NOT NULL,
  currency         CHAR(3)        NOT NULL,
  -- Provider's payment/charge/session ID
  gateway_ref      VARCHAR(255),
  -- Full raw response from gateway (for debugging/disputes)
  gateway_response JSONB,
  refunded_amount  NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_order
  ON "{{schema}}"."payments" (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_gateway_ref
  ON "{{schema}}"."payments" (gateway_ref);
CREATE INDEX IF NOT EXISTS idx_payments_status
  ON "{{schema}}"."payments" (status);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON "{{schema}}"."payments"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Discount Usages ───────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."discount_usages" (
  id          UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  discount_id UUID           NOT NULL REFERENCES "{{schema}}"."discounts" (id) ON DELETE CASCADE,
  order_id    UUID           NOT NULL REFERENCES "{{schema}}"."orders" (id) ON DELETE CASCADE,
  customer_id UUID           REFERENCES "{{schema}}"."customers" (id) ON DELETE SET NULL,
  amount      NUMERIC(12, 2) NOT NULL,
  created_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

  CONSTRAINT discount_usages_unique UNIQUE (discount_id, order_id)
);

CREATE INDEX IF NOT EXISTS idx_discount_usages_discount
  ON "{{schema}}"."discount_usages" (discount_id);

-- ── Redirects ─────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "{{schema}}"."redirects" (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  from_path   VARCHAR(500) NOT NULL,
  to_path     VARCHAR(500) NOT NULL,
  -- 301 (permanent) or 302 (temporary)
  status_code INTEGER     NOT NULL DEFAULT 301,
  is_active   BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT redirects_from_path_unique UNIQUE (from_path)
);

CREATE INDEX IF NOT EXISTS idx_redirects_from_path
  ON "{{schema}}"."redirects" (from_path) WHERE is_active = TRUE;

CREATE TRIGGER trg_redirects_updated_at
  BEFORE UPDATE ON "{{schema}}"."redirects"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();

-- ── Analytics Events (Step 15 — date-range partitioned by month) ────────────────
-- Declarative RANGE partitioning on created_at keeps historical data fast
-- while allowing old partitions to be detached/archived independently.
--
-- Partition naming: analytics_events_YYYY_MM
-- The DEFAULT catch-all partition absorbs events before the monthly
-- partition is created (AnalyticsService.ensureCurrentMonthPartition()).
--
-- NOTE: Indexes on a partitioned table must be created per-partition or
-- globally after the partitions exist.  We create them on the DEFAULT
-- partition; AnalyticsService creates matching indexes when it creates
-- each monthly partition.

CREATE TABLE IF NOT EXISTS "{{schema}}"."analytics_events" (
  id          UUID         NOT NULL DEFAULT gen_random_uuid(),
  -- 'pageview' | 'add_to_cart' | 'checkout_started' | 'order_completed'
  event_type  VARCHAR(100) NOT NULL,
  -- 'product' | 'category' | 'homepage' | 'search'
  entity_type VARCHAR(50),
  entity_id   UUID,
  customer_id UUID,
  session_id  VARCHAR(255),
  -- { "ip": "...", "ua": "...", "referrer": "..." } — anonymised in GDPR regions
  metadata    JSONB        NOT NULL DEFAULT '{}',
  revenue     NUMERIC(12, 2),
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  -- Partition key must be part of the primary key in declarative partitioning
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

-- Default partition: catches events when no monthly partition exists yet.
-- Data here will move to a monthly partition on the next maintenance cycle.
CREATE TABLE IF NOT EXISTS "{{schema}}"."analytics_events_default"
  PARTITION OF "{{schema}}"."analytics_events" DEFAULT;

CREATE INDEX IF NOT EXISTS idx_analytics_default_type_date
  ON "{{schema}}"."analytics_events_default" (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_default_entity
  ON "{{schema}}"."analytics_events_default" (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_analytics_default_customer
  ON "{{schema}}"."analytics_events_default" (customer_id);

-- ── Cart Items ────────────────────────────────────────────────────────────────
-- Persistent shopping cart for registered customers.
-- Guest carts are stored in Redis (key: {tenantId}:cart:g:{cartId}, TTL 7 days).

CREATE TABLE IF NOT EXISTS "{{schema}}"."cart_items" (
  id          UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID           NOT NULL REFERENCES "{{schema}}"."customers" (id) ON DELETE CASCADE,
  product_id  UUID           NOT NULL,
  -- NULL for products without variants
  variant_id  UUID,
  -- Snapshot of product data (kept in sync on GET /cart re-fetch)
  title       VARCHAR(500)   NOT NULL,
  sku         VARCHAR(255),
  price       NUMERIC(12, 2) NOT NULL,
  thumbnail   VARCHAR(500),
  quantity    INTEGER        NOT NULL CHECK (quantity > 0),
  -- { "size": "M", "color": "Red" }
  options     JSONB          NOT NULL DEFAULT '{}',
  added_at    TIMESTAMPTZ    NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ    NOT NULL DEFAULT NOW(),

  -- Prevent duplicate line items: one row per (customer, product, variant) combo
  CONSTRAINT cart_items_customer_product_variant_unique
    UNIQUE (customer_id, product_id, variant_id)
);

CREATE INDEX IF NOT EXISTS idx_cart_items_customer
  ON "{{schema}}"."cart_items" (customer_id);

CREATE TRIGGER trg_cart_items_updated_at
  BEFORE UPDATE ON "{{schema}}"."cart_items"
  FOR EACH ROW EXECUTE FUNCTION "{{schema}}".set_updated_at();
