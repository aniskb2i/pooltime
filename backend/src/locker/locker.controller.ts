import { Controller, Get, Post, Body, Param, HttpException, HttpStatus, Patch } from '@nestjs/common';
import { LockerService } from './locker.service';
import { CreateLockerDto } from './dto/create-locker.dto';
import { Roles } from 'src/auth/roles.decorator';
import { UpdateLockerDto } from './dto/update-locker.dto';
import { ControllerService } from 'src/controller/controller.service';
import { SystemService } from 'src/system/system.service';

@Controller('lockers')
export class LockerController {
  constructor(
    private readonly lockerService: LockerService,
    private readonly controllerService: ControllerService,
    private readonly systemService: SystemService
  ) { }

  @Get()
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async getAllLockers() {
    try {
      return await this.lockerService.findAll();
    } catch (error) {
      const message = `Echec de recupération de la liste des casiers: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }
  @Post()
  @Roles(['SUPER_ADMIN'])
  async create(@Body() createLockerDto: CreateLockerDto) {
    try {
      console.log("Create Locker", createLockerDto);
      const locker = this.systemService.findLockerByCodeAndController(createLockerDto.code, createLockerDto.controllerId);
      if (locker)
        throw new HttpException(`Un casier avec le code ${createLockerDto.code} existe déja!`, HttpStatus.BAD_REQUEST);
      createLockerDto.controller = await this.controllerService.findOneById(createLockerDto.controllerId);
      return await this.lockerService.create(createLockerDto);
    } catch (error) {
      console.log(`Echec de création du casier avec les données ${JSON.stringify(createLockerDto)}: ${error.message}`);
      return { error: true, message: error.message };
    }
  }

  @Patch(':id')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR'])
  async update(@Param('id') id: string, @Body() updateLockerDto: UpdateLockerDto) {
    try {
      return await this.lockerService.update(+id, updateLockerDto);
    } catch (error) {
      const message = `Echec de mise à jour du casier avec l'id ${id} et données ${JSON.stringify(updateLockerDto)}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }
}