import { forwardRef, Module } from '@nestjs/common';
import { SystemService } from './system.service';
import { SystemController } from './system.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { System } from './entities/system.entity';
import { GameSessionModule } from 'src/game-session/game-session.module';
import { StripeModule } from 'src/stripe/stripe.module';
import { AccountModule } from 'src/account/account.module';
import { ControllerModule } from 'src/controller/controller.module';

@Module({
  imports: [TypeOrmModule.forFeature([System]), GameSessionModule, AccountModule, ControllerModule, forwardRef(() => StripeModule)],
  controllers: [SystemController],
  providers: [SystemService],
  exports: [SystemService]
})
export class SystemModule { }
