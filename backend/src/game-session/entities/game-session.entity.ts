import { Card } from "src/card/entities/card.entity";
import { Locker } from "src/locker/entities/locker.entity";
import { Log } from "src/log/entities/log.entity";
import { Payment } from "src/payment/entities/payment.entity";
import { SessionStatus } from "src/types";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: 'game_sessions' })
export class GameSession {
    @PrimaryGeneratedColumn({ type: 'int' })
    id: number;
    @ManyToOne(() => Locker, (locker) => locker.gameSessions)
    @JoinColumn({ name: 'locker_id' })
    locker: Locker;
    @ManyToOne(() => Card, (card) => card.gameSessions, { nullable: true })
    @JoinColumn({ name: 'card_id' })
    card: Card;
    @Column({ type: 'varchar', length: 45, nullable: true })
    fingerprint: string;
    @Column({ name: 'stripe_payment_intent_id', type: 'varchar', length: 45, nullable: true })
    stripePaymentIntentId: string;
    @Column({ name: 'reserved_amount', type: 'float', nullable: true })
    reservedAmount: number;
    @Column({ name: 'start_datetime', type: 'datetime', nullable: true })
    startDatetime: Date;
    @Column({ name: 'end_datetime', type: 'datetime', nullable: true })
    endDatetime: Date;
    @Column({ type: 'smallint', nullable: true })
    duration: number;
    @Column({ name: 'amount', type: 'float', nullable: true })
    amount: number;
    @Column({ name: 'closing_mode', type: 'varchar', length: 25, nullable: true })
    closingMode: string;
    @Column({ type: 'enum', enum: SessionStatus, default: SessionStatus.PLAYING })
    status: SessionStatus;
    @OneToMany(() => Log, (log) => log.gameSession, { nullable: true })
    logs: Log[];
    @OneToMany(() => Payment, (payment) => payment.gameSession)
    payments: Payment[];
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
    @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2, onUpdate: 'CURRENT_TIMESTAMP(2)' })
    updatedAt: Date;
}
