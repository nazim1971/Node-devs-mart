import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import type { CreateCategoryDto } from './dto/create-category.dto';
import type { ReorderCategoriesDto } from './dto/reorder-categories.dto';
import type { UpdateCategoryDto } from './dto/update-category.dto';
import { slugify } from './utils/slug.util';
import { buildTree } from './utils/tree.util';
import type { CategoryNode, FlatCategory } from './utils/tree.util';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  // ── Queries ─────────────────────────────────────────────────────────────────

  async findAll(): Promise<CategoryNode[]> {
    const db = this.prisma.forTenant();
    const rows = await db.$queryRaw<FlatCategory[]>`
      SELECT * FROM categories ORDER BY sort_order, name
    `;
    return buildTree(rows);
  }

  async findAllFlat(): Promise<FlatCategory[]> {
    const db = this.prisma.forTenant();
    return db.$queryRaw<FlatCategory[]>`
      SELECT * FROM categories ORDER BY sort_order, name
    `;
  }

  async findBySlug(slug: string): Promise<FlatCategory & { children: FlatCategory[] }> {
    const db = this.prisma.forTenant();

    const [category] = await db.$queryRaw<FlatCategory[]>`
      SELECT * FROM categories WHERE slug = ${slug} LIMIT 1
    `;

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found.`);
    }

    const children = await db.$queryRaw<FlatCategory[]>`
      SELECT * FROM categories WHERE parent_id = ${category.id}::uuid ORDER BY sort_order, name
    `;

    return { ...category, children };
  }

  async findById(id: string): Promise<FlatCategory> {
    const db = this.prisma.forTenant();
    const [category] = await db.$queryRaw<FlatCategory[]>`
      SELECT * FROM categories WHERE id = ${id}::uuid LIMIT 1
    `;
    if (!category) {
      throw new NotFoundException(`Category '${id}' not found.`);
    }
    return category;
  }

  // ── Mutations ────────────────────────────────────────────────────────────────

  async create(dto: CreateCategoryDto): Promise<FlatCategory> {
    const db = this.prisma.forTenant();

    const slug = await this.resolveUniqueSlug(db, dto.slug ?? slugify(dto.name));

    const [created] = await db.$queryRaw<FlatCategory[]>`
      INSERT INTO categories (name, slug, description, image_url, parent_id, is_active, sort_order)
      VALUES (
        ${dto.name},
        ${slug},
        ${dto.description ?? null},
        ${dto.imageUrl ?? null},
        ${dto.parentId ?? null}::uuid,
        ${dto.isActive ?? true},
        ${dto.sortOrder ?? 0}
      )
      RETURNING *
    `;

    return created;
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<FlatCategory> {
    const existing = await this.findById(id);
    const db = this.prisma.forTenant();

    const sets: string[] = [];
    const values: unknown[] = [];

    const push = (col: string, val: unknown): void => {
      sets.push(`${col} = $${sets.length + 1}`);
      values.push(val);
    };

    if (dto.name !== undefined) push('name', dto.name);

    if (dto.slug !== undefined) {
      const resolved = await this.resolveUniqueSlug(db, dto.slug, id);
      push('slug', resolved);
    } else if (dto.name !== undefined) {
      // Auto-update slug when name changes (unless slug was explicitly provided)
      const resolved = await this.resolveUniqueSlug(db, slugify(dto.name), id);
      push('slug', resolved);
    }

    if (dto.description !== undefined) push('description', dto.description);
    if (dto.imageUrl !== undefined) push('image_url', dto.imageUrl);
    if (dto.isActive !== undefined) push('is_active', dto.isActive);
    if (dto.sortOrder !== undefined) push('sort_order', dto.sortOrder);

    // parentId: explicit null means "promote to root"
    if ('parentId' in dto) {
      push('parent_id', dto.parentId ?? null);
    }

    if (sets.length === 0) return existing;

    await db.$executeRawUnsafe(
      `UPDATE categories SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${sets.length + 1}::uuid`,
      ...values,
      id,
    );

    return this.findById(id);
  }

  async updateImageUrl(id: string, imageUrl: string): Promise<FlatCategory> {
    await this.findById(id); // ensures exists
    const db = this.prisma.forTenant();
    await db.$executeRaw`
      UPDATE categories SET image_url = ${imageUrl}, updated_at = NOW()
      WHERE id = ${id}::uuid
    `;
    return this.findById(id);
  }

  async remove(id: string): Promise<void> {
    await this.findById(id); // ensures exists
    const db = this.prisma.forTenant();
    await db.$executeRaw`DELETE FROM categories WHERE id = ${id}::uuid`;
  }

  async reorder(dto: ReorderCategoriesDto): Promise<void> {
    const db = this.prisma.forTenant();
    // Execute all updates in a single transaction
    await db.$transaction(
      dto.items.map(
        (item) =>
          db.$executeRaw`
          UPDATE categories
          SET sort_order = ${item.sortOrder}, updated_at = NOW()
          WHERE id = ${item.id}::uuid
        `,
      ),
    );
  }

  // ── Helpers ──────────────────────────────────────────────────────────────────

  /**
   * Ensures the given slug is unique within the categories table.
   * If a conflict exists (and it's not the same row being updated),
   * throws ConflictException rather than silently mutating the slug —
   * this lets the caller decide how to handle it.
   */
  private async resolveUniqueSlug(
    db: ReturnType<PrismaService['forTenant']>,
    slug: string,
    excludeId?: string,
  ): Promise<string> {
    const rows = await db.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM categories WHERE slug = ${slug} LIMIT 1
    `;

    if (rows.length === 0) return slug;
    if (excludeId && rows[0].id === excludeId) return slug;

    throw new ConflictException(
      `A category with slug '${slug}' already exists. Provide a unique slug.`,
    );
  }
}
