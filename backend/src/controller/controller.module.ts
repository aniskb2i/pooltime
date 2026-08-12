import { Module } from '@nestjs/common';
import { ControllerService } from './controller.service';
import { ControllerController } from './controller.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Controller } from './entities/controller.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Controller])],
  controllers: [ControllerController],
  providers: [ControllerService],
  exports: [ControllerService]
})
export class ControllerModule { }
