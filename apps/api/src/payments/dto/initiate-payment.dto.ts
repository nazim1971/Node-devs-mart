import { IsIn, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class InitiatePaymentDto {
  @IsString()
  @IsIn(['STRIPE', 'SSLCOMMERZ'], {
    message: 'gateway must be one of: STRIPE, SSLCOMMERZ',
  })
  gateway: 'STRIPE' | 'SSLCOMMERZ';

  /**
   * Required for SSLCommerz — the URL to redirect the customer to after a
   * successful payment on the hosted payment page.
   * Not required for Stripe (frontend handles post-payment redirect).
   */
  @IsOptional()
  @IsUrl({ require_tld: false }) // allow localhost in development
  @MaxLength(500)
  successUrl?: string;

  /**
   * Required for SSLCommerz — the URL to redirect the customer to on failure.
   */
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  failUrl?: string;

  /**
   * Required for SSLCommerz — the URL to redirect the customer to on cancellation.
   */
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  cancelUrl?: string;
}
