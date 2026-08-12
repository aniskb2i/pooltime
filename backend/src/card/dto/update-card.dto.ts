import { ApiProperty, PartialType } from '@nestjs/swagger';
import { CreateCardDto } from './create-card.dto';
import { CardStatus } from 'src/types';

export class UpdateCardDto extends PartialType(CreateCardDto) {
    @ApiProperty()
    code?: string;
    @ApiProperty()
    status: CardStatus;
}
