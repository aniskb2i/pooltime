import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, UploadedFiles, Req, ForbiddenException } from '@nestjs/common';
import { AccountService } from './account.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ImageService } from 'src/image.service';
import { Account } from './entities/account.entity';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole } from 'src/types';

@Controller('accounts')
export class AccountController {
  constructor(
    private readonly accountService: AccountService,
    private readonly imageService: ImageService
  ) { }

  /**
   * La clé secrète Stripe ne doit jamais sortir de l'API: elle n'est lue que côté serveur, par
   * StripeService.getStripeInstance(). Le retrait est fait ici et non sur l'entité, car un
   * @Column({ select: false }) casserait justement cette lecture interne et donc les paiements.
   */
  private toResponse(account: Account) {
    if (!account) return account;
    const { stripeSecretKey, ...rest } = account;
    return rest;
  }

  /**
   * Ces routes n'avaient aucun rôle : tout utilisateur connecté, superviseur compris, pouvait
   * créer, modifier ou supprimer le compte de n'importe quel client. Créer, modifier et supprimer
   * sont réservés au super administrateur ; les autres rôles ne lisent que leur propre compte.
   */
  private assertOwnAccount(req: any, accountId: number) {
    if (req.user.role !== UserRole.SUPER_ADMIN && Number(req.user.accountId) !== accountId) {
      throw new ForbiddenException('Accès refusé à ce compte');
    }
  }

  @Post()
  @Roles([UserRole.SUPER_ADMIN])
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      storage: memoryStorage(),
    }),
  )
  async create(@Body() formData: any, @UploadedFiles() files: Express.Multer.File[],) {
    try {
      console.log("files", files);
      console.log('Form data', formData);
      let createAccountDto = new CreateAccountDto();
      createAccountDto = {
        companyName: formData.companyName,
        address: formData.address,
        telephone: formData.telephone,
        email: formData.email
      };
      if (files && files.length > 0) {
        const filePath = await this.imageService.processAndSaveImage(files[0], "logos", 512);
        if (filePath)
          createAccountDto.logo = filePath;
      }
      return this.toResponse(await this.accountService.create(createAccountDto));
    } catch (error) {
      const message = `Echec de création du compte client avec les données ${JSON.stringify(formData)}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Get()
  @Roles([UserRole.SUPER_ADMIN, UserRole.ACCOUNT_ADMIN, UserRole.SYSTEM_ADMIN])
  async findAll(@Req() req) {
    try {
      const all = await this.accountService.findAll();
      const accounts = req.user.role === UserRole.SUPER_ADMIN
        ? all
        : all.filter((account) => account.id === Number(req.user.accountId));
      return accounts.map((account) => this.toResponse(account));
    } catch (error) {
      const message = `Echec de recupération de la liste des comptes clients: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Get(':id')
  @Roles([UserRole.SUPER_ADMIN, UserRole.ACCOUNT_ADMIN, UserRole.SYSTEM_ADMIN])
  async findOne(@Req() req, @Param('id') id: string) {
    this.assertOwnAccount(req, +id);
    try {
      return this.toResponse(await this.accountService.findOneById(+id));
    } catch (error) {
      const message = `Echec de recupération du compte client avec l'id ${id}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Patch(':id')
  @Roles([UserRole.SUPER_ADMIN])
  async update(@Param('id') id: string, @Body() updateAccountDto: UpdateAccountDto) {
    try {
      return await this.accountService.update(+id, updateAccountDto);
    } catch (error) {
      const message = `Echec de mise à jour du compte client avec l'id ${id}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Delete(':id')
  @Roles([UserRole.SUPER_ADMIN])
  async remove(@Param('id') id: string) {
    try {
      return await this.accountService.remove(+id);
    } catch (error) {
      const message = `Echec de suppression du compte client avec l'id ${id}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }
}
