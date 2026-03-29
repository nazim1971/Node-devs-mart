import { Module } from '@nestjs/common';

import { CartModule } from '../cart/cart.module';
import { CustomersModule } from '../customers/customers.module';
import { DiscountModule } from '../discount/discount.module';

import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

@Module({
  imports: [
    CartModule, // CartService for reading + clearing carts at checkout
    CustomersModule, // CustomersService for guest customer creation + JWT guards
    DiscountModule, // DiscountService for coupon validation + automatic discounts
  ],
  controllers: [OrdersController],
  providers: [OrdersService],
})
export class OrdersModule {}
