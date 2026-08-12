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

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateControllerDto: UpdateControllerDto) {
    try {
      return this.controllerService.update(+id, updateControllerDto);
    } catch (error) {
      const message = `Echec de mise à jour du controller avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    try {
      return this.controllerService.remove(+id);
    } catch (error) {
      const message = `Echec de supression du controller avec id ${id}: ${error.message}`;
      console.log(message);
      throw new Error(message);
    }
  }
}
