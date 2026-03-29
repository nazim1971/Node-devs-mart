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

export enum DiscountTypeDto {
  PERCENTAGE = 'PERCENTAGE',
  FIXED_AMOUNT = 'FIXED_AMOUNT',
  FREE_SHIPPING = 'FREE_SHIPPING',
  BXGY = 'BXGY',
}

export enum DiscountAppliesToDto {
  ORDER = 'ORDER',
  PRODUCT = 'PRODUCT',
  CATEGORY = 'CATEGORY',
}

export class CreateDiscountDto {
  /**
   * Coupon code (uppercase, trimmed).
   * Leave blank to create an automatic discount (no code required at checkout).
   */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase().trim() : undefined))
  code?: string;

  @IsEnum(DiscountTypeDto)
  type: DiscountTypeDto;

  /**
   * Percentage (0–100) for PERCENTAGE type, or monetary amount for FIXED_AMOUNT.
   * For FREE_SHIPPING and BXGY this is 0.
   */
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @ValidateIf((o: CreateDiscountDto) => o.type === DiscountTypeDto.PERCENTAGE)
  @Max(100, { message: 'Percentage value cannot exceed 100.' })
  value: number;

  /** Minimum cart subtotal required before this discount applies. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minOrderAmount?: number;

  /** Hard cap on discount amount for PERCENTAGE discounts (e.g. max $20 off). */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxDiscountAmount?: number;

  /** Total number of times this discount can be redeemed across all customers. */
  @IsOptional()
  @IsNumber()
  @Min(1)
  usageLimit?: number;

  /** Maximum redemptions per individual customer. */
  @IsOptional()
  @IsNumber()
  @Min(1)
  perCustomerLimit?: number;

  @IsBoolean()
  isActive: boolean;

  /** ISO-8601 datetime when this discount becomes available. */
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  startsAt?: Date;

  /** ISO-8601 datetime when this discount expires. */
  @IsOptional()
  @IsDate()
  @Type(() => Date)
  endsAt?: Date;

  @IsEnum(DiscountAppliesToDto)
  appliesTo: DiscountAppliesToDto;

  /**
   * Product or category UUIDs this discount targets.
   * Empty array = applies to all (whole order).
   */
  @IsArray()
  @IsUUID('4', { each: true })
  appliesToIds: string[];

  /**
   * Type-specific config object.
   * For BXGY: { "buy_quantity": 2, "get_quantity": 1 }
   * For other types pass {}
   */
  @IsObject()
  ruleConfig: Record<string, unknown>;
}
