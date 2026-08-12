import { Controller, Get, Post, Body, Patch, Param, Delete, Request, Req, Logger } from '@nestjs/common';
import { UserService } from './user.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole } from 'src/types';
import { console } from 'inspector';

@Controller('users')
export class UserController {

  constructor(private readonly userService: UserService) { }

  @Post()
  async create(@Request() req, @Body() createUserDto: CreateUserDto) {
    try {
      const user = await this.userService.findOne(req.user.sub);
      createUserDto.account = user.account;
      return this.userService.create(createUserDto);
    } catch (error) {
      const message = `Echec de création de l'utilisateur: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get()
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async findAll(@Request() req) {
    try {
      const user = req.user;
      if (user.role === UserRole.SUPER_ADMIN)
        return await this.userService.findAll();
      else
        return this.userService.findByAccount(user.accountId);
    } catch (error) {
      const message = `Echec de recupération de la liste des utilisateurs: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    try {
      return this.userService.findOne(+id);
    } catch (error) {
      const message = `Echec de recupération de l'utilisateur avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    try {
      return this.userService.update(+id, updateUserDto);
    } catch (error) {
      const message = `Echec de mise à jour de l'utilisateur avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    try {
      return this.userService.remove(+id);
    } catch (error) {
      const message = `Echec de suppression de l'utilisateur avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }
}
