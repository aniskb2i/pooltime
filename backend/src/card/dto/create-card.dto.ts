import { ApiProperty } from "@nestjs/swagger";
import { System } from "src/system/entities/system.entity";

export class CreateCardDto {
    @ApiProperty()
    code: string;
    @ApiProperty()
    systemId?: number;
    @ApiProperty()
    system?: System;
}
