import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class ValidateCouponDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  couponCode: string;

  /**
   * Guest cart ID (x-cart-id header value) — required for unauthenticated validation.
   */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  cartId?: string;
}
