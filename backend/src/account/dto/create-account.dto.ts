import { ApiProperty } from "@nestjs/swagger";

export class CreateAccountDto {
    @ApiProperty()
    companyName: string;
    @ApiProperty()
    address: string;
    @ApiProperty()
    telephone: string;
    @ApiProperty()
    email: string;
    @ApiProperty({ nullable: true })
    logo?: string;
    @ApiProperty({ nullable: true })
    stripeSecretKey?: string;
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
}
