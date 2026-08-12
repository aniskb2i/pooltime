import { forwardRef, Module } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { PaymentController } from './payment.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from './entities/payment.entity';
import { GameSessionModule } from 'src/game-session/game-session.module';
import { PaymentMethodModule } from 'src/payment-method/payment-method.module';
import { CardModule } from 'src/card/card.module';
import { LockerModule } from 'src/locker/locker.module';
import { StripeModule } from 'src/stripe/stripe.module';
import { SystemModule } from 'src/system/system.module';

@Module({
  imports: [TypeOrmModule.forFeature([Payment]), GameSessionModule, SystemModule, PaymentMethodModule, LockerModule, CardModule, forwardRef(() => StripeModule)],
  controllers: [PaymentController],
  providers: [PaymentService],
  exports: [PaymentService]
})
export class PaymentModule { }
