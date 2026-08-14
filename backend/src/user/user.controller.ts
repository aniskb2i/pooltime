import { Controller, Get, Post, Body, Patch, Param, Delete, Request, Req, Logger } from '@nestjs/common';
import { UserService } from './user.service';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole } from 'src/types';
import { console } from 'inspector';

@Controller('users')
export class UserController {

  constructor(private readonly userService: UserService) { }

  /**
   * L'entité User porte le mot de passe haché, et sa relation `account` porte la clé secrète
   * Stripe du client: ni l'un ni l'autre ne doit sortir de l'API. `GET /users/:id` renvoyait le
   * compte entier, clé comprise, parce que `UserService.findOne()` charge la relation sans
   * restriction.
   *
   * Masquage à la sortie du contrôleur, comme le font déjà `SystemController` et
   * `AccountController`: les appelants internes continuent de recevoir l'entité complète — la
   * création d'un utilisateur a besoin de l'objet `account` pour le rattacher.
   */
  private toResponse(user: User) {
    if (!user) return user;
    const { password, account, ...rest } = user;
    return {
      ...rest,
      account: account ? { id: account.id, companyName: account.companyName } : null
    };
  }

  @Post()
  async create(@Request() req, @Body() createUserDto: CreateUserDto) {
    try {
      const user = await this.userService.findOne(req.user.sub);
      createUserDto.account = user.account;
      return this.toResponse(await this.userService.create(createUserDto));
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
      const users = user.role === UserRole.SUPER_ADMIN
        ? await this.userService.findAll()
        : await this.userService.findByAccount(user.accountId);
      return users.map((user) => this.toResponse(user));
    } catch (error) {
      const message = `Echec de recupération de la liste des utilisateurs: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      return this.toResponse(await this.userService.findOne(+id));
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
