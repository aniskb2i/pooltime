import { ApiProperty } from "@nestjs/swagger";
import { GameSession } from "src/game-session/entities/game-session.entity";
import { PaymentMethod } from "src/payment-method/entities/payment-method.entity";

export class CreatePaymentDto {
    @ApiProperty()
    gameSession: GameSession;
    @ApiProperty()
    paymentMethod: PaymentMethod;
    @ApiProperty({ nullable: true })
    chargeAmount?: number;
    @ApiProperty({ nullable: true })
    chargeFee?: number;
    @ApiProperty({ nullable: true })
    chargeNet?: number;
    @ApiProperty({ nullable: true })
    refundAmount?: number;
    @ApiProperty({ nullable: true })
    refundFee?: number;
    @ApiProperty({ nullable: true })
    refundNet?: number;
    @ApiProperty()
    amount: number;
    @ApiProperty()
    amountNet?: number;
    @ApiProperty()
    cashable: boolean;
}
