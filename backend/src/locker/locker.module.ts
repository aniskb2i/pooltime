import { Module } from '@nestjs/common';
import { LockerService } from './locker.service';
import { LockerController } from './locker.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Locker } from './entities/locker.entity';
import { SystemModule } from 'src/system/system.module';
import { ControllerModule } from 'src/controller/controller.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Locker]), SystemModule, ControllerModule],
  controllers: [LockerController],
  providers: [LockerService],
  exports: [LockerService],
})
export class LockerModule { }
