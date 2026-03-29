import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

import { TenantStatus } from '@mart/types';

export class UpdateTenantStatusDto {
  @IsEnum(TenantStatus)
  status: TenantStatus;

  /** Optional human-readable reason (shown in logs / emails). */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
