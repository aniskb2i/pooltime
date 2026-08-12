import { Account } from "src/account/entities/account.entity";
import { System } from "src/system/entities/system.entity";
import { UserRole } from "src/types";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: 'users' })
export class User {
    @PrimaryGeneratedColumn({ type: 'int' })
    id: number;
    @Column({ type: 'varchar', length: 45 })
    username: string;
    @Column({ type: 'varchar', length: 255 })
    password: string;
    @Column({ name: 'first_name', type: 'varchar', length: 45 })
    firstName: string;
    @Column({ name: 'last_name', type: 'varchar', length: 45, nullable: true })
    lastName: string;
    @Column({ type: 'enum', enum: UserRole })
    role: UserRole;
    @ManyToOne(() => System, (e) => e.users, { nullable: true })
    @JoinColumn({ name: "system_id" })
    system: System;
    @ManyToOne(() => Account, (account) => account.users)
    @JoinColumn({ name: "account_id" })
    account: Account;
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
    @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2, onUpdate: 'CURRENT_TIMESTAMP(2)' })
    updatedAt: Date;
    // Generated attribute: fullName
    get fullName(): string {
        return `${this.firstName} ${this.lastName}`;
    }
}
