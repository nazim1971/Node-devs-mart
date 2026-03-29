import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class ShippingAddressDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  addressLine1: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine2?: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  state: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode: string;

  @IsString()
  @Length(2, 2, { message: 'Country must be a 2-letter ISO code (e.g. US)' })
  country: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  phone?: string;
}

export class CheckoutDto {
  @ValidateNested()
  @Type(() => ShippingAddressDto)
  shipping: ShippingAddressDto;

  /**
   * Shipping method selected in Step 3 of checkout.
   * For now: 'standard' ($5) | 'express' ($15) — real rates added in Step 12.
   */
  @IsString()
  @IsNotEmpty()
  shippingMethod: string;

  /**
   * Optional coupon code — validated but not applied until Step 14 (Discounts).
   */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  couponCode?: string;

  /**
   * Optional order notes from the customer.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;

  // ── Guest-only fields ─────────────────────────────────────────────────────────

  /**
   * Required for guest checkout (no JWT). Used to create a guest customer record
   * so the order has a customer_id FK and confirmation email can be sent.
   */
  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase().trim() : value,
  )
  guestEmail?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  guestFirstName?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  guestLastName?: string;

  /** For guest checkout: the guest cart UUID (also sent via x-cart-id header) */
  @IsOptional()
  @IsString()
  guestCartId?: string;
}
