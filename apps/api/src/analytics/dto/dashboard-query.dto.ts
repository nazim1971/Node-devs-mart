import { Type } from 'class-transformer';
import { IsDateString, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

export class DashboardQueryDto {
  /**
   * Granularity for the revenue chart.
   * @default 'daily'
   */
  @IsOptional()
  @IsEnum(['daily', 'weekly', 'monthly'])
  period?: 'daily' | 'weekly' | 'monthly' = 'daily';

  /**
   * Inclusive start date, ISO 8601 (e.g. '2025-01-01').
   * Defaults to 30 days ago when absent.
   */
  @IsOptional()
  @IsDateString()
  from?: string;

  /**
   * Exclusive end date, ISO 8601 (e.g. '2025-04-01').
   * Defaults to tomorrow (UTC) when absent so today is included.
   */
  @IsOptional()
  @IsDateString()
  to?: string;

  /** How many top products to return. @default 10 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  topProductsLimit?: number = 10;

  /** How many recent orders to return. @default 10 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  recentOrdersLimit?: number = 10;

  /** Stock quantity at or below which a product is flagged. @default 10 */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10_000)
  lowStockThreshold?: number = 10;
}
