import { Type } from 'class-transformer';
import {
  IsEmail,
  IsHexColor,
  IsIn,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  MaxLength,
  Matches,
  ValidateNested,
} from 'class-validator';

export class ThemeSettingsDto {
  @IsOptional()
  @IsHexColor()
  primaryColor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  font?: string;

  @IsOptional()
  @IsIn(['wide', 'boxed'])
  layoutMode?: 'wide' | 'boxed';
}

export class SocialLinksDto {
  @IsOptional()
  @IsUrl()
  facebook?: string;

  @IsOptional()
  @IsUrl()
  instagram?: string;

  @IsOptional()
  @IsUrl()
  twitter?: string;

  @IsOptional()
  @IsUrl()
  youtube?: string;

  @IsOptional()
  @IsUrl()
  tiktok?: string;
}

export class UpdateStoreSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  timezone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  language?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine1?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  addressLine2?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @Length(2, 2)
  country?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => SocialLinksDto)
  socialLinks?: SocialLinksDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => ThemeSettingsDto)
  themeSettings?: ThemeSettingsDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => AnalyticsSettingsDto)
  analyticsSettings?: AnalyticsSettingsDto;
}

export class AnalyticsSettingsDto {
  /**
   * Google Analytics 4 Measurement ID.
   * Format: G- followed by alphanumeric characters.
   */
  @IsOptional()
  @IsString()
  @Matches(/^G-[A-Z0-9]{4,20}$/i, {
    message: 'ga4Id must be a valid GA4 Measurement ID (e.g. G-XXXXXXXXXX)',
  })
  ga4Id?: string;

  /**
   * Facebook Pixel ID — a numeric string.
   */
  @IsOptional()
  @IsString()
  @Matches(/^\d{1,20}$/, { message: 'fbPixelId must be a numeric Pixel ID' })
  fbPixelId?: string;
}
