import { forwardRef, Module } from '@nestjs/common';
import { StripeService } from './stripe.service';
import { StripeController } from './stripe.controller';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LockerModule } from 'src/locker/locker.module';
import { GameSessionModule } from 'src/game-session/game-session.module';
import { CardModule } from 'src/card/card.module';
import { PaymentModule } from 'src/payment/payment.module';
import { PaymentMethodModule } from 'src/payment-method/payment-method.module';
import { ImageService } from 'src/image.service';
import { AccountModule } from 'src/account/account.module';
import { SystemModule } from 'src/system/system.module';
import { MqttModule } from 'src/mqtt/mqtt.module';

@Module({
  imports: [
    ConfigModule.forRoot(),
    // Pas de forwardRef: le transport n'importe aucun module métier, la dépendance ne va que
    // dans un sens.
    MqttModule,
    AccountModule,
    forwardRef(() => SystemModule),
    LockerModule,
    GameSessionModule,
    CardModule,
    PaymentMethodModule,
    forwardRef(() => PaymentModule)
  ],
  controllers: [StripeController],
  providers: [
    StripeService,
    {
      provide: 'STRIPE_SECRET_KEY',
      useFactory: async (configService: ConfigService) =>
        configService.get('STRIPE_SECRET_KEY'),
      inject: [ConfigService]
    },
    ImageService
  ],
  exports: [StripeService]
})
export class StripeModule { }
