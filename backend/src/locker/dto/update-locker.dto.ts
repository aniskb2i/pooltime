import { ApiProperty, PartialType } from '@nestjs/swagger';
import { CreateLockerDto } from './create-locker.dto';
import { DirectionType, LockerStatus } from 'src/types';

export class UpdateLockerDto extends PartialType(CreateLockerDto) {
    @ApiProperty({ nullable: true })
    label?: string;
    @ApiProperty({ nullable: true })
    code?: number;
    @ApiProperty({ nullable: true })
    enabled?: boolean;
    @ApiProperty({ nullable: true })
    full?: boolean;
    @ApiProperty({ nullable: true })
    opened?: boolean;
    @ApiProperty({ nullable: true })
    direction?: DirectionType;
    @ApiProperty({ nullable: true })
    lastOpenDatetime?: Date;
    @ApiProperty({ nullable: true })
    lastCloseDatetime?: Date;
    @ApiProperty({ nullable: true })
    rawEmpty?: number;
    @ApiProperty({ nullable: true })
    rawMinusOne?: number;
    @ApiProperty({ nullable: true })
    rawFull?: number;
    @ApiProperty({ nullable: true })
    rawPlusOne?: number;
    @ApiProperty({ nullable: true })
    status?: LockerStatus;
    @ApiProperty({ nullable: true })
    blinkColorCode?: number;
}
