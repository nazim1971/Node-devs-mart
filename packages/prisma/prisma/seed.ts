/**
 * Seed script — packages/prisma/prisma/seed.ts
 *
 * Run with: pnpm --filter @mart/prisma db:seed
 *
 * What this does:
 *  1. Upserts the singleton Platform row.
 *  2. Creates a demo Tenant + OWNER TenantUser (idempotent via upsert).
 *  3. Provisions the demo tenant's PostgreSQL schema if it does not exist.
 *  4. Seeds sample store settings, categories, and products into the demo schema.
 */

import { PrismaClient } from '@prisma/client';

import { TenantSchemaManager } from '../src/tenant-schema-manager';
import { getTenantClient } from '../src/tenant-client-factory';

// ─── bcrypt is an optional dev dependency — swap for argon2 in production ────
// We inline a placeholder hash here so the seed has no extra deps.
// Real bcrypt hash of "DemoPassword123!" with 12 rounds.
const DEMO_PASSWORD_HASH = '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewYpfQYLFJXnHRpi';

const prisma = new PrismaClient({
  log: ['warn', 'error'],
});

async function main(): Promise<void> {
  console.log('🌱 Seeding database...\n');

  // ── 1. Platform ────────────────────────────────────────────────────────────
  const platform = await prisma.platform.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Mart Platform',
      supportEmail: 'support@mart.dev',
    },
  });
  console.log(`✅ Platform: ${platform.name}`);

  // ── 2. Demo Tenant ─────────────────────────────────────────────────────────
  const tenantId = '00000000-0000-0000-0000-000000000002';
  const schemaName = TenantSchemaManager.schemaNameFromId(tenantId);

  const tenant = await prisma.tenant.upsert({
    where: { subdomain: 'demo' },
    update: {},
    create: {
      id: tenantId,
      name: 'Demo Store',
      subdomain: 'demo',
      plan: 'PRO',
      status: 'ACTIVE',
      schemaName,
    },
  });
  console.log(`✅ Tenant: ${tenant.name} (schema: ${tenant.schemaName})`);

  // ── 3. Demo TenantUser (OWNER) ─────────────────────────────────────────────
  const userId = '00000000-0000-0000-0000-000000000003';
  const user = await prisma.tenantUser.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: 'owner@demo.mart.dev' } },
    update: {},
    create: {
      id: userId,
      tenantId: tenant.id,
      email: 'owner@demo.mart.dev',
      passwordHash: DEMO_PASSWORD_HASH,
      firstName: 'Demo',
      lastName: 'Owner',
      role: 'OWNER',
      isActive: true,
    },
  });
  console.log(`✅ TenantUser: ${user.email} (${user.role})`);

  // ── 4. Provision tenant PostgreSQL schema ──────────────────────────────────
  const schemaManager = new TenantSchemaManager(prisma);
  const alreadyExists = await schemaManager.schemaExists(schemaName);

  if (alreadyExists) {
    console.log(`⏭️  Schema "${schemaName}" already exists — skipping DDL.`);
  } else {
    await schemaManager.provisionSchema(schemaName);
    console.log(`✅ Schema "${schemaName}" provisioned.`);
  }

  // ── 5. Seed per-tenant data via raw SQL ────────────────────────────────────
  // We use the base DATABASE_URL (search_path switches to the tenant schema
  // because the client is constructed with ?schema=<schemaName>).
  const baseUrl = process.env['DATABASE_URL'];
  if (!baseUrl) throw new Error('DATABASE_URL is not set');

  const tenantClient = getTenantClient(schemaName, baseUrl);

  // Store settings (upsert pattern using ON CONFLICT)
  await tenantClient.$executeRawUnsafe(`
    INSERT INTO store_settings (
      name, description, currency, timezone, language, contact_email,
      theme_settings
    )
    VALUES (
      'Demo Mart Store',
      'A fully-featured demo store powered by Mart Platform.',
      'USD', 'America/New_York', 'en', 'hello@demo.mart.dev',
      '{"primaryColor": "#3b82f6", "font": "Inter", "layoutMode": "wide"}'
    )
    ON CONFLICT DO NOTHING
  `);
  console.log('✅ Store settings seeded.');

  // Root categories
  await tenantClient.$executeRawUnsafe(`
    INSERT INTO categories (id, name, slug, description, is_active, sort_order)
    VALUES
      ('10000000-0000-0000-0000-000000000001', 'Electronics',   'electronics',   'Gadgets & devices',  TRUE, 1),
      ('10000000-0000-0000-0000-000000000002', 'Clothing',       'clothing',       'Fashion & apparel',  TRUE, 2),
      ('10000000-0000-0000-0000-000000000003', 'Home & Kitchen', 'home-kitchen',   'Home essentials',    TRUE, 3)
    ON CONFLICT (slug) DO NOTHING
  `);

  // A nested category under Electronics
  await tenantClient.$executeRawUnsafe(`
    INSERT INTO categories (id, name, slug, description, parent_id, is_active, sort_order)
    VALUES (
      '10000000-0000-0000-0000-000000000004',
      'Smartphones', 'smartphones', 'Mobile phones & accessories',
      '10000000-0000-0000-0000-000000000001', TRUE, 1
    )
    ON CONFLICT (slug) DO NOTHING
  `);
  console.log('✅ Categories seeded.');

  // Sample products
  await tenantClient.$executeRawUnsafe(`
    INSERT INTO products (
      id, title, slug, description, price, compare_price,
      sku, stock, is_active, is_featured, category_id, tags
    )
    VALUES
      (
        '20000000-0000-0000-0000-000000000001',
        'Acme Smartphone X1',
        'acme-smartphone-x1',
        '<p>The <strong>Acme X1</strong> delivers flagship performance at a mid-range price.</p>',
        699.99, 849.99, 'ACM-X1-001', 42, TRUE, TRUE,
        '10000000-0000-0000-0000-000000000004',
        ARRAY['smartphone', 'android', 'acme']
      ),
      (
        '20000000-0000-0000-0000-000000000002',
        'Classic Crew-Neck Tee',
        'classic-crew-neck-tee',
        '<p>100% organic cotton. Pre-shrunk. Available in 8 colours.</p>',
        29.99, NULL, 'CLT-TEE-001', 200, TRUE, FALSE,
        '10000000-0000-0000-0000-000000000002',
        ARRAY['clothing', 'tshirt', 'cotton']
      ),
      (
        '20000000-0000-0000-0000-000000000003',
        'Chef''s Knife 8"',
        'chefs-knife-8-inch',
        '<p>German high-carbon stainless steel. Full-tang handle. Dishwasher safe.</p>',
        89.99, 119.99, 'HK-KNIFE-008', 75, TRUE, TRUE,
        '10000000-0000-0000-0000-000000000003',
        ARRAY['kitchen', 'knife', 'cooking']
      )
    ON CONFLICT (slug) DO NOTHING
  `);
  console.log('✅ Products seeded.');

  // Product variants for the Smartphone
  await tenantClient.$executeRawUnsafe(`
    INSERT INTO product_variants (product_id, title, sku, price, stock, options)
    VALUES
      ('20000000-0000-0000-0000-000000000001', '64 GB / Midnight Black', 'ACM-X1-64-BLK', 699.99,  20, '{"storage":"64GB","color":"Midnight Black"}'),
      ('20000000-0000-0000-0000-000000000001', '128 GB / Ice White',     'ACM-X1-128-WHT', 749.99, 15, '{"storage":"128GB","color":"Ice White"}'),
      ('20000000-0000-0000-0000-000000000001', '256 GB / Cosmic Blue',   'ACM-X1-256-BLU', 799.99,  7, '{"storage":"256GB","color":"Cosmic Blue"}')
    ON CONFLICT (sku) DO NOTHING
  `);

  // T-shirt sizes
  await tenantClient.$executeRawUnsafe(`
    INSERT INTO product_variants (product_id, title, sku, stock, options)
    VALUES
      ('20000000-0000-0000-0000-000000000002', 'Small / White',  'CLT-TEE-S-WHT',  50, '{"size":"S","color":"White"}'),
      ('20000000-0000-0000-0000-000000000002', 'Medium / White', 'CLT-TEE-M-WHT',  80, '{"size":"M","color":"White"}'),
      ('20000000-0000-0000-0000-000000000002', 'Large / Black',  'CLT-TEE-L-BLK',  70, '{"size":"L","color":"Black"}')
    ON CONFLICT (sku) DO NOTHING
  `);
  console.log('✅ Product variants seeded.');

  // SEO meta for the homepage and two products
  await tenantClient.$executeRawUnsafe(`
    INSERT INTO seo_meta (entity_type, entity_id, title, description, og_title, og_description, canonical_url)
    VALUES
      ('page',    '00000000-0000-0000-0000-000000000099',
       'Demo Mart Store — Shop the Best Products',
       'Electronics, clothing, home goods and more at great prices.',
       'Demo Mart Store', 'Shop thousands of products.', 'https://demo.mart.dev/'),
      ('product', '20000000-0000-0000-0000-000000000001',
       'Acme Smartphone X1 — Buy Online | Demo Mart',
       'Flagship features at a mid-range price. Free shipping on orders over $50.',
       'Acme Smartphone X1', 'Buy the Acme X1 — best mid-range phone of the year.',
       'https://demo.mart.dev/product/acme-smartphone-x1')
    ON CONFLICT (entity_type, entity_id) DO NOTHING
  `);
  console.log('✅ SEO meta seeded.\n');

  console.log('─────────────────────────────────────────');
  console.log('Seed complete.  Demo credentials:');
  console.log('  URL       : http://demo.localhost:5173');
  console.log('  Email     : owner@demo.mart.dev');
  console.log('  Password  : DemoPassword123!');
  console.log('─────────────────────────────────────────');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
