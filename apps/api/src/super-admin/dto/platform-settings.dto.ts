import { IsEmail, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class UpdatePlatformSettingsDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsEmail()
  supportEmail?: string;

  /**
   * Platform commission rate (%). Applied to each tenant's total revenue.
   * 0–100 range. Store as a decimal in the Platform.settings JSON.
   */
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  commissionRate?: number;
}
