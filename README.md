# Node-devs Mart

A **white-label multi-tenant SaaS e-commerce platform** — every merchant gets their own isolated store, admin panel, and server-rendered storefront out of the box (think headless Shopify).

---

## Table of Contents

- [Architecture](#architecture)
- [Technologies](#technologies)
- [Features](#features)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Running the Project](#running-the-project)
- [Database](#database)
- [Available Scripts](#available-scripts)

---

## Architecture

```
Merchant subdomain (tenant.platform.com)
        │
        ▼
┌──────────────────┐       ┌──────────────────┐
│  Next.js 14      │──────▶│  NestJS API      │
│  Storefront      │       │  (Fastify)       │
│  (SSR + ISR)     │       │  Port 3001       │
└──────────────────┘       └──────────────────┘
        Port 3000                   │
                            ┌───────┼───────┐
                            ▼       ▼       ▼
                         Postgres  Redis  Elasticsearch
                           16       7       8.13

┌──────────────────┐
│  React + Vite    │──────▶  Same NestJS API
│  Admin SPA       │
│  Port 5173       │
└──────────────────┘
```

Each merchant gets:
- An **isolated PostgreSQL schema** containing all their store data
- A **subdomain or custom domain** resolved by the storefront middleware
- A full **admin panel** scoped to their JWT
- A **server-rendered storefront** with ISR and on-demand cache purging
- Configurable **payment gateways** (Stripe or SSLCommerz) stored per-tenant

---

## Technologies

| Layer | Technology |
|---|---|
| Monorepo | **Turborepo** + pnpm workspaces |
| API Framework | **NestJS** (Fastify adapter) |
| ORM | **Prisma 5** |
| Database | **PostgreSQL 16** |
| Cache / Queue Broker | **Redis 7** (ioredis + BullMQ) |
| Search | **Elasticsearch 8.13** |
| Admin SPA | **React 18 + Vite** |
| Admin Routing | **React Router v6** |
| Admin State | **Zustand** |
| Rich Text Editor | **Tiptap** |
| Storefront | **Next.js 14** (App Router, RSC, ISR) |
| Styling | **Tailwind CSS** (all apps) |
| Auth | **Passport JWT** (access 15 min + refresh 7 days) |
| Payments | **Stripe** + **SSLCommerz** |
| File Storage | **AWS S3** (or local fallback) |
| Email | **Nodemailer** (Mailtrap in dev) |
| Security | **@fastify/helmet**, **ThrottlerModule** (rate limiting) |
| Language | **TypeScript** throughout |

---

## Features

### Multi-Tenancy
- Schema-per-tenant PostgreSQL isolation
- Subdomain and custom domain resolution via Next.js middleware
- Per-tenant branding, currency, theme, and payment gateway configuration
- Super-Admin panel to manage all tenants from a single dashboard

### Auth & Security
- JWT-based auth with access token (15 min) + refresh token (7 days) rotation
- Separate auth flows for tenant admins and storefront customers
- Rate limiting and HTTP security headers on all endpoints

### Store & Catalog
- Category management with hierarchical tree structure and drag-to-reorder
- Product management with variants, image gallery, and rich text descriptions
- Full-featured filtering and pagination

### Shopping Experience
- Shopping cart persisted to PostgreSQL for registered customers and Redis (7-day TTL) for guests
- Checkout flow with order creation and status tracking
- Coupon/discount engine supporting: Percentage, Fixed Amount, Free Shipping, Buy X Get Y

### Payments
- **Stripe** — PaymentIntent flow with webhooks and refunds
- **SSLCommerz** — local payment gateway with webhooks
- Per-tenant gateway configuration stored securely

### Storefront (Next.js 14)
- Full SSR + ISR (60-second revalidation) for product/category pages
- Dynamic sitemap.xml and robots.txt per-tenant
- On-demand ISR cache purge webhook (`/api/revalidate`)
- SEO meta management per product, category, and page

### Analytics
- Event tracking: `pageview`, `add_to_cart`, `checkout_started`, `order_completed`
- Analytics events stored in month-partitioned PostgreSQL tables for performance
- Analytics dashboard in the admin panel

### Background Jobs
- BullMQ job queue for post-payment processing (order confirmations, inventory updates)
- Transactional emails via Nodemailer

### Admin Panel (React SPA)
| Section | Capabilities |
|---|---|
| Dashboard | Store overview and key metrics |
| Analytics | Event-based analytics charts |
| Products | CRUD, image upload, variants, Tiptap rich text |
| Categories | Tree view, CRUD, reorder |
| Discounts | Coupon CRUD with rule engine |
| SEO | Meta tags per entity, URL redirects (301/302) |
| Super-Admin | Tenant management, platform revenue, settings, audit logs |

### Shared Packages
- `@mart/ui` — shared React component library (Button, Input, Badge, Spinner)
- `@mart/types` — shared TypeScript types and enums across all apps
- `@mart/prisma` — shared Prisma client and schema

---

## Project Structure

```
Node-devs-Mart/
├── apps/
│   ├── api/           # NestJS backend           (port 3001)
│   ├── admin/         # React + Vite admin SPA   (port 5173)
│   └── storefront/    # Next.js 14 storefront    (port 3000)
├── packages/
│   ├── prisma/        # Shared DB client, schema & migrations
│   ├── types/         # Shared TypeScript types and enums
│   └── ui/            # Shared React component library
├── docker-compose.yml
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

---

## Prerequisites

| Tool | Version |
|---|---|
| Node.js | ≥ 20 |
| pnpm | ≥ 9 |
| Docker & Docker Compose | Latest |

Install pnpm if you don't have it:

```bash
npm install -g pnpm
```

---

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/your-org/node-devs-mart.git
cd node-devs-Mart
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Start infrastructure services

Starts PostgreSQL 16, Redis 7, and Elasticsearch 8.13 via Docker:

```bash
docker-compose up -d
```

### 4. Set up environment variables

```bash
# Copy root env
cp .env.example .env

# Copy API env
cp apps/api/.env.example apps/api/.env
```

Edit both `.env` files with your credentials (see [Environment Variables](#environment-variables)).

### 5. Run database migrations and seed

```bash
pnpm --filter @mart/prisma db:migrate
pnpm --filter @mart/prisma db:seed
```

### 6. Generate the Prisma client

```bash
pnpm --filter @mart/prisma db:generate
```

---

## Environment Variables

### `apps/api/.env`

```env
# Database
DATABASE_URL="postgresql://postgres:password@localhost:5432/mart"

# Redis
REDIS_URL="redis://localhost:6379"

# JWT
JWT_ACCESS_SECRET="your-access-secret"
JWT_REFRESH_SECRET="your-refresh-secret"

# AWS S3 (or leave empty to use local storage)
AWS_ACCESS_KEY_ID=""
AWS_SECRET_ACCESS_KEY=""
AWS_REGION=""
AWS_S3_BUCKET=""

# Stripe
STRIPE_SECRET_KEY=""
STRIPE_WEBHOOK_SECRET=""

# SSLCommerz
SSLCOMMERZ_STORE_ID=""
SSLCOMMERZ_STORE_PASS=""

# Nodemailer (Mailtrap in dev)
MAIL_HOST="smtp.mailtrap.io"
MAIL_PORT=2525
MAIL_USER=""
MAIL_PASS=""

# App
PORT=3001
NODE_ENV=development
```

---

## Running the Project

### Development (all apps in parallel)

```bash
pnpm dev
```

This starts:
- **API** at http://localhost:3001
- **Admin SPA** at http://localhost:5173
- **Storefront** at http://localhost:3000

### Run a single app

```bash
# API only
pnpm --filter @mart/api dev

# Admin only
pnpm --filter @mart/admin dev

# Storefront only
pnpm --filter @mart/storefront dev
```

### Production build

```bash
pnpm build
```

### Start in production mode

```bash
pnpm --filter @mart/api start
pnpm --filter @mart/storefront start
```

---

## Database

### Prisma commands

```bash
# Run migrations (development)
pnpm --filter @mart/prisma db:migrate

# Deploy migrations (production)
pnpm --filter @mart/prisma db:migrate:prod

# Push schema without migration file
pnpm --filter @mart/prisma db:push

# Seed the database
pnpm --filter @mart/prisma db:seed

# Open Prisma Studio
pnpm --filter @mart/prisma db:studio

# Reset the database (destructive)
pnpm --filter @mart/prisma db:reset
```

### Schema overview

The database uses a **schema-per-tenant** multi-tenancy strategy:

- `public` schema — platform-wide tables (`tenants`, `platform_admins`, `refresh_tokens`, `tenant_logs`)
- Per-tenant schemas — isolated tables per merchant (`products`, `orders`, `customers`, `payments`, `analytics_events`, etc.)

---

## Available Scripts

Run from the root unless noted:

| Script | Command | Description |
|---|---|---|
| `dev` | `pnpm dev` | Start all apps in development mode |
| `build` | `pnpm build` | Build all apps |
| `lint` | `pnpm lint` | Lint all apps |
| `type-check` | `pnpm type-check` | TypeScript check across all apps |
| `format` | `pnpm format` | Format code with Prettier |
| `clean` | `pnpm clean` | Clean all build outputs |

### API endpoints (base: `http://localhost:3001`)

| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Tenant admin registration |
| POST | `/auth/login` | Tenant admin login |
| POST | `/auth/refresh` | Refresh JWT token |
| GET | `/auth/me` | Current user profile |
| GET/PUT | `/store/settings` | Store configuration |
| GET/POST/PUT/DELETE | `/categories` | Category management |
| GET/POST/PUT/DELETE | `/products` | Product management |
| GET/POST/PUT/DELETE | `/discounts` | Discount/coupon management |
| POST | `/cart` | Add to cart |
| POST | `/orders/checkout` | Create order |
| GET | `/analytics/events` | Analytics data |
| GET | `/health` | Health check |
