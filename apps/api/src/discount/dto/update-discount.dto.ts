import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { DiscountAppliesToDto, DiscountTypeDto } from './create-discount.dto';

export class UpdateDiscountDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase().trim() : undefined))
  code?: string;

  @IsOptional()
  @IsEnum(DiscountTypeDto)
  type?: DiscountTypeDto;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @ValidateIf((o: UpdateDiscountDto) => o.type === DiscountTypeDto.PERCENTAGE)
  @Max(100, { message: 'Percentage value cannot exceed 100.' })
  value?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minOrderAmount?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxDiscountAmount?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  usageLimit?: number;

  @IsOptional()
  @IsNumber()
  @Min(1)
  perCustomerLimit?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startsAt?: Date;

  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endsAt?: Date;

  @IsOptional()
  @IsEnum(DiscountAppliesToDto)
  appliesTo?: DiscountAppliesToDto;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  appliesToIds?: string[];

  @IsOptional()
  @IsObject()
  ruleConfig?: Record<string, unknown>;
}
