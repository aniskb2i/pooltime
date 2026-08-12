import { ApiProperty } from "@nestjs/swagger";

export class CreateSystemDto {
    @ApiProperty()
    code: string;
    @ApiProperty()
    establishmentName: string;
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
