import { ApiProperty } from "@nestjs/swagger";
import { DirectionType } from "src/types";

export class CreateLockerDto {
    @ApiProperty()
    id: number;
    @ApiProperty()
    code: number;
    @ApiProperty()
    controllerId?: number;
    @ApiProperty()
    controller?: any;
    @ApiProperty({ nullable: true })
    direction?: DirectionType;
    @ApiProperty({ nullable: true })
    rawEmpty?: number;
    @ApiProperty({ nullable: true })
    rawMinusOne?: number;
    @ApiProperty({ nullable: true })
    rawFull?: number;
    @ApiProperty({ nullable: true })
    rawPlusOne?: number;
}
