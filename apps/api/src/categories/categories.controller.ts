import type { MultipartFile } from '@fastify/multipart';
import type { UserRole } from '@mart/types';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator';
import { ImageService } from '../upload/image.service';

import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { ReorderCategoriesDto } from './dto/reorder-categories.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

interface MultipartRequest {
  isMultipart(): boolean;
  file(opts?: Record<string, unknown>): Promise<MultipartFile | undefined>;
}

@Controller('categories')
export class CategoriesController {
  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly imageService: ImageService,
  ) {}

  /**
   * GET /api/v1/categories
   * Returns the full nested category tree.
   */
  @Get()
  findAll() {
    return this.categoriesService.findAll();
  }

  /**
   * PUT /api/v1/categories/reorder
   * Batch-updates sort_order for drag-drop reorder.
   * MUST be declared before :id to prevent route shadowing.
   */
  @Put('reorder')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  @HttpCode(HttpStatus.NO_CONTENT)
  reorder(@Body() dto: ReorderCategoriesDto) {
    return this.categoriesService.reorder(dto);
  }

  /**
   * GET /api/v1/categories/:slug
   * Returns a single category with its direct children.
   */
  @Get(':slug')
  findBySlug(@Param('slug') slug: string) {
    return this.categoriesService.findBySlug(slug);
  }

  /**
   * POST /api/v1/categories
   */
  @Post()
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  create(@Body() dto: CreateCategoryDto) {
    return this.categoriesService.create(dto);
  }

  /**
   * PUT /api/v1/categories/:id
   */
  @Put(':id')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCategoryDto) {
    return this.categoriesService.update(id, dto);
  }

  /**
   * DELETE /api/v1/categories/:id
   * Children are NOT deleted — their parent_id is set to NULL (promoted to root).
   */
  @Delete(':id')
  @Roles('OWNER' as UserRole)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.categoriesService.remove(id);
  }

  /**
   * POST /api/v1/categories/:id/image
   * Multipart upload (field name: 'image'). Updates image_url in the DB.
   */
  @Post(':id/image')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  @HttpCode(HttpStatus.OK)
  async uploadImage(@Param('id', ParseUUIDPipe) id: string, @Req() req: MultipartRequest) {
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

    if (part.fieldname !== 'image') {
      throw new BadRequestException("Expected a file field named 'image'.");
    }

    const imageUrl = await this.imageService.upload(part, 'categories');
    return this.categoriesService.updateImageUrl(id, imageUrl);
  }
}
