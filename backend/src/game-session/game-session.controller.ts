import { Controller, Get, Body, Patch, Param, Delete, Req, Query } from '@nestjs/common';
import { GameSessionService } from './game-session.service';
import { UpdateGameSessionDto } from './dto/update-game-session.dto';
import { UserService } from 'src/user/user.service';
import { Roles } from 'src/auth/roles.decorator';

@Controller('game-sessions')
export class GameSessionController {
  constructor(
    private readonly gameSessionService: GameSessionService,
    private readonly userService: UserService
  ) { }

  @Get()
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async findAll(
    @Req() request,
    @Query('page') page?: string,
    @Query('rows') rows?: string,
    @Query('payment_intent') paymentIntent?: string
  ) {
    try {
      //Réponse paginée {data, total}: l'historique complet d'un compte pèse plusieurs Mo
      const pageIndex = Math.max(0, Math.floor(Number(page)) || 0);
      const pageSize = Math.min(100, Math.max(1, Math.floor(Number(rows)) || 10));
      const filter = paymentIntent?.trim() || undefined;
      const authuser = await this.userService.findOne(request.user.sub);
      if (authuser.role === 'SUPER_ADMIN') {
        return await this.gameSessionService.findPage(null, pageIndex, pageSize, filter);
      }
      const accountId = Number(request.user.accountId);
      if (!Number.isInteger(accountId) || accountId <= 0) {
        throw new Error('compte absent du jeton');
      }
      return await this.gameSessionService.findPage(accountId, pageIndex, pageSize, filter);
    } catch (error) {
      const message = `Echec de recupération de la liste des sessions de jeux: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Get('current')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SUPERVISOR'])
  async findCurrentSessions(@Query('system_id') systemId: string) {
    try {
      return await this.gameSessionService.findCurrentSessionsBySystem(+systemId);
    } catch (error) {
      const message = `Echec de recupération des sessions des jeux en cours: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Get(':id')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async findOne(@Param('id') id: string) {
    try {
      return await this.gameSessionService.findOne(+id);
    } catch (error) {
      const message = `Echec de recupération de la session de jeux avec l'id ${id}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Patch(':id')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async update(@Param('id') id: string, @Body() updateGameSessionDto: UpdateGameSessionDto) {
    try {
      return await this.gameSessionService.update(+id, updateGameSessionDto);
    } catch (error) {
      const message = `Echec de mise à jour de la session de jeux avec l'id ${id}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }

  @Delete(':id')
  @Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN'])
  async remove(@Param('id') id: string) {
    try {
      return await this.gameSessionService.remove(+id);
    } catch (error) {
      const message = `Echec de suppression de la session de jeux avec l'id ${id}: ${error.message}`;
      console.log(message);
      return { success: false, message: message };
    }
  }
}
