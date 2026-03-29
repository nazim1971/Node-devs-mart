import { IsDateString, IsOptional } from 'class-validator';

export class RevenueQueryDto {
  /** ISO 8601 date-time string — start of the reporting window (inclusive). */
  @IsOptional()
  @IsDateString()
  from?: string;

  /** ISO 8601 date-time string — end of the reporting window (inclusive). */
  @IsOptional()
  @IsDateString()
  to?: string;
}
