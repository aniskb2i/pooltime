import { Module } from '@nestjs/common';
import { GameSessionService } from './game-session.service';
import { GameSessionController } from './game-session.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GameSession } from './entities/game-session.entity';
import { UserModule } from 'src/user/user.module';

@Module({
  imports: [TypeOrmModule.forFeature([GameSession]), UserModule],
  controllers: [GameSessionController],
  providers: [GameSessionService],
  exports: [GameSessionService]
})
export class GameSessionModule { }
