import { IsEnum } from 'class-validator';

import { TenantPlan } from '@mart/types';

export class UpdateTenantPlanDto {
  @IsEnum(TenantPlan)
  plan: TenantPlan;
}
