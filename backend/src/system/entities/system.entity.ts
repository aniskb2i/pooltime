import { Account } from "src/account/entities/account.entity";
import { Card } from "src/card/entities/card.entity";
import { Controller } from "src/controller/entities/controller.entity";
import { ButtonOrder, SessionStartMode, SystemProtocol, SystemStatus } from "src/types";
import { User } from "src/user/entities/user.entity";
import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: 'systems' })
export class System {
    @PrimaryGeneratedColumn({ type: "int" })
    id: number;
    @Column({ name: 'establishment_name', type: "varchar", length: 255 })
    establishmentName: string;
    @Column({ type: "varchar", length: 255, nullable: true })
    address: string;
    @Column({ type: "varchar", length: 25, nullable: true })
    telephone: string;
    @Column({ type: "varchar", length: 75, nullable: true })
    email: string;
    @Column({ name: 'establishment_logo', type: "varchar", length: 255, nullable: true })
    establishmentLogo: string;
    @ManyToOne(() => Account, (account) => account.systems)
    @JoinColumn({ name: "account_id" })
    account: Account;
    @Column({ name: 'reserved_amount_value', type: 'float', nullable: true })
    reservedAmountValue: number;
    @Column({ name: 'unit_amount_value', type: 'float', nullable: true })
    unitAmountValue: number;
    @Column({ name: 'min_amount_value', type: 'float', nullable: true })
    minAmountValue: number;
    @Column({ name: 'session_min_duration', type: 'smallint', nullable: true })
    sessionMinDuration: number;
    @Column({ name: 'session_max_duration', type: 'smallint', nullable: true })
    sessionMaxDuration: number;
    @Column({ name: 'pre_session_delay', type: 'smallint', nullable: true })
    preSessionDelay: number;
    @Column({ name: 'post_session_delay', type: 'smallint', nullable: true })
    postSessionDelay: number;
    @Column({ name: "enable_sessions", type: "boolean", default: true })
    enableSessions: boolean;
    @Column({ name: "enable_capture", type: "boolean", default: true })
    enableCapture: boolean;
    @OneToMany(() => Controller, (controller) => controller.system)
    controllers: Controller[];
    @OneToMany(() => User, (user) => user.system)
    users: User[];
    @OneToMany(() => Card, (card) => card.system)
    cards: Card[];
    @Column({ type: 'varchar', length: 45 })
    code: string;
    @Column({ name: 'terminal_id', type: 'varchar', length: 45 })
    terminalId: string;
    @Column({ name: 'device_topic', type: 'varchar', length: 45 })
    deviceTopic: string;
    @Column({ type: 'boolean', default: true })
    enabled: boolean;
    @Column({ name: 'session_start_mode', type: 'enum', enum: SessionStartMode, default: SessionStartMode.SCREEN_TOUCH })
    sessionStartMode: SessionStartMode;
    //Mode de commande des casiers (1: V1 {action,event,weight,}, 2: gache,etat_contacts,etat_balances)
    @Column({ name: 'controller_software_version', type: 'tinyint', default: 2 })
    controllerSoftwareVersion: number;
    //Protocole MQTT: sépare les topics de commande et d'événement, et la forme des charges utiles
    @Column({ type: 'enum', enum: SystemProtocol, default: SystemProtocol.LEGACY })
    protocol: SystemProtocol;
    //Mode de positionnement des boutons (1: ok-cancel, 2: cancel-ok)
    @Column({ name: 'buttons_order', type: 'enum', enum: ButtonOrder, default: ButtonOrder.OK_CANCEL })
    buttonsOrder: ButtonOrder;
    @Column({ type: 'enum', enum: SystemStatus, default: SystemStatus.NEW })
    status: SystemStatus;
    //Date de retrait définitif du meuble (null tant qu'il n'est pas retiré)
    @Column({ name: 'retired_at', type: 'datetime', nullable: true })
    retiredAt: Date;
    @CreateDateColumn({ name: 'created_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2 })
    createdAt: Date;
    @UpdateDateColumn({ name: 'updated_at', type: 'timestamp', default: () => 'CURRENT_TIMESTAMP(2)', precision: 2, onUpdate: 'CURRENT_TIMESTAMP(2)' })
    updatedAt: Date;
}
