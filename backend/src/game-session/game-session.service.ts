import { Injectable } from '@nestjs/common';
import { CreateGameSessionDto } from './dto/create-game-session.dto';
import { UpdateGameSessionDto } from './dto/update-game-session.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { GameSession } from './entities/game-session.entity';
import { EntityManager, FindOptionsWhere, Like, Repository } from 'typeorm';
import { SessionStatus, SystemStatus } from 'src/types';
import moment from 'moment';

@Injectable()
export class GameSessionService {

  constructor(
    @InjectRepository(GameSession) private sessionRepository: Repository<GameSession>,
    private readonly entityManager: EntityManager
  ) { }

  async create(createGameSessionDto: CreateGameSessionDto): Promise<GameSession> {
    return await this.sessionRepository.save(createGameSessionDto);
  }

  async findAll() {
    return await this.sessionRepository.find({ relations: ['locker', 'card', 'payments', 'payments.paymentMethod'], order: { createdAt: 'DESC' } });
  }

  async findByAccount(accountId: number) {
    return await this.sessionRepository.find({ where: { locker: { controller: { system: { account: { id: accountId } } } } }, relations: ['locker', 'card', 'payments', 'payments.paymentMethod'], order: { createdAt: 'DESC' } });
  }

  /**
   * Une page de l'historique, la plus récente en premier.
   * accountId à null = tous les comptes (super administrateur). Le filtre est posé explicitement:
   * TypeORM ignore une condition dont la valeur est undefined, ce qui renverrait tous les comptes.
   */
  async findPage(accountId: number | null, page: number, rows: number, paymentIntent?: string) {
    const where: FindOptionsWhere<GameSession> = {};
    if (accountId !== null) {
      where.locker = { controller: { system: { account: { id: accountId } } } };
    }
    if (paymentIntent) {
      where.stripePaymentIntentId = Like(`%${paymentIntent}%`);
    }
    const [data, total] = await this.sessionRepository.findAndCount({
      where,
      relations: ['locker', 'card', 'payments', 'payments.paymentMethod'],
      //id en second critère: l'ordre reste stable d'une page à l'autre si deux sessions ont le même horodatage
      order: { createdAt: 'DESC', id: 'DESC' },
      skip: page * rows,
      take: rows
    });
    return { data, total };
  }

  async findCurrentSessionsBySystem(systemId: number) {
    return await this.sessionRepository
      .createQueryBuilder('session')
      .leftJoinAndSelect('session.card', 'card')
      .leftJoinAndSelect('session.locker', 'locker')
      .leftJoin('locker.controller', 'controller')
      .leftJoin('controller.system', 'system')
      .where('system.id = :id', { id: systemId })
      .andWhere('session.status IN (:...statuses)', { statuses: [SessionStatus.PLAYING, SessionStatus.PROCESSING, SessionStatus.PENDING] })
      .getMany();
  }

  async findOne(id: number) {
    return await this.sessionRepository.findOne({
      where: { id: id },
      relations: ['locker', 'card', 'locker.controller.system', 'locker.controller.system.account'],
      select: {
        locker: {
          id: true, code: true, opened: true, status: true, full: true, lastOpenDatetime: true, lastCloseDatetime: true, rawEmpty: true, rawFull: true, rawMinusOne: true, rawPlusOne: true, controller: {
            id: true,
            system: {
              id: true,
              account: {
                id: true
              }
            }
          }
        }
      }
    });
  }

  async findOneByPaymentIntentId(paymentIntentId: string): Promise<GameSession> {
    return this.sessionRepository.findOne({ where: { stripePaymentIntentId: paymentIntentId } });
  }

  async findPendingSessionByFingerPrint(fingerPrint: string): Promise<GameSession> {
    return this.sessionRepository.findOne({ where: { fingerprint: fingerPrint, status: SessionStatus.PLAYING }, relations: ['locker'] });
  }

  async findPendingSessionByLocker(lockerId: number): Promise<GameSession> {
    return this.sessionRepository.findOne({ where: { locker: { id: lockerId }, status: SessionStatus.PLAYING } });
  }

  async findPendingSessionByCard(cardId: number): Promise<GameSession> {
    return this.sessionRepository.findOne({ where: { card: { id: cardId }, status: SessionStatus.PLAYING }, relations: ['locker', 'card'] });
  }

  async findPendingSessionByRfid(rfid: string): Promise<GameSession> {
    return this.sessionRepository.findOne({ where: { card: { code: rfid }, status: SessionStatus.PLAYING }, relations: ['locker', 'card'] });
  }

  async update(id: number, updateGameSessionDto: UpdateGameSessionDto) {
    return await this.sessionRepository.update(id, updateGameSessionDto);
  }

  async remove(id: number) {
    return await this.sessionRepository.delete(id);
  }

  async getGameSessionsByDate(date: string): Promise<GameSession[]> {
    const startOfDay = new Date(date);
    startOfDay.setHours(6, 0, 0, 0);
    const endOfDay = new Date(startOfDay);
    endOfDay.setDate(endOfDay.getDate() + 1);
    console.log(`Date: ${startOfDay.toLocaleString()} ==> ${endOfDay.toLocaleString()}`);
    return await this.sessionRepository.createQueryBuilder('gs')
      .where('gs.startDatetime > :startOfDay', { startOfDay: moment(startOfDay).format('yyyy-MM-DD HH:mm:ss') })
      .andWhere('gs.startDatetime < :endOfDay', { endOfDay: moment(endOfDay).format('yyyy-MM-DD HH:mm:ss') })
      .getMany();
  }

  async getSessionsByLockerStats(accountId: number) {
    const query = `
      SELECT 
        l.id AS lockerId,
        l.code as code,
        COUNT(gs.locker_id) AS sessionsCount
      FROM lockers l
      LEFT JOIN game_sessions gs ON l.id = gs.locker_id
      LEFT JOIN controllers c ON c.id = l.controller_id
      LEFT JOIN systems s ON s.id = c.system_id
      WHERE s.account_id = ${accountId} AND s.status <> '${SystemStatus.RETIRED}'
      GROUP BY lockerId
      ORDER BY l.id;
    `;
    const rows = await this.entityManager.query(query);
    return {
      labels: rows.map((row: any) => row.code),
      data: rows.map((row: any) => parseInt(row.sessionsCount))
    }
  }

  async getDailyOccupancyRateByLocker() {
    const query = `
      WITH locker_times AS (
              SELECT 
                  gs.duration AS duree_minutes,  -- Extraire minutes
                  DATE(created_at) AS day
              FROM game_sessions gs
              WHERE YEARWEEK(created_at, 1) = YEARWEEK(CURDATE(), 1)  -- Limiter aux enregistrements de la semaine courante
          ),
          current_week AS (
              -- Générer tous les jours de la semaine courante (du lundi au dimanche)
              SELECT CURDATE() - INTERVAL (WEEKDAY(CURDATE()) - i) DAY AS day
              FROM (SELECT 0 AS i UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6) AS days
          )
          SELECT 
              current_week.day, 
              IFNULL(SUM(locker_times.duree_minutes), 0) AS total_duree_minutes
          FROM current_week
          LEFT JOIN locker_times ON locker_times.day = current_week.day
          GROUP BY current_week.day
          ORDER BY current_week.day;
    `;
  }
}
