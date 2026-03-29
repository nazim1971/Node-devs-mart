import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsOptional, Min } from 'class-validator';

import { DiscountTypeDto } from './create-discount.dto';

export class QueryDiscountDto {
  @IsOptional()
  @Transform(({ value }) => parseInt(value as string, 10))
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Transform(({ value }) => parseInt(value as string, 10))
  @IsInt()
  @Min(1)
  limit?: number = 20;

  /** Filter by discount type. */
  @IsOptional()
  @IsEnum(DiscountTypeDto)
  type?: DiscountTypeDto;

  /** When true, only return code-based coupons. When false, only automatic discounts. */
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  hasCode?: boolean;

  /** When true, only return currently active and in-date discounts. */
  @IsOptional()
  @Transform(({ value }) => value === 'true')
  @IsBoolean()
  activeOnly?: boolean;
}
