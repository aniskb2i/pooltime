import { ApiProperty, PartialType } from '@nestjs/swagger';
import { SystemStatus } from 'src/types';
import { CreateSystemDto } from './create-system.dto';

export class UpdateSystemDto extends PartialType(CreateSystemDto) {
    @ApiProperty({ nullable: true, description: "Interrupteur d'exploitation: false = meuble hors service" })
    enabled?: boolean;
    @ApiProperty({ nullable: true, enum: SystemStatus })
    status?: SystemStatus;
    @ApiProperty({ nullable: true, description: "Date de retrait définitif" })
    retiredAt?: Date;
    @ApiProperty({ nullable: true })
    name?: string;
    @ApiProperty({ nullable: true })
    address?: string;
    @ApiProperty({ nullable: true })
    telephone?: string;
    @ApiProperty({ nullable: true })
    email?: string;
    @ApiProperty({ nullable: true })
    logo?: string;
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
