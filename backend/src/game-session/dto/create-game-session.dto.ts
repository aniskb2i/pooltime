import { ApiProperty } from "@nestjs/swagger";
import { Card } from "src/card/entities/card.entity";
import { Locker } from "src/locker/entities/locker.entity";
import { SessionStatus } from "src/types";

export class CreateGameSessionDto {
    @ApiProperty()
    locker: Locker;
    @ApiProperty({ nullable: true })
    fingerprint?: string;
    @ApiProperty({ nullable: true })
    stripePaymentIntentId?: string;
    @ApiProperty({ nullable: true })
    reservedAmount?: number;
    @ApiProperty({ nullable: true })
    card?: Card;
    @ApiProperty()
    startDatetime: Date;
    @ApiProperty({ nullable: true })
    endDatetime?: Date;
    @ApiProperty()
    status: SessionStatus;
    @ApiProperty({ nullable: true })
    amount?: number;
}
