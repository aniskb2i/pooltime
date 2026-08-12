import { PartialType } from '@nestjs/mapped-types';
import { CreateAccountDto } from './create-account.dto';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateAccountDto extends PartialType(CreateAccountDto) {
    @ApiProperty({ nullable: true })
    companyName?: string;
    @ApiProperty({ nullable: true })
    address?: string;
    @ApiProperty({ nullable: true })
    telephone?: string;
    @ApiProperty({ nullable: true })
    email?: string;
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
