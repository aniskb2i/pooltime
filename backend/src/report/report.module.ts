import { Module } from '@nestjs/common';
import { ReportService } from './report.service';
import { ReportController } from './report.controller';
import { UserModule } from 'src/user/user.module';
import { GameSessionModule } from 'src/game-session/game-session.module';

@Module({
  imports: [UserModule, GameSessionModule],
  controllers: [ReportController],
  providers: [ReportService],
  exports: [ReportService]
})
export class ReportModule { }
