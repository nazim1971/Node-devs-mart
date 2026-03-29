import { Module } from '@nestjs/common';

import { QueueModule } from '../queue/queue.module';

import { PaymentGatewayFactory } from './gateways/payment-gateway.factory';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

/**
 * PaymentsModule wires together:
 *  - PaymentGatewayFactory — builds Stripe / SSLCommerz gateway instances
 *  - PaymentsService       — business logic (initiate, webhook, refund)
 *  - PaymentsController    — HTTP endpoints
 *  - QueueModule           — BullMQ post-payment queue
 *
 * PrismaModule and RedisModule are @Global() so they don't need importing.
 */
@Module({
  imports: [
    QueueModule, // provides BullMQ queue + PostPaymentProcessor
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentGatewayFactory],
})
export class PaymentsModule {}
