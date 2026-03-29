import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import type { UpdateStoreSettingsDto } from './dto/update-store-settings.dto';

export interface AnalyticsSettings {
  /** Google Analytics 4 Measurement ID (e.g. 'G-XXXXXXXXXX') */
  ga4Id?: string;
  /** Facebook Pixel ID (numeric string, e.g. '1234567890123') */
  fbPixelId?: string;
}

export interface StoreSettings {
  id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  favicon_url: string | null;
  currency: string;
  timezone: string;
  language: string;
  contact_email: string | null;
  contact_phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  postal_code: string | null;
  country: string;
  social_links: Record<string, string>;
  theme_settings: Record<string, unknown>;
  analytics_settings: AnalyticsSettings;
  created_at: Date;
  updated_at: Date;
}

@Injectable()
export class StoreService {
  constructor(private readonly prisma: PrismaService) {}

  async getSettings(): Promise<StoreSettings> {
    const db = this.prisma.forTenant();
    const rows = await db.$queryRaw<StoreSettings[]>`
      SELECT * FROM store_settings LIMIT 1
    `;

    if (!rows.length) {
      throw new NotFoundException('Store settings not found for this tenant.');
    }

    return rows[0];
  }

  async updateSettings(dto: UpdateStoreSettingsDto): Promise<StoreSettings> {
    const db = this.prisma.forTenant();
    const existing = await this.getSettings();

    // Build a parameterized SET clause from the whitelist below.
    // Column names come from this file only (never from user input),
    // so constructing the query string this way is safe.
    const sets: string[] = [];
    const values: unknown[] = [];

    const push = (col: string, val: unknown): void => {
      sets.push(`${col} = $${sets.length + 1}`);
      values.push(val);
    };

    if (dto.name !== undefined) push('name', dto.name);
    if (dto.description !== undefined) push('description', dto.description);
    if (dto.currency !== undefined) push('currency', dto.currency);
    if (dto.timezone !== undefined) push('timezone', dto.timezone);
    if (dto.language !== undefined) push('language', dto.language);
    if (dto.contactEmail !== undefined) push('contact_email', dto.contactEmail);
    if (dto.contactPhone !== undefined) push('contact_phone', dto.contactPhone);
    if (dto.addressLine1 !== undefined) push('address_line1', dto.addressLine1);
    if (dto.addressLine2 !== undefined) push('address_line2', dto.addressLine2);
    if (dto.city !== undefined) push('city', dto.city);
    if (dto.state !== undefined) push('state', dto.state);
    if (dto.postalCode !== undefined) push('postal_code', dto.postalCode);
    if (dto.country !== undefined) push('country', dto.country);

    // JSONB columns: pass as JSON string with explicit ::jsonb cast
    if (dto.socialLinks !== undefined) {
      sets.push(`social_links = $${sets.length + 1}::jsonb`);
      values.push(JSON.stringify(dto.socialLinks));
    }
    if (dto.themeSettings !== undefined) {
      sets.push(`theme_settings = $${sets.length + 1}::jsonb`);
      values.push(JSON.stringify(dto.themeSettings));
    }
    if (dto.analyticsSettings !== undefined) {
      sets.push(`analytics_settings = $${sets.length + 1}::jsonb`);
      values.push(JSON.stringify(dto.analyticsSettings));
    }

    if (sets.length === 0) {
      return existing;
    }

    await db.$executeRawUnsafe(
      `UPDATE store_settings SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${sets.length + 1}`,
      ...values,
      existing.id,
    );

    return this.getSettings();
  }

  async updateLogo(logoUrl: string): Promise<StoreSettings> {
    const db = this.prisma.forTenant();
    const existing = await this.getSettings();

    await db.$executeRawUnsafe(
      `UPDATE store_settings SET logo_url = $1, updated_at = NOW() WHERE id = $2`,
      logoUrl,
      existing.id,
    );

    return this.getSettings();
  }
}
