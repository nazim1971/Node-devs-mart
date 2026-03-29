import type { MultipartFile } from '@fastify/multipart';
import type { UserRole } from '@mart/types';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator';

import { UpdateStoreSettingsDto } from './dto/update-store-settings.dto';
import { ImageService } from './image/image.service';
import { StoreService } from './store.service';

/**
 * Minimal shape we need from the raw Fastify request.
 * Avoids importing `fastify` as a direct dependency.
 */
interface MultipartRequest {
  isMultipart(): boolean;
  file(opts?: Record<string, unknown>): Promise<MultipartFile | undefined>;
}

@Controller('store')
export class StoreController {
  constructor(
    private readonly storeService: StoreService,
    private readonly imageService: ImageService,
  ) {}

  /**
   * GET /api/v1/store/settings
   * Returns the current store configuration.
   * Requires authentication (any role).
   */
  @Get('settings')
  getSettings() {
    return this.storeService.getSettings();
  }

  /**
   * PUT /api/v1/store/settings
   * Updates store profile, theme, contact info, and social links.
   * Restricted to OWNER and MANAGER.
   */
  @Put('settings')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  updateSettings(@Body() dto: UpdateStoreSettingsDto) {
    return this.storeService.updateSettings(dto);
  }

  /**
   * POST /api/v1/store/logo
   * Accepts multipart/form-data with a 'logo' file field (JPEG/PNG/WebP/GIF, max 10 MB).
   * Stores the image via ImageService and updates logo_url in the tenant DB.
   * Restricted to OWNER.
   */
  @Post('logo')
  @Roles('OWNER' as UserRole)
  @HttpCode(HttpStatus.OK)
  async uploadLogo(@Req() req: MultipartRequest) {
    if (!req.isMultipart()) {
      throw new BadRequestException('Request must be multipart/form-data.');
    }

    let part: MultipartFile | undefined;
    try {
      part = await req.file();
    } catch {
      throw new BadRequestException('Failed to parse multipart upload.');
    }

    if (!part) {
      throw new BadRequestException('No file was provided in the request.');
    }

    if (part.fieldname !== 'logo') {
      throw new BadRequestException("Expected a file field named 'logo'.");
    }

    const logoUrl = await this.imageService.upload(part, 'logos');
    return this.storeService.updateLogo(logoUrl);
  }
}
