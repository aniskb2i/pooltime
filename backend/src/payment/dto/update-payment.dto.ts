import { ApiProperty, PartialType } from "@nestjs/swagger";
import { CreatePaymentDto } from "./create-payment.dto";

export class UpdatePaymentDto extends PartialType(CreatePaymentDto) {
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
    @ApiProperty({ nullable: true })
    amount?: number;
    @ApiProperty({ nullable: true })
    amountNet?: number;
    @ApiProperty({ nullable: true })
    cashable?: boolean;
}