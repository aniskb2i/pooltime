import { System } from "src/system/entities/system.entity";
import { Locker } from "src/locker/entities/locker.entity";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: 'controllers' })
export class Controller {
    @PrimaryGeneratedColumn()
    id: number;
    @Column({ name: 'controller_topic', type: 'varchar', length: 45 })
    controllerTopic: string;
    @Column({ name: 'locker_mapping', type: 'json', nullable: true })
    lockerMapping: { [key: string]: number | null };
    @Column({ name: 'scale_mapping', type: 'json', nullable: true })
    scaleMapping: { [key: string]: number | null };
    @Column({ name: 'led_mapping', type: 'json', nullable: true })
    ledMapping: { [key: string]: number | null };
    @ManyToOne(() => System, (e) => e.controllers, { nullable: true })
    @JoinColumn({ name: 'system_id' })
    system: System;
    @OneToMany(() => Locker, (locker) => locker.controller)
    lockers: Locker[];
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
    @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2, onUpdate: 'CURRENT_TIMESTAMP(2)' })
    updatedAt: Date;
}