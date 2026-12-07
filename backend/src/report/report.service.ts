import { BadRequestException, Injectable } from '@nestjs/common';
import { CreateReportDto } from './dto/create-report.dto';
import { SystemStatus } from 'src/types';
import { UpdateReportDto } from './dto/update-report.dto';
import { EntityManager } from 'typeorm';
import moment from 'moment';
import { GameSessionService } from 'src/game-session/game-session.service';
import { fillMissingMonths } from 'src/utils';

/**
 * Les trois montants d'un rapport, toujours ensemble (conformité caisse, 07/12/2026) :
 *  - `totalBrut`  : ce que les clients ont PAYÉ — c'est le chiffre d'affaires, TTC ;
 *  - `stripeFees` : la commission prélevée par Stripe (une charge de l'exploitant) ;
 *  - `totalNet`   : ce qui reste après commission.
 * Les frais sont calculés comme `payé − net` : l'égalité brut − frais = net tient ligne par ligne,
 * y compris pour les paiements en caisse (frais nuls). Jusqu'ici les totaux additionnaient le net.
 */
const AMOUNTS_SQL = `
      COALESCE(ROUND(SUM(p.amount), 2), 0) AS totalBrut,
      COALESCE(ROUND(SUM(p.amount - p.amount_net), 2), 0) AS stripeFees,
      COALESCE(ROUND(SUM(p.amount_net), 2), 0) AS totalNet`;

/** Totaux d'une période à partir de ses lignes (jours ou mois). Exporté pour les tests. */
export function periodTotals(rows: Array<{ totalBrut?: unknown; stripeFees?: unknown; totalNet?: unknown }>): { gross: number; fees: number; net: number } {
  const sum = (key: 'totalBrut' | 'stripeFees' | 'totalNet'): number =>
    Math.round(rows.reduce((s, r) => s + (Number(r[key]) || 0), 0) * 100) / 100;
  return { gross: sum('totalBrut'), fees: sum('stripeFees'), net: sum('totalNet') };
}

@Injectable()
export class ReportService {

  constructor(
    private readonly entityManager: EntityManager,
    private readonly gameSessionService: GameSessionService
  ) { }

  /**
   * Toutes les valeurs passent en paramètres liés (`?`), jamais dans le texte de la requête :
   * `date`, `start_date` et `end_date` viennent de l'URL et étaient auparavant recopiées telles
   * quelles dans le SQL (injection). Les deux contrôles ci-dessous refusent en plus une valeur
   * mal formée avant d'interroger la base.
   */
  private accountIdOf(accountId: unknown): number {
    const id = Number(accountId);
    if (!Number.isInteger(id) || id <= 0) throw new BadRequestException('Compte invalide');
    return id;
  }

