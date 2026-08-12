import { ApiProperty } from "@nestjs/swagger";
import { System } from "src/system/entities/system.entity";

export class CreateControllerDto {
    @ApiProperty()
    controllerTopic: string;
    @ApiProperty()
    system?: System;
    @ApiProperty()
    lockerMapping?: { [key: string]: number | null };
    @ApiProperty()
    scaleMapping?: { [key: string]: number | null };
    @ApiProperty()
    ledMapping?: { [key: string]: number | null };
}
