import { Transform } from 'class-transformer';
import { IsEmail, IsString, MinLength, MaxLength, Matches, IsNotEmpty } from 'class-validator';

export class RegisterDto {
  @IsEmail({}, { message: 'email must be a valid email address' })
  @Transform(({ value }: { value: string }) => value.toLowerCase().trim())
  email: string;

  @IsString()
  @MinLength(8, { message: 'password must be at least 8 characters' })
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message:
      'password must contain at least one uppercase letter, one lowercase letter, and one number',
  })
  password: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  firstName: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(64)
  @Transform(({ value }: { value: string }) => value.trim())
  lastName: string;

  /** The display name for the merchant's store */
  @IsString()
  @IsNotEmpty()
  @MinLength(2, { message: 'store name must be at least 2 characters' })
  @MaxLength(128)
  @Transform(({ value }: { value: string }) => value.trim())
  storeName: string;

  /**
   * The unique subdomain for the store (e.g. "acme" → acme.myplatform.com).
   * Only lowercase letters, numbers, and hyphens. Cannot start/end with a hyphen.
   */
  @IsString()
  @Matches(/^[a-z0-9]([a-z0-9-]{1,61}[a-z0-9])?$/, {
    message:
      'subdomain may only contain lowercase letters, numbers, and hyphens, ' +
      'and must not start or end with a hyphen (3–63 characters)',
  })
  @Transform(({ value }: { value: string }) => value.toLowerCase().trim())
  subdomain: string;
}
