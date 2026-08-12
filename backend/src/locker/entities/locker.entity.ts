import { Controller } from "src/controller/entities/controller.entity";
import { GameSession } from "src/game-session/entities/game-session.entity";
import { DirectionType, LockerStatus } from "src/types";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: 'lockers' })
export class Locker {
    @PrimaryGeneratedColumn({ type: 'int' })
    id: number;
    @Column({ type: 'smallint' })
    code: number;
    @Column({ type: 'boolean', default: true })
    enabled: boolean;
    @Column({ type: 'boolean', default: false })
    full: boolean;
    @Column({ type: 'boolean', default: false })
    opened: boolean;
    @Column({ type: 'enum', enum: DirectionType, nullable: true })
    direction: DirectionType;
    @Column({ name: 'last_open_datetime', type: 'datetime', nullable: true })
    lastOpenDatetime: Date;
    @Column({ name: 'last_close_datetime', type: 'datetime', nullable: true })
    lastCloseDatetime: Date;
    @ManyToOne(() => Controller, (controller) => controller.lockers)
    @JoinColumn({ name: 'controller_id' })
    controller: Controller;
    @OneToMany(() => GameSession, (session) => session.locker)
    gameSessions: GameSession[]
    @Column({ type: 'enum', enum: LockerStatus, default: LockerStatus.FREE })
    status: LockerStatus;
    @Column({ name: 'raw_empty', type: 'int', nullable: true })
    rawEmpty: number;
    @Column({ name: 'raw_minus_one', type: 'int', nullable: true })
    rawMinusOne: number;
    @Column({ name: 'raw_full', type: 'int', nullable: true })
    rawFull: number;
    @Column({ name: 'raw_plus_one', type: 'int', nullable: true })
    rawPlusOne: number;
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
    @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2, onUpdate: 'CURRENT_TIMESTAMP(2)' })
    updatedAt: Date;
    //Optional
    blinkColorCode?: number | null;
}
