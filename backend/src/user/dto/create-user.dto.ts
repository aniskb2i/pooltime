import { ApiProperty } from "@nestjs/swagger";
import { Account } from "src/account/entities/account.entity";
import { System } from "src/system/entities/system.entity";
import { UserRole } from "src/types";

export class CreateUserDto {
    @ApiProperty()
    username: string;
    @ApiProperty()
    password: string;
    @ApiProperty()
    fullname: string;
    @ApiProperty()
    role: UserRole;
    @ApiProperty()
    system?: System;
    @ApiProperty()
    account?: Account;
}
