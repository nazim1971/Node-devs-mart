import { Transform } from 'class-transformer';
import { IsEmail, IsString, IsNotEmpty, IsOptional, Matches } from 'class-validator';

export class LoginDto {
  @IsEmail({}, { message: 'email must be a valid email address' })
  @Transform(({ value }: { value: string }) => value.toLowerCase().trim())
  email: string;

  @IsString()
  @IsNotEmpty()
  password: string;

  /**
   * Optional tenant subdomain for API/mobile clients that do not use subdomains.
   * If TenantMiddleware already resolved the tenant (via Host header or x-tenant-id),
   * this field is ignored. If neither is present, this field is required.
   */
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/, {
    message: 'subdomain must be a valid subdomain string',
  })
  @Transform(({ value }: { value: string }) => value?.toLowerCase().trim())
  subdomain?: string;
}
