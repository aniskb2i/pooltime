import { Controller, Get, Post, Body, Patch, Param, Delete, UseInterceptors, UploadedFiles, Logger } from '@nestjs/common';
import { AccountService } from './account.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';
import { FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ImageService } from 'src/image.service';
import { Account } from './entities/account.entity';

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

  @Post()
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
  async findAll() {
    try {
      const accounts = await this.accountService.findAll();
      return accounts.map((account) => this.toResponse(account));
    } catch (error) {
      const message = `Echec de recupération de la liste des comptes clients: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      return this.toResponse(await this.accountService.findOneById(+id));
    } catch (error) {
      const message = `Echec de recupération du compte client avec l'id ${id}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Patch(':id')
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
