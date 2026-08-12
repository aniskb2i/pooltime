import { ApiProperty, PartialType } from '@nestjs/swagger';
import { CreateUserDto } from './create-user.dto';
import { UserRole } from 'src/types';
import { System } from 'src/system/entities/system.entity';

export class UpdateUserDto extends PartialType(CreateUserDto) {
    @ApiProperty()
    username?: string;
    @ApiProperty()
    password?: string;
    @ApiProperty()
    fullname?: string;
    @ApiProperty()
    role?: UserRole;
    @ApiProperty()
    system?: System;

}
