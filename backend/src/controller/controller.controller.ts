import { Controller, Get, Post, Body, Patch, Param, Delete, Request } from '@nestjs/common';
import { ControllerService } from './controller.service';
import { CreateControllerDto } from './dto/create-controller.dto';
import { UpdateControllerDto } from './dto/update-controller.dto';
import { SystemService } from 'src/system/system.service';
import { UserRole } from 'src/types';
import { Roles } from 'src/auth/roles.decorator';

@Controller('controllers')
@Roles([UserRole.SUPER_ADMIN])
export class ControllerController {
  constructor(
    private readonly controllerService: ControllerService
  ) { }

  /*@Post()
  async create(@Request() req, @Body() createControllerDto: CreateControllerDto) {
    try {
      if (req.user.systemId)
        createControllerDto.system = await this.systemService.findOneById(req.user.systemId);
      return this.controllerService.create(createControllerDto);
    } catch (error) {
      const message = `Echec de création du controller: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }*/

  @Get()
  findAll(@Request() req) {
    try {
      return this.controllerService.findAll();
    } catch (error) {
      const message = `Echec de recupération de la liste des systèmes: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    try {
      return this.controllerService.findOneById(+id);
    } catch (error) {
      const message = `Echec de recupération du controller avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  /*
   * PATCH et DELETE /controllers/:id ont été retirés le 2026-08-13: ils écrivaient en base sans
   * toucher au cache mémoire de SystemService, si bien qu'un mappage modifié ou un contrôleur
   * supprimé restait actif jusqu'au prochain redémarrage. Leurs remplaçants vivent sur
   * SystemController — PATCH et DELETE /systems/:id/controllers/:controllerId — seul endroit
   * disposant à la fois de ControllerService et de SystemService sans cycle de modules.
   */
}
