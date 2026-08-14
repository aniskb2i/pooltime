import { Controller, Get, Post, Body, Patch, Param, Delete, Request, Query, HttpException, HttpStatus } from '@nestjs/common';
import { CardService } from './card.service';
import { CreateCardDto } from './dto/create-card.dto';
import { UpdateCardDto } from './dto/update-card.dto';
import { Roles } from 'src/auth/roles.decorator';
import { SystemService } from 'src/system/system.service';

@Controller('cards')
@Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN', 'SUPERVISOR'])
export class CardController {
  constructor(
    private readonly cardService: CardService,
    private readonly systemService: SystemService
  ) { }

  @Post()
  async create(@Request() req, @Body() createCardDto: CreateCardDto) {
    try {
      if (req.user.role === 'SYSTEM_ADMIN')
        createCardDto.system = this.systemService.findOneById(req.user.systemId);
      else (req.user.role === 'SUPER_ADMIN' || req.user.role === 'ACCOUNT_ADMIN')
      createCardDto.system = this.systemService.findOneById(createCardDto.systemId);
      return await this.cardService.create(createCardDto);
    } catch (error) {
      const message = `Echec de création de la carte: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get()
  async findAll(@Query('system_id') systemId: string) {
    try {
      if (systemId)
        return await this.cardService.findBySystem(+systemId)
      else
        throw new HttpException("Etablissement indéfinie!", HttpStatus.BAD_REQUEST);
    } catch (error) {
      const message = `Echec de recupération de la liste des cartes: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      return await this.cardService.findOneById(+id);
    } catch (error) {
      const message = `Echec de recupération de la carte avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateCardDto: UpdateCardDto) {
    try {
      return await this.cardService.update(+id, updateCardDto);
    } catch (error) {
      const message = `Echec de modification de la carte avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    try {
      return await this.cardService.remove(+id);
    } catch (error) {
      const message = `Echec de suppression de la carte avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }
}
