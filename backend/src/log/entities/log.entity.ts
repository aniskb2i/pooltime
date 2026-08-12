import { GameSession } from "src/game-session/entities/game-session.entity";
import { LogType } from "src/types";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";

@Entity({ name: 'logs' })
export class Log {
    @PrimaryGeneratedColumn({ type: 'int' })
    id: number;
    @Column({ type: 'enum', enum: LogType, default: LogType.ERROR })
    type: LogType;
    @Column({ type: 'text' })
    description: string;
    @ManyToOne(() => GameSession, (session) => session.logs)
    @JoinColumn({ name: 'game_session_id' })
    gameSession: GameSession;
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
}
