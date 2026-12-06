import { Controller, Get, Post, Body, Patch, Param, Delete, Request, ForbiddenException, NotFoundException } from '@nestjs/common';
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

  /**
   * Ces routes n'avaient aucun rôle : un superviseur pouvait modifier ou supprimer n'importe quel
   * utilisateur, de n'importe quel client, et se donner le rôle de super administrateur.
   *
   * Règle : le super administrateur agit sur tous ; l'administrateur de compte, sur les
   * utilisateurs de son compte seulement, sans toucher à un super administrateur ni en créer un,
   * et sans déplacer un utilisateur vers un autre compte. Chacun peut lire sa propre fiche.
   */
  private async assertCanManage(req: any, targetId: number, dto?: { role?: any; account?: any }): Promise<User> {
    const target = await this.userService.findOne(targetId);
    if (!target) throw new NotFoundException('Utilisateur introuvable');
    if (req.user.role === UserRole.SUPER_ADMIN) return target;
    if (req.user.role !== UserRole.ACCOUNT_ADMIN) throw new ForbiddenException('Accès refusé');
    if (!target.account || target.account.id !== Number(req.user.accountId)) {
      throw new ForbiddenException('Cet utilisateur appartient à un autre compte');
    }
    if (target.role === UserRole.SUPER_ADMIN || dto?.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Seul un super administrateur peut gérer ce rôle');
    }
    if (dto) delete dto.account;
    return target;
  }

  @Post()
  @Roles([UserRole.SUPER_ADMIN, UserRole.ACCOUNT_ADMIN])
  async create(@Request() req, @Body() createUserDto: CreateUserDto) {
    if (req.user.role !== UserRole.SUPER_ADMIN && createUserDto.role === UserRole.SUPER_ADMIN) {
      throw new ForbiddenException('Seul un super administrateur peut créer ce rôle');
    }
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
  async findOne(@Request() req, @Param('id') id: string) {
    if (Number(req.user.sub) !== +id) await this.assertCanManage(req, +id);
    try {
      return this.toResponse(await this.userService.findOne(+id));
    } catch (error) {
      const message = `Echec de recupération de l'utilisateur avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Patch(':id')
  @Roles([UserRole.SUPER_ADMIN, UserRole.ACCOUNT_ADMIN])
  async update(@Request() req, @Param('id') id: string, @Body() updateUserDto: UpdateUserDto) {
    await this.assertCanManage(req, +id, updateUserDto);
    try {
      return this.userService.update(+id, updateUserDto);
    } catch (error) {
      const message = `Echec de mise à jour de l'utilisateur avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Delete(':id')
  @Roles([UserRole.SUPER_ADMIN, UserRole.ACCOUNT_ADMIN])
  async remove(@Request() req, @Param('id') id: string) {
    await this.assertCanManage(req, +id);
    try {
      return this.userService.remove(+id);
    } catch (error) {
      const message = `Echec de suppression de l'utilisateur avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }
}
