import { ApiProperty, PartialType } from '@nestjs/swagger';
import { CreateControllerDto } from './create-controller.dto';
import { Account } from 'src/account/entities/account.entity';

export class UpdateControllerDto extends PartialType(CreateControllerDto) {
    @ApiProperty({ nullable: true })
    controllerTopic?: string;
    @ApiProperty({ nullable: true })
    lockerMapping?: { [key: string]: number | null };
    @ApiProperty({ nullable: true })
    scaleMapping?: { [key: string]: number | null };
    @ApiProperty({ nullable: true })
    ledMapping?: { [key: string]: number | null };
}
