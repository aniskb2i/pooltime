import { Controller, Get, Query, Req } from '@nestjs/common';
import { ReportService } from './report.service';
import { UserService } from 'src/user/user.service';
import { Roles } from 'src/auth/roles.decorator';
import { GameSessionService } from 'src/game-session/game-session.service';
import { UserRole } from 'src/types';

@Controller('reports')
export class ReportController {
  constructor(
    private readonly reportService: ReportService,
    private readonly userService: UserService,
    private readonly sessionService: GameSessionService
  ) { }

  @Get('dates')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async getDates(@Req() req) {
    try {
      return await this.reportService.getDates(req.user.accountId);
    } catch (error) {
      console.log("Erreur getDates", error.message);
      return { error: true, message: error.message };
    }
  }

  @Get('zcaisse/date')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async generateZcaisse(@Req() req, @Query('date') date: string) {
    try {
      return await this.reportService.zcaisseByDate(date, req.user.accountId);
    } catch (error) {
      console.log("Erreur zcaisse", error.message);
      return { error: true, message: error.message };
    }
  }

  @Get('income/daily')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async generateDailyIncome(@Req() req, @Query('start_date') startDate: string, @Query('end_date') endDate: string) {
    try {
      return await this.reportService.incomeByDate(startDate, endDate, req.user.accountId);
    } catch (error) {
      console.log("Erreur daily income", error.message);
      return { error: true, message: error.message };
    }
  }

  @Get('income/monthly')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async generateMonthlyIncomeByYear(@Req() req, @Query('year') year: string) {
    try {
      return await this.reportService.incomeByMonth(req.user.accountId, +year);
    } catch (error) {
      console.log("Erreur monthly income", error.message);
      return { error: true, message: error.message };
    }
  }

  @Get('counters')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN', 'SUPERVISOR'])
  async getCounters(@Req() request, @Query('req') req: string): Promise<any> {
    const authUser = await this.userService.findOne(request.user.sub);
    if (authUser.role === 'SUPER_ADMIN') {
      return await this.reportService.getCounters();
    } else if (authUser.role === UserRole.ACCOUNT_ADMIN) {
      const counters = await this.reportService.getCounters(request.user.accountId);
      return counters;
    } else if (authUser.role === 'SUPERVISOR') {
      const counters: any[] = await this.reportService.getCounters(request.user.accountId);
      counters.splice(counters.length - 1, 1);
      return counters;
    }
  }

  @Get('statistics')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async getStatistics(@Req() request, @Query('req') req: string): Promise<any> {
    const authUser = await this.userService.findOne(request.user.sub);
    switch (req) {
      case "sessions_by_locker":
        return await this.sessionService.getSessionsByLockerStats(request.user.accountId);
      case "durations_by_locker":
      //return getDurationsByLocker();
      case "occupancy_rate":
      //return getOccupancyRate();
      case "daily_income":
      //return getDailyIncome();
      case "top_customers":
      //return getTopCustomers();
      default:
        return { error: true, message: 'Invalid request' };
    }
  }
}
