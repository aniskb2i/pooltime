import { Payment } from "src/payment/entities/payment.entity";
import { PaymentMethodType } from "src/types";
import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { boolean } from "yup";

@Entity({ name: 'payment_methods' })
export class PaymentMethod {
    @PrimaryGeneratedColumn({ type: 'int' })
    id: number;
    @Column({ type: 'varchar', length: 45 })
    label: string;
    @Column({ type: 'varchar', length: 255, nullable: true })
    description: string;
    @Column({ type: 'enum', enum: PaymentMethodType, default: PaymentMethodType.UNCAPPED })
    type: string;
    @Column({ name: 'time_value', type: 'smallint', nullable: true })
    timeValue: number;
    @Column({ name: 'amount_value', type: 'smallint', nullable: true })
    amountValue: number;
    @Column({ type: 'boolean', default: true })
    cashable: boolean;
    @Column({ type: 'varchar', length: 45 })
    icon: string;
    @Column({ type: 'smallint' })
    order: string;
    @Column({ type: 'boolean', default: true })
    visible: boolean;
    @OneToMany(() => Payment, (payment) => payment.paymentMethod)
    payments: Payment[];
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
    @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2, onUpdate: 'CURRENT_TIMESTAMP(2)' })
    updatedAt: Date;
}
