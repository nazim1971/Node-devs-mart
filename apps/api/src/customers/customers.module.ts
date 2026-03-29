import { Module } from '@nestjs/common';

import { CustomersController } from './customers.controller';
import { CustomersService } from './customers.service';
import { CustomerJwtGuard } from './guards/customer-jwt.guard';
import { CustomerOptionalJwtGuard } from './guards/customer-optional-jwt.guard';

@Module({
  controllers: [CustomersController],
  providers: [CustomersService, CustomerJwtGuard, CustomerOptionalJwtGuard],
  exports: [CustomersService, CustomerJwtGuard, CustomerOptionalJwtGuard],
})
export class CustomersModule {}
