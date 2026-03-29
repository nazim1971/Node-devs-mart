import * as crypto from 'crypto';
import { createReadStream } from 'fs';
import { mkdir, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { createInterface } from 'readline';

import type { MultipartFile } from '@fastify/multipart';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { slugify } from '../categories/utils/slug.util';
import { PrismaService } from '../prisma/prisma.service';

import type { CreateProductDto } from './dto/create-product.dto';
import type { ProductQueryDto } from './dto/product-query.dto';
import type { UpdateProductImagesDto } from './dto/update-product-images.dto';
import type { UpdateProductDto } from './dto/update-product.dto';

// ── DB row shapes ─────────────────────────────────────────────────────────────

export interface ProductRow {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  price: string; // Prisma returns NUMERIC as string
  compare_price: string | null;
  sku: string | null;
  barcode: string | null;
  stock: number;
  weight: string | null;
  is_active: boolean;
  is_featured: boolean;
  category_id: string | null;
  tags: string[];
  search_synced_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface VariantRow {
  id: string;
  product_id: string;
  title: string;
  sku: string | null;
  price: string | null;
  stock: number;
  weight: string | null;
  options: Record<string, string>;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

export interface ImageRow {
  id: string;
  product_id: string;
  url: string;
  alt_text: string | null;
  sort_order: number;
  created_at: Date;
}

export interface ProductDetail extends ProductRow {
  images: ImageRow[];
  variants: VariantRow[];
}

export interface PaginatedProducts {
  data: ProductRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// ── Allowed sort columns (whitelist, never from user input directly) ──────────
const SORT_COLUMNS: Record<string, string> = {
  title: 'title',
  price: 'price',
  stock: 'stock',
  created_at: 'created_at',
  updated_at: 'updated_at',
};

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  // ── List (paginated) ────────────────────────────────────────────────────────

  async findAll(query: ProductQueryDto): Promise<PaginatedProducts> {
    const db = this.prisma.forTenant();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    // Build WHERE clauses with parameterized values
    const conditions: string[] = [];
    const values: unknown[] = [];
    let paramIdx = 1;

    const addParam = (condition: string, value: unknown): void => {
      conditions.push(condition.replace('?', `$${paramIdx++}`));
      values.push(value);
    };

    if (query.search) {
      conditions.push(`(title ILIKE $${paramIdx} OR sku ILIKE $${paramIdx})`);
      values.push(`%${query.search}%`);
      paramIdx++;
    }
    if (query.categoryId !== undefined) {
      addParam('category_id = ?::uuid', query.categoryId);
    }
    if (query.isActive !== undefined) {
      addParam('is_active = ?', query.isActive);
    }
    if (query.isFeatured !== undefined) {
      addParam('is_featured = ?', query.isFeatured);
    }
    if (query.tag) {
      addParam('? = ANY(tags)', query.tag);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const col = SORT_COLUMNS[query.sortBy ?? 'created_at'] ?? 'created_at';
    const dir = query.sortDir === 'asc' ? 'ASC' : 'DESC';

    const [products, counts] = await Promise.all([
      db.$queryRawUnsafe<ProductRow[]>(
        `SELECT * FROM products ${where} ORDER BY ${col} ${dir} LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
        ...values,
        limit,
        offset,
      ),
      db.$queryRawUnsafe<Array<{ count: string }>>(
        `SELECT COUNT(*)::text AS count FROM products ${where}`,
        ...values,
      ),
    ]);

    const total = parseInt(counts[0]?.count ?? '0', 10);

    return {
      data: products,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // ── Single product ──────────────────────────────────────────────────────────

  async findBySlug(slug: string): Promise<ProductDetail> {
    const db = this.prisma.forTenant();

    const [product] = await db.$queryRaw<ProductRow[]>`
      SELECT * FROM products WHERE slug = ${slug} LIMIT 1
    `;
    if (!product) throw new NotFoundException(`Product '${slug}' not found.`);

    const [images, variants] = await Promise.all([
      db.$queryRaw<ImageRow[]>`
        SELECT * FROM product_images WHERE product_id = ${product.id}::uuid ORDER BY sort_order
      `,
      db.$queryRaw<VariantRow[]>`
        SELECT * FROM product_variants WHERE product_id = ${product.id}::uuid ORDER BY sort_order
      `,
    ]);

    return { ...product, images, variants };
  }

  async findById(id: string): Promise<ProductDetail> {
    const db = this.prisma.forTenant();

    const [product] = await db.$queryRaw<ProductRow[]>`
      SELECT * FROM products WHERE id = ${id}::uuid LIMIT 1
    `;
    if (!product) throw new NotFoundException(`Product '${id}' not found.`);

    const [images, variants] = await Promise.all([
      db.$queryRaw<ImageRow[]>`
        SELECT * FROM product_images WHERE product_id = ${id}::uuid ORDER BY sort_order
      `,
      db.$queryRaw<VariantRow[]>`
        SELECT * FROM product_variants WHERE product_id = ${id}::uuid ORDER BY sort_order
      `,
    ]);

    return { ...product, images, variants };
  }

  // ── Create ──────────────────────────────────────────────────────────────────

  async create(dto: CreateProductDto): Promise<ProductDetail> {
    const db = this.prisma.forTenant();

    const slug = await this.resolveUniqueSlug(db, dto.slug ?? slugify(dto.title));
    const tagsLiteral = this.toPostgresArray(dto.tags ?? []);

    const [product] = await db.$queryRawUnsafe<ProductRow[]>(
      `INSERT INTO products
         (title, slug, description, price, compare_price, sku, barcode,
          stock, weight, is_active, is_featured, category_id, tags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::uuid,${tagsLiteral})
       RETURNING *`,
      dto.title,
      slug,
      dto.description ?? null,
      dto.price,
      dto.comparePrice ?? null,
      dto.sku ?? null,
      dto.barcode ?? null,
      dto.stock ?? 0,
      dto.weight ?? null,
      dto.isActive ?? true,
      dto.isFeatured ?? false,
      dto.categoryId ?? null,
    );

    // Insert variants
    if (dto.variants?.length) {
      await this.upsertVariants(db, product.id, dto.variants);
    }

    return this.findById(product.id);
  }

  // ── Update ──────────────────────────────────────────────────────────────────

  async update(id: string, dto: UpdateProductDto): Promise<ProductDetail> {
    const existing = await this.findById(id);
    const db = this.prisma.forTenant();

    const sets: string[] = [];
    const values: unknown[] = [];
    let p = 1;

    const push = (col: string, val: unknown): void => {
      sets.push(`${col} = $${p++}`);
      values.push(val);
    };

    if (dto.title !== undefined) push('title', dto.title);

    if (dto.slug !== undefined) {
      push('slug', await this.resolveUniqueSlug(db, dto.slug, id));
    } else if (dto.title !== undefined) {
      push('slug', await this.resolveUniqueSlug(db, slugify(dto.title), id));
    }

    if (dto.description !== undefined) push('description', dto.description);
    if (dto.price !== undefined) push('price', dto.price);
    if (dto.comparePrice !== undefined) push('compare_price', dto.comparePrice);
    if (dto.sku !== undefined) push('sku', dto.sku);
    if (dto.barcode !== undefined) push('barcode', dto.barcode);
    if (dto.stock !== undefined) push('stock', dto.stock);
    if (dto.weight !== undefined) push('weight', dto.weight);
    if (dto.isActive !== undefined) push('is_active', dto.isActive);
    if (dto.isFeatured !== undefined) push('is_featured', dto.isFeatured);
    if ('categoryId' in dto) push('category_id', dto.categoryId ?? null);

    if (dto.tags !== undefined) {
      const arr = this.toPostgresArray(dto.tags);
      sets.push(`tags = ${arr}`);
    }

    if (sets.length > 0) {
      await db.$executeRawUnsafe(
        `UPDATE products SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${p}::uuid`,
        ...values,
        id,
      );
    }

    if (dto.variants !== undefined) {
      // Full replace: delete then re-insert
      await db.$executeRaw`DELETE FROM product_variants WHERE product_id = ${id}::uuid`;
      if (dto.variants.length) {
        await this.upsertVariants(db, id, dto.variants);
      }
    }

    return this.findById(existing.id);
  }

  // ── Delete ──────────────────────────────────────────────────────────────────

  async remove(id: string): Promise<void> {
    await this.findById(id); // ensures exists
    const db = this.prisma.forTenant();
    // Cascade deletes product_images + product_variants
    await db.$executeRaw`DELETE FROM products WHERE id = ${id}::uuid`;
  }

  // ── Image management ─────────────────────────────────────────────────────────

  async addImage(productId: string, url: string, altText?: string): Promise<ImageRow> {
    const db = this.prisma.forTenant();
    await this.findById(productId); // ensures exists

    const [maxRow] = await db.$queryRaw<Array<{ max: number | null }>>`
      SELECT MAX(sort_order) AS max FROM product_images WHERE product_id = ${productId}::uuid
    `;
    const nextOrder = (maxRow.max ?? -1) + 1;

    const [image] = await db.$queryRaw<ImageRow[]>`
      INSERT INTO product_images (product_id, url, alt_text, sort_order)
      VALUES (${productId}::uuid, ${url}, ${altText ?? null}, ${nextOrder})
      RETURNING *
    `;
    return image;
  }

  async updateImages(productId: string, dto: UpdateProductImagesDto): Promise<ImageRow[]> {
    await this.findById(productId); // ensures exists
    const db = this.prisma.forTenant();

    const keepIds = dto.images.map((i) => i.id);

    if (keepIds.length === 0) {
      await db.$executeRaw`DELETE FROM product_images WHERE product_id = ${productId}::uuid`;
      return [];
    }

    // Delete images not in the keep list
    await db.$queryRawUnsafe(
      `DELETE FROM product_images WHERE product_id = $1::uuid AND id != ALL($2::uuid[])`,
      productId,
      keepIds,
    );

    // Update sort_order for remaining images
    await db.$transaction(
      dto.images.map(
        (item) =>
          db.$executeRaw`
          UPDATE product_images
          SET sort_order = ${item.sortOrder}
          WHERE id = ${item.id}::uuid AND product_id = ${productId}::uuid
        `,
      ),
    );

    return db.$queryRaw<ImageRow[]>`
      SELECT * FROM product_images WHERE product_id = ${productId}::uuid ORDER BY sort_order
    `;
  }

  // ── Bulk CSV import ───────────────────────────────────────────────────────────

  async bulkImportCsv(part: MultipartFile): Promise<{ imported: number; errors: string[] }> {
    // Write to temp file so we can stream-parse without holding everything in RAM
    const tmpFile = join(process.cwd(), 'tmp', `${crypto.randomUUID()}.csv`);
    await mkdir(join(process.cwd(), 'tmp'), { recursive: true });
    const buffer = await part.toBuffer();
    await writeFile(tmpFile, buffer);

    const results: { imported: number; errors: string[] } = { imported: 0, errors: [] };

    try {
      const fileStream = createReadStream(tmpFile);
      const rl = createInterface({ input: fileStream, crlfDelay: Infinity });

      let lineNum = 0;
      let headers: string[] = [];

      for await (const line of rl) {
        lineNum++;
        const cols = this.parseCsvLine(line);

        if (lineNum === 1) {
          headers = cols.map((h) => h.trim().toLowerCase());
          continue;
        }

        if (cols.length !== headers.length) {
          results.errors.push(
            `Line ${lineNum}: column count mismatch (expected ${headers.length}, got ${cols.length})`,
          );
          continue;
        }

        const row: Record<string, string> = {};
        headers.forEach((h, i) => (row[h] = cols[i]));

        try {
          await this.importCsvRow(row, lineNum, results);
        } catch (err) {
          results.errors.push(
            `Line ${lineNum}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    } finally {
      await unlink(tmpFile).catch(() => undefined);
    }

    return results;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────

  private async importCsvRow(
    row: Record<string, string>,
    lineNum: number,
    results: { imported: number; errors: string[] },
  ): Promise<void> {
    const title = row['title']?.trim();
    if (!title) {
      results.errors.push(`Line ${lineNum}: 'title' is required`);
      return;
    }

    const priceStr = row['price']?.trim();
    const price = parseFloat(priceStr);
    if (isNaN(price) || price < 0) {
      results.errors.push(`Line ${lineNum}: 'price' must be a non-negative number`);
      return;
    }

    const dto: CreateProductDto = {
      title,
      price,
      slug: row['slug']?.trim() || undefined,
      description: row['description']?.trim() || undefined,
      sku: row['sku']?.trim() || undefined,
      barcode: row['barcode']?.trim() || undefined,
      stock: row['stock'] ? parseInt(row['stock'], 10) : 0,
      isActive: row['is_active'] !== 'false',
      isFeatured: row['is_featured'] === 'true',
      tags: row['tags']
        ? row['tags']
            .split('|')
            .map((t) => t.trim())
            .filter(Boolean)
        : [],
    };

    await this.create(dto);
    results.imported++;
  }

  private async upsertVariants(
    db: ReturnType<PrismaService['forTenant']>,
    productId: string,
    variants: Array<{
      title: string;
      sku?: string;
      price?: number;
      stock?: number;
      weight?: number;
      options?: Record<string, string>;
      sortOrder?: number;
    }>,
  ): Promise<void> {
    for (let i = 0; i < variants.length; i++) {
      const v = variants[i];
      await db.$queryRaw`
        INSERT INTO product_variants (product_id, title, sku, price, stock, weight, options, sort_order)
        VALUES (
          ${productId}::uuid,
          ${v.title},
          ${v.sku ?? null},
          ${v.price ?? null},
          ${v.stock ?? 0},
          ${v.weight ?? null},
          ${JSON.stringify(v.options ?? {})}::jsonb,
          ${v.sortOrder ?? i}
        )
      `;
    }
  }

  private async resolveUniqueSlug(
    db: ReturnType<PrismaService['forTenant']>,
    slug: string,
    excludeId?: string,
  ): Promise<string> {
    const rows = await db.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM products WHERE slug = ${slug} LIMIT 1
    `;
    if (rows.length === 0) return slug;
    if (excludeId && rows[0].id === excludeId) return slug;
    throw new ConflictException(`A product with slug '${slug}' already exists.`);
  }

  /** Minimal CSV line parser that handles quoted fields with commas */
  private parseCsvLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current);
    return result;
  }

  /** PostgreSQL array literal string — column names only, never user input */
  private toPostgresArray(tags: string[]): string {
    if (tags.length === 0) return "'{}'";
    const escaped = tags.map((t) => `"${t.replace(/"/g, '\\"')}"`).join(',');
    return `ARRAY[${escaped}]`;
  }
}
