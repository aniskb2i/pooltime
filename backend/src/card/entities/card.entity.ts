import { System } from "src/system/entities/system.entity";
import { GameSession } from "src/game-session/entities/game-session.entity";
import { CardStatus } from "src/types";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";

@Entity({ name: 'cards' })
export class Card {
    @PrimaryGeneratedColumn({ type: 'int' })
    id: number;
    @Column({ type: 'varchar', length: 45 })
    code: string;
    @Column({ type: 'enum', enum: CardStatus, default: CardStatus.AVAILABLE })
    status: CardStatus;
    @OneToMany(() => GameSession, (session) => session.card)
    gameSessions: GameSession[];
    @ManyToOne(() => System, (s) => s.cards)
    @JoinColumn({ name: 'system_id' })
    system: System;
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
}
