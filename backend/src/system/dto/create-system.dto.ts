import { ApiProperty } from "@nestjs/swagger";
import { Account } from "src/account/entities/account.entity";
import { ButtonOrder, SessionStartMode, SystemProtocol } from "src/types";

export class CreateSystemDto {
    //Identification: obligatoires, les colonnes correspondantes sont NOT NULL
    @ApiProperty({ description: "Code unique du meuble, ex: PT-BLOIS-01" })
    code: string;
    @ApiProperty()
    establishmentName: string;
    @ApiProperty({ description: "Identifiant du lecteur Stripe Terminal" })
    terminalId: string;
    @ApiProperty({ description: "Topic MQTT du dispositif (écran, lecteur RFID, boutons)" })
    deviceTopic: string;
    @ApiProperty({ description: "Compte client propriétaire du meuble" })
    accountId?: number;
    //Résolu par le contrôleur à partir de accountId, jamais envoyé par le client
    account?: Account;
    //Coordonnées de l'établissement
    @ApiProperty({ nullable: true })
    address?: string;
    @ApiProperty({ nullable: true })
    telephone?: string;
    @ApiProperty({ nullable: true })
    email?: string;
    @ApiProperty({ nullable: true })
    establishmentLogo?: string;
    //Comportement du dispositif
    @ApiProperty({ nullable: true, enum: SessionStartMode })
    sessionStartMode?: SessionStartMode;
    @ApiProperty({ nullable: true, enum: ButtonOrder })
    buttonsOrder?: ButtonOrder;
    @ApiProperty({ nullable: true, description: "1 = {action,value}, 2 = {gache}" })
    controllerSoftwareVersion?: number;
    @ApiProperty({ nullable: true, enum: SystemProtocol, description: "legacy = un topic par entité; nextpool = <base>/action et <base>/event" })
    protocol?: SystemProtocol;
    //Tarification et durées
    @ApiProperty({ nullable: true })
    reservedAmountValue?: number;
    @ApiProperty({ nullable: true })
    unitAmountValue?: number;
    @ApiProperty({ nullable: true })
    minAmountValue?: number;
    @ApiProperty({ nullable: true })
    sessionMinDuration?: number;
    @ApiProperty({ nullable: true })
    sessionMaxDuration?: number;
    @ApiProperty({ nullable: true })
    preSessionDelay?: number;
    @ApiProperty({ nullable: true })
    postSessionDelay?: number;
    @ApiProperty({ nullable: true })
    enableSessions?: boolean;
    @ApiProperty({ nullable: true })
    enableCapture?: boolean;
}
