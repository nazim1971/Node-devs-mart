import { PrismaClient } from '@mart/prisma';
import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import type { UpsertSeoMetaDto } from './dto/upsert-seo-meta.dto';

export interface SeoMeta {
  id: string;
  entity_type: string;
  entity_id: string;
  title: string | null;
  description: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  canonical_url: string | null;
  no_index: boolean;
  json_ld: Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class SeoService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Queries ──────────────────────────────────────────────────────────────────

  /**
   * Return stored SEO meta for an entity, falling back to auto-generated
   * meta from the entity's own data when no explicit record exists.
   */
  async findMeta(entityType: string, entityId: string): Promise<SeoMeta> {
    const db = this.prisma.forTenant();

    const [meta] = await db.$queryRaw<SeoMeta[]>`
      SELECT * FROM seo_meta
      WHERE entity_type = ${entityType} AND entity_id = ${entityId}::uuid
      LIMIT 1
    `;

    if (meta) return meta;

    return this.buildFallback(db, entityType, entityId);
  }

  // ── Mutations ─────────────────────────────────────────────────────────────────

  async upsertMeta(entityType: string, entityId: string, dto: UpsertSeoMetaDto): Promise<SeoMeta> {
    const db = this.prisma.forTenant();

    const [existing] = await db.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM seo_meta
      WHERE entity_type = ${entityType} AND entity_id = ${entityId}::uuid
      LIMIT 1
    `;

    if (existing) {
      return this.applyUpdate(db, existing.id, dto);
    }

    const [created] = await db.$queryRaw<SeoMeta[]>`
      INSERT INTO seo_meta (
        entity_type, entity_id, title, description,
        og_title, og_description, og_image, canonical_url,
        no_index, json_ld
      ) VALUES (
        ${entityType},
        ${entityId}::uuid,
        ${dto.title ?? null},
        ${dto.description ?? null},
        ${dto.ogTitle ?? null},
        ${dto.ogDescription ?? null},
        ${dto.ogImage ?? null},
        ${dto.canonicalUrl ?? null},
        ${dto.noIndex ?? false},
        ${dto.jsonLd !== undefined ? JSON.stringify(dto.jsonLd) : null}::jsonb
      )
      RETURNING *
    `;

    return created;
  }

  // ── Robots.txt ────────────────────────────────────────────────────────────────

  async getRobotsTxt(): Promise<string> {
    const db = this.prisma.forTenant();

    const rows = await db.$queryRaw<Array<{ seo_settings: Record<string, unknown> }>>`
      SELECT seo_settings FROM store_settings LIMIT 1
    `;

    const stored = rows[0]?.seo_settings?.robotsTxt as string | undefined;
    return stored ?? this.defaultRobotsTxt();
  }

  async updateRobotsTxt(robotsTxt: string): Promise<void> {
    const db = this.prisma.forTenant();

    // Merge robotsTxt into the seo_settings JSONB column.
    await db.$executeRaw`
      UPDATE store_settings
      SET seo_settings = seo_settings || jsonb_build_object('robotsTxt', ${robotsTxt}::text),
          updated_at   = NOW()
    `;
  }

  // ── Private helpers ───────────────────────────────────────────────────────────

  private async applyUpdate(db: PrismaClient, id: string, dto: UpsertSeoMetaDto): Promise<SeoMeta> {
    const sets: string[] = [];
    const values: unknown[] = [];

    const push = (col: string, val: unknown, cast = ''): void => {
      sets.push(`${col} = $${sets.length + 1}${cast}`);
      values.push(val);
    };

    if (dto.title !== undefined) push('title', dto.title);
    if (dto.description !== undefined) push('description', dto.description);
    if (dto.ogTitle !== undefined) push('og_title', dto.ogTitle);
    if (dto.ogDescription !== undefined) push('og_description', dto.ogDescription);
    if (dto.ogImage !== undefined) push('og_image', dto.ogImage);
    if (dto.canonicalUrl !== undefined) push('canonical_url', dto.canonicalUrl);
    if (dto.noIndex !== undefined) push('no_index', dto.noIndex);
    if (dto.jsonLd !== undefined) push('json_ld', JSON.stringify(dto.jsonLd), '::jsonb');

    if (sets.length === 0) {
      return this.findById(db, id);
    }

    const idxId = values.length + 1;
    await db.$executeRawUnsafe(
      `UPDATE seo_meta SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${idxId}::uuid`,
      ...values,
      id,
    );

    return this.findById(db, id);
  }

  private async findById(db: PrismaClient, id: string): Promise<SeoMeta> {
    const [row] = await db.$queryRaw<SeoMeta[]>`
      SELECT * FROM seo_meta WHERE id = ${id}::uuid LIMIT 1
    `;
    return row;
  }

  /**
   * Auto-generate SEO meta from the entity's own data so pages always have
   * reasonable defaults even when no explicit SEO record has been saved.
   */
  private async buildFallback(
    db: PrismaClient,
    entityType: string,
    entityId: string,
  ): Promise<SeoMeta> {
    const now = new Date();
    const base: SeoMeta = {
      id: '',
      entity_type: entityType,
      entity_id: entityId,
      title: null,
      description: null,
      og_title: null,
      og_description: null,
      og_image: null,
      canonical_url: null,
      no_index: false,
      json_ld: null,
      created_at: now,
      updated_at: now,
    };

    if (entityType === 'product') {
      const [product] = await db.$queryRaw<
        Array<{ title: string; description: string | null; og_image: string | null }>
      >`
        SELECT
          p.title,
          p.description,
          (SELECT url FROM product_images WHERE product_id = p.id ORDER BY sort_order LIMIT 1)
            AS og_image
        FROM products p
        WHERE p.id = ${entityId}::uuid
        LIMIT 1
      `;

      if (!product) throw new NotFoundException(`Product '${entityId}' not found.`);

      const stripped = product.description
        ? product.description.replace(/<[^>]+>/g, '').slice(0, 500)
        : null;

      return {
        ...base,
        title: product.title,
        description: stripped,
        og_title: product.title,
        og_description: stripped,
        og_image: product.og_image,
      };
    }

    if (entityType === 'category') {
      const [category] = await db.$queryRaw<
        Array<{ name: string; description: string | null; image_url: string | null }>
      >`
        SELECT name, description, image_url FROM categories
        WHERE id = ${entityId}::uuid LIMIT 1
      `;

      if (!category) throw new NotFoundException(`Category '${entityId}' not found.`);

      return {
        ...base,
        title: category.name,
        description: category.description,
        og_title: category.name,
        og_description: category.description,
        og_image: category.image_url,
      };
    }

    throw new NotFoundException(`Unsupported entity type '${entityType}'.`);
  }

  private defaultRobotsTxt(): string {
    return ['User-agent: *', 'Allow: /', '', `Sitemap: /sitemap.xml`].join('\n');
  }
}
