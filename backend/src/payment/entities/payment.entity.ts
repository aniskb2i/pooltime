import { GameSession } from "src/game-session/entities/game-session.entity";
import { PaymentMethod } from "src/payment-method/entities/payment-method.entity";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";

@Entity({ name: 'payments' })
export class Payment {
    @PrimaryGeneratedColumn({ type: 'int' })
    id: number;
    @Column({ name: 'charge_amount', type: 'float', default: 0 })
    chargeAmount: number;
    @Column({ name: 'charge_fee', type: 'float', default: 0 })
    chargeFee: number;
    @Column({ name: 'charge_net', type: 'float', default: 0 })
    chargeNet: number;
    @Column({ name: 'refund_amount', type: 'float', default: 0 })
    refundAmount: number;
    @Column({ name: 'refund_fee', type: 'float', default: 0 })
    refundFee: number;
    @Column({ name: 'refund_net', type: 'float', default: 0 })
    refundNet: number;
    @Column({ type: 'float' })
    amount: number;
    @Column({ name: 'amount_net', type: 'float' })
    amountNet: number;
    @Column({ type: 'boolean' })
    cashable: boolean;
    @ManyToOne(() => GameSession, (session) => session.payments)
    @JoinColumn({ name: 'game_session_id' })
    gameSession: GameSession;
    @ManyToOne(() => PaymentMethod, (pm) => pm.payments)
    @JoinColumn({ name: 'payment_method_id' })
    paymentMethod: PaymentMethod;
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
}
