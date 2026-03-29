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
  Query,
  Req,
} from '@nestjs/common';

import { Roles } from '../auth/decorators/roles.decorator';
import { ImageService } from '../upload/image.service';

import { CreateProductDto } from './dto/create-product.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { UpdateProductImagesDto } from './dto/update-product-images.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

interface MultipartRequest {
  isMultipart(): boolean;
  file(opts?: Record<string, unknown>): Promise<MultipartFile | undefined>;
}

@Controller('products')
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly imageService: ImageService,
  ) {}

  /**
   * GET /api/v1/products
   * Paginated, filterable, sortable product list.
   */
  @Get()
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findAll(query);
  }

  /**
   * POST /api/v1/products/bulk-import
   * Accepts a multipart CSV file (field name: 'file').
   * MUST be declared before :slug to prevent route shadowing.
   */
  @Post('bulk-import')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  async bulkImport(@Req() req: MultipartRequest) {
    if (!req.isMultipart()) {
      throw new BadRequestException('Request must be multipart/form-data.');
    }

    let part: MultipartFile | undefined;
    try {
      part = await req.file();
    } catch {
      throw new BadRequestException('Failed to parse multipart upload.');
    }

    if (!part) throw new BadRequestException('No file was provided.');
    if (part.fieldname !== 'file') {
      throw new BadRequestException("Expected a file field named 'file'.");
    }
    if (!['text/csv', 'text/plain', 'application/csv'].includes(part.mimetype)) {
      throw new BadRequestException('File must be a CSV (text/csv).');
    }

    return this.productsService.bulkImportCsv(part);
  }

  /**
   * GET /api/v1/products/:slug
   */
  @Get(':slug')
  findBySlug(@Param('slug') slug: string) {
    return this.productsService.findBySlug(slug);
  }

  /**
   * POST /api/v1/products
   */
  @Post()
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  create(@Body() dto: CreateProductDto) {
    return this.productsService.create(dto);
  }

  /**
   * PUT /api/v1/products/:id
   */
  @Put(':id')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductDto) {
    return this.productsService.update(id, dto);
  }

  /**
   * DELETE /api/v1/products/:id
   */
  @Delete(':id')
  @Roles('OWNER' as UserRole)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.productsService.remove(id);
  }

  /**
   * PUT /api/v1/products/:id/images
   * Accepts a JSON body with the ordered list of image IDs to keep.
   * Images omitted from the list are permanently deleted.
   */
  @Put(':id/images')
  @Roles('OWNER' as UserRole, 'MANAGER' as UserRole)
  updateImages(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProductImagesDto) {
    return this.productsService.updateImages(id, dto);
  }

  /**
   * POST /api/v1/products/:id/images/upload
   * Multipart image upload for a product (field name: 'image').
   */
  @Post(':id/images/upload')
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

    if (!part) throw new BadRequestException('No file was provided.');
    if (part.fieldname !== 'image') {
      throw new BadRequestException("Expected a file field named 'image'.");
    }

    const url = await this.imageService.upload(part, 'products');
    return this.productsService.addImage(id, url);
  }
}
