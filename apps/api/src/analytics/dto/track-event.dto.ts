import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class TrackEventDto {
  @IsEnum(['pageview', 'add_to_cart', 'checkout_started', 'order_completed'])
  eventType!: 'pageview' | 'add_to_cart' | 'checkout_started' | 'order_completed';

  @IsOptional()
  @IsEnum(['product', 'category', 'homepage', 'search'])
  entityType?: 'product' | 'category' | 'homepage' | 'search';

  /**
   * UUID of the product or category being viewed/added.
   * Omit for homepage and search pageviews.
   */
  @IsOptional()
  @IsUUID()
  entityId?: string;

  /**
   * Logged-in customer UUID. Omit for guests or unauthenticated events.
   */
  @IsOptional()
  @IsUUID()
  customerId?: string;

  /**
   * Browser session identifier (e.g. a UUID stored in sessionStorage).
   * Used to stitch events in the funnel.
   */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  sessionId?: string;

  /**
   * Order total (only meaningful for order_completed events).
   */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(999_999_999)
  revenue?: number;
}
