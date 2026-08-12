import { System } from "src/system/entities/system.entity";
import { User } from "src/user/entities/user.entity";
import { Column, CreateDateColumn, Entity, OneToMany, OneToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: 'accounts' })
export class Account {
    @PrimaryGeneratedColumn({ type: "int" })
    id: number;
    @Column({ name: 'company_name', type: "varchar", length: 255 })
    companyName: string;
    @Column({ type: "varchar", length: 255, nullable: true, unique: true })
    address: string;
    @Column({ type: "varchar", length: 25, nullable: true })
    telephone: string;
    @Column({ type: "varchar", length: 75, nullable: true })
    email: string;
    @Column({ type: "varchar", length: 255, nullable: true })
    logo: string;
    @Column({ name: 'stripe_secret_key', type: 'varchar', length: 255, nullable: true, unique: true })
    stripeSecretKey: string;
    @OneToMany(() => System, (e) => e.account)
    systems: System[];
    @OneToMany(() => User, (user) => user.account)
    users: User[];
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
    @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2, onUpdate: 'CURRENT_TIMESTAMP(2)' })
    updatedAt: Date;
}