  private dateOf(value: unknown, label: string): string {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !moment(value, 'YYYY-MM-DD', true).isValid()) {
      throw new BadRequestException(`${label} invalide : format attendu AAAA-MM-JJ`);
    }
    return value;
  }

  async getCounters(accountId?: number): Promise<any> {
    const id = accountId ? this.accountIdOf(accountId) : null;
    const query = `
    SELECT
        (SELECT COUNT(*) FROM lockers l
            JOIN controllers c ON c.id = l.controller_id
            JOIN systems s ON s.id = c.system_id
            WHERE s.status <> '${SystemStatus.RETIRED}'${id ? ' AND s.account_id=?' : ''}) as lockersCount,
        (SELECT COALESCE(COUNT(*),0) FROM game_sessions gs ${id ? 'JOIN lockers l ON l.id=gs.locker_id JOIN controllers c ON c.id=l.controller_id JOIN systems s ON c.system_id = s.id WHERE s.account_id=? AND ' : ' WHERE'} DATE(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR))=DATE(DATE_SUB(NOW(), INTERVAL 6 HOUR))) as todaySessionsCount,
        (SELECT COALESCE(COUNT(*),0) FROM game_sessions gs ${id ? 'JOIN lockers l ON l.id=gs.locker_id JOIN controllers c ON c.id=l.controller_id JOIN systems s ON c.system_id = s.id WHERE s.account_id=? AND ' : ' WHERE'} DATE(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR))=DATE(DATE_SUB(NOW(), INTERVAL 6 HOUR)) AND (gs.status='playing' OR gs.status='processing')) as currentSessionsCount,
        (SELECT COALESCE(ROUND(SUM(p.amount),2),0) FROM payments p LEFT JOIN game_sessions gs ON p.game_session_id=gs.id ${id ? 'LEFT JOIN lockers l ON l.id=gs.locker_id LEFT JOIN controllers c ON c.id=l.controller_id LEFT JOIN systems s ON c.system_id = s.id WHERE s.account_id=? AND ' : ' WHERE'} DATE(DATE_SUB(gs.start_datetime, INTERVAL 5 HOUR))=DATE(DATE_SUB(NOW(), INTERVAL 6 HOUR)) AND p.cashable='1') as todayIncome;
    `;
    const rows = await this.entityManager.query(query, id ? [id, id, id, id] : []);
    return [
      { label: 'Casiers', value: rows[0].lockersCount, icon: 'table-cells-large' },
      { label: 'Parties du jour', value: rows[0].todaySessionsCount, icon: 'calendar' },
      { label: 'Parties en cours', value: rows[0].currentSessionsCount, icon: 'gamepad' },
      // Montant PAYÉ PAR LES CLIENTS (chiffre d'affaires), plus le net de commission Stripe (07/12/2026).
      { label: "Chiffre d'affaires du jour", value: `${Number(rows[0].todayIncome).toFixed(2)} €`, icon: 'cash-register' }
    ]
  }

  async getDates(accountId?: number): Promise<any> {
    const query = `
      SELECT DISTINCT(DATE(DATE_SUB(gs.start_datetime, INTERVAL 5 HOUR))) AS date FROM game_sessions gs
      JOIN lockers l ON gs.locker_id=l.id
      JOIN controllers c ON l.controller_id=c.id
      JOIN systems s ON c.system_id = s.id
      WHERE s.account_id=?;
    `;
    const rows = await this.entityManager.query(query, [this.accountIdOf(accountId)]);
    return rows.map((row: any) => moment(row.date).format('yy-MM-DD'));
  }

  async zcaisseByDate(date: string, accountId: number) {
    const PAYMENT_METHODS_QUERY = `
      SELECT 
          payment_method_id,
          pm.label,
          COALESCE(COUNT(gs.id),0) as sessionsCount,
          ${AMOUNTS_SQL},
          COALESCE(ROUND(SUM(p.amount),2),0) AS total_amount
      FROM payments p
      LEFT JOIN payment_methods pm ON pm.id = p.payment_method_id
      LEFT JOIN game_sessions gs ON p.game_session_id = gs.id
      LEFT JOIN lockers l ON gs.locker_id = l.id
      LEFT JOIN controllers c ON c.id = l.controller_id
      LEFT JOIN systems s ON s.id = c.system_id 
      WHERE s.account_id = ? AND p.cashable='1' AND DATE(DATE_SUB(gs.start_datetime, INTERVAL 5 HOUR)) = ?
      GROUP BY 
          payment_method_id;
    `;

    const UNCASHABLE_QUERY = `
      SELECT 
          payment_method_id,
          pm.label,
          COALESCE(COUNT(*),0) AS count
      FROM payments p
      JOIN payment_methods pm ON pm.id = p.payment_method_id
      JOIN game_sessions gs ON p.game_session_id = gs.id
      JOIN lockers l ON gs.locker_id = l.id
      JOIN controllers c ON c.id = l.controller_id
      JOIN systems s ON s.id = c.system_id         
      WHERE 
        s.account_id = ? AND p.cashable='0' AND DATE(DATE_SUB(gs.start_datetime, INTERVAL 5 HOUR)) = ?
      GROUP BY 
          payment_method_id;
    `;

    const TOTAL_QUERY = `
      SELECT ${AMOUNTS_SQL}, COALESCE(COUNT(gs.id),0) as totalSessions
      FROM game_sessions gs
      JOIN payments p ON p.game_session_id = gs.id
      JOIN lockers l ON gs.locker_id = l.id
      JOIN controllers c ON c.id = l.controller_id 
      JOIN systems s ON s.id = c.system_id         
      WHERE 
        s.account_id = ? AND p.cashable='1' AND DATE(DATE_SUB(gs.start_datetime, INTERVAL 5 HOUR)) = ?; 
    `;
    const params = [this.accountIdOf(accountId), this.dateOf(date, 'Date')];
    const paymentsMethodsStats = await this.entityManager.query(PAYMENT_METHODS_QUERY, params);
    const total = await this.entityManager.query(TOTAL_QUERY, params);
    const uncashableCount = await this.entityManager.query(UNCASHABLE_QUERY, params);

    const zcaisse = {
      date: date,
      cashable: paymentsMethodsStats,
      uncashable: uncashableCount,
      totalDaySessions: total[0].totalSessions,
      // Chiffre d'affaires = montant payé par les clients. `totalDayIncome` (lu par les anciens écrans)
      // vaut désormais ce montant, et non plus le net de commission.
      totalDayIncome: total[0].totalBrut,
      totalDayGross: total[0].totalBrut,
      totalDayFees: total[0].stripeFees,
      totalDayNet: total[0].totalNet
    }
    return zcaisse;
  }

  async incomeByDate(startDate: string, endDate: string, accountId: number) {
    /*const QUERY = `
    SELECT 
      DATE(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR)) as date,
      COALESCE(COUNT(gs.id),0) as totalSessions,
      COALESCE(ROUND(SUM(p.amount), 2), 0) as totalBrut,
      COALESCE(ROUND(SUM(p.charge_fee-p.refund_fee), 2), 0) AS stripeFees,
      COALESCE(ROUND(SUM(p.amount_net), 2), 0) as totalNet
    FROM 
        payments p
    LEFT JOIN
      game_sessions gs ON p.game_session_id=gs.id
    LEFT JOIN
      lockers l ON l.id = gs.locker_id
    LEFT JOIN
      controllers c ON c.id = l.controller_id
    LEFT JOIN
      systems s ON s.id = c.system_id
    WHERE 
      s.account_id = ? AND DATE(DATE_SUB(gs.start_datetime, INTERVAL 5 HOUR)) BETWEEN ? AND ?
    GROUP BY 
        date
    ORDER BY
      date ASC;
    `;*/
    const QUERY = `
    SELECT 
      DATE(p.created_at) as date,
      COALESCE(COUNT(gs.id),0) as totalSessions,
      ${AMOUNTS_SQL}
    FROM 
        payments p
    LEFT JOIN
      game_sessions gs ON p.game_session_id=gs.id
    LEFT JOIN
      lockers l ON l.id = gs.locker_id
    LEFT JOIN
      controllers c ON c.id = l.controller_id
    LEFT JOIN
      systems s ON s.id = c.system_id
    WHERE 
      s.account_id = ? AND DATE(p.created_at) BETWEEN ? AND ?
    GROUP BY 
        date
    ORDER BY
      date ASC;
    `;
    const result = await this.entityManager.query(QUERY, [
      this.accountIdOf(accountId),
      this.dateOf(startDate, 'Date de début'),
      this.dateOf(endDate, 'Date de fin'),
    ]);
    const totals = periodTotals(result);
    return {
      // `periodIncome` : chiffre d'affaires de la période (montant payé par les clients), et non plus le net.
      periodIncome: totals.gross,
      periodGross: totals.gross,
      periodFees: totals.fees,
      periodNet: totals.net,
      days: result
    };
  }

  async incomeByMonth(accountId: number, year: number) {
    /*const QUERY = `
      SELECT 
        EXTRACT(YEAR_MONTH FROM DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR)) as yearMonth,
              COALESCE(COUNT(gs.id)) AS totalSessions,
              COALESCE(ROUND(SUM(p.amount), 2), 0) as totalBrut,
              COALESCE(ROUND(SUM(p.charge_fee-p.refund_fee), 2), 0) AS stripeFees,
              COALESCE(ROUND(SUM(p.amount_net), 2), 0) as totalNet
      FROM payments p
      LEFT JOIN game_sessions gs ON p.game_session_id=gs.id
      LEFT JOIN lockers l ON l.id = gs.locker_id
      LEFT JOIN controllers c ON c.id = l.controller_id
      LEFT JOIN systems s ON s.id = c.system_id
      WHERE s.account_id = ? AND YEAR(DATE_SUB(gs.start_datetime, INTERVAL 6 HOUR)) = ?
      GROUP BY yearMonth
      ORDER BY yearMonth ASC;
    `;*/
    const QUERY = `
      SELECT 
        EXTRACT(YEAR_MONTH FROM p.created_at) as yearMonth,
              COALESCE(COUNT(gs.id)) AS totalSessions,
              ${AMOUNTS_SQL}
      FROM payments p
      LEFT JOIN game_sessions gs ON p.game_session_id=gs.id
      LEFT JOIN lockers l ON l.id = gs.locker_id
      LEFT JOIN controllers c ON c.id = l.controller_id
      LEFT JOIN systems s ON s.id = c.system_id
      WHERE s.account_id = ? AND YEAR(p.created_at) = ?
      GROUP BY yearMonth
      ORDER BY yearMonth ASC;
    `;
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new BadRequestException('Année invalide');
    const result = await this.entityManager.query(QUERY, [this.accountIdOf(accountId), year]);
    const data = fillMissingMonths(year, result);
    const totals = periodTotals(data);
    return {
      // `yearTotal` : chiffre d'affaires de l'année (montant payé par les clients), et non plus le net.
      yearTotal: totals.gross.toFixed(2),
      yearGross: totals.gross.toFixed(2),
      yearFees: totals.fees.toFixed(2),
      yearNet: totals.net.toFixed(2),
      months: data
    };
  }

  create(createReportDto: CreateReportDto) {
    return 'This action adds a new report';
  }

  findAll() {
    return `This action returns all report`;
  }

  findOne(id: number) {
    return `This action returns a #${id} report`;
  }

  update(id: number, updateReportDto: UpdateReportDto) {
    return `This action updates a #${id} report`;
  }

  remove(id: number) {
    return `This action removes a #${id} report`;
  }
}
