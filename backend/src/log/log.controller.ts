import { Controller, Get, Post, Body, Param } from '@nestjs/common';
import { LogService } from './log.service';
import { CreateLogDto } from './dto/create-log.dto';
import { Roles } from 'src/auth/roles.decorator';
import { UserRole } from 'src/types';

// Aucun rôle n'était exigé : tout utilisateur connecté lisait, modifiait et supprimait les journaux.
// Lecture et création réservées au super administrateur ; un journal ne se modifie ni ne se supprime.
@Controller('log')
@Roles([UserRole.SUPER_ADMIN])
export class LogController {
  constructor(private readonly logService: LogService) {}

  @Post()
  create(@Body() createLogDto: CreateLogDto) {
    return this.logService.create(createLogDto);
  }

  @Get()
  findAll() {
    return this.logService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.logService.findOne(+id);
  }
}
