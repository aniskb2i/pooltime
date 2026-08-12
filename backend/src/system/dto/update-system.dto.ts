import { ApiProperty, OmitType, PartialType } from '@nestjs/swagger';
import { SystemStatus } from 'src/types';
import { CreateSystemDto } from './create-system.dto';

/**
 * Le rattachement à un compte client n'est pas modifiable après création: déplacer un meuble d'un
 * compte à un autre déplacerait aussi tout son historique de parties et de paiements.
 * `accountId` est donc écarté ici, et `SystemService.update()` s'appuyant sur `repository.update()`,
 * tout champ ne correspondant pas à une colonne provoquerait une EntityPropertyNotFoundError.
 */
export class UpdateSystemDto extends PartialType(OmitType(CreateSystemDto, ['accountId', 'account'] as const)) {
    @ApiProperty({ nullable: true, description: "Interrupteur d'exploitation: false = meuble hors service" })
    enabled?: boolean;
    @ApiProperty({ nullable: true, enum: SystemStatus })
    status?: SystemStatus;
    @ApiProperty({ nullable: true, description: "Date de retrait définitif" })
    retiredAt?: Date;
}
