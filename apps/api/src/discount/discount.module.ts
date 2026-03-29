import { Module } from '@nestjs/common';

import { CartModule } from '../cart/cart.module';

import { DiscountController } from './discount.controller';
import { DiscountService } from './discount.service';

@Module({
  imports: [
    CartModule, // CartService for reading cart inside validateCoupon()
  ],
  controllers: [DiscountController],
  providers: [DiscountService],
  exports: [DiscountService], // OrdersModule needs this
})
export class DiscountModule {}
