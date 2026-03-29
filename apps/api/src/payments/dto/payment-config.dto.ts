import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateGatewayConfigDto {
  @IsBoolean()
  enabled: boolean;
}

export class UpdateStripeConfigDto extends UpdateGatewayConfigDto {
  @IsString()
  @MinLength(10)
  @MaxLength(200)
  secretKey: string;

  @IsString()
  @MinLength(10)
  @MaxLength(200)
  publishableKey: string;

  @IsString()
  @MinLength(10)
  @MaxLength(200)
  webhookSecret: string;
}

export class UpdateSslCommerzConfigDto extends UpdateGatewayConfigDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  storeId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  storePassword: string;

  @IsOptional()
  @IsBoolean()
  isSandbox?: boolean;
}

export class RefundDto {
  /**
   * Amount to refund in major currency units.
   * Omit to refund the full order amount.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
