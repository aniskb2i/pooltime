import { ApiProperty, PartialType } from '@nestjs/swagger';
import { CreateGameSessionDto } from './create-game-session.dto';
import { SessionStatus } from 'src/types';

export class UpdateGameSessionDto extends PartialType(CreateGameSessionDto) {
    @ApiProperty({ nullable: true })
    endDatetime?: Date;
    @ApiProperty({ nullable: true })
    amount?: number;
    @ApiProperty({ nullable: true })
    duration?: number;
    @ApiProperty({ nullable: true })
    status?: SessionStatus;
    @ApiProperty({ nullable: true })
    closingMode?: string;
}
