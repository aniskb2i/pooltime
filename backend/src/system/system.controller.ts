import { Controller, Get, Post, Body, Patch, Param, Delete, HttpException, HttpStatus, Req, Request, Query } from '@nestjs/common';
import { SystemService } from './system.service';
import { CreateSystemDto } from './dto/create-system.dto';
import { UpdateSystemDto } from './dto/update-system.dto';
import { DeactivateSystemDto } from './dto/deactivate-system.dto';
import { Roles } from 'src/auth/roles.decorator';
import { SystemSettings, UserRole } from 'src/types';
import { GameSessionService } from 'src/game-session/game-session.service';
import { StripeService } from 'src/stripe/stripe.service';
import { systemLog } from 'src/utils';

@Controller('systems')
@Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN', 'SUPERVISOR'])
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly gameSessionService: GameSessionService,
    private readonly stripeService: StripeService
  ) { }

  @Get('test')
  test() {
    const system = this.systemService.findOneById(1);
    const availableRandomLocker = this.systemService.getAvailableRandomLocker(system);
    return availableRandomLocker;
  }

  @Post()
  async create(@Body() createSystemDto: CreateSystemDto) {
    try {
      const system = this.systemService.findOneByCode(createSystemDto.code);
      if (system) return { error: true, message: "Un établissement avec ce nom existe déja!" };
      return await this.systemService.create(createSystemDto);
    } catch (error: any) {
      console.log(`Echec de création du systèmet avec les données: ${createSystemDto}. Erreur: ${error.message}`);
      throw new HttpException("Echec de création du nouveau système", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Par défaut les meubles hors service ou retirés sont exclus: les écrans d'exploitation
   * (casiers, parties, configurations) ne doivent plus les proposer. L'écran d'administration
   * des meubles passe includeDisabled=true pour tous les voir.
   */
  @Get()
  async findAll(@Request() req, @Query('includeDisabled') includeDisabled?: string) {
    try {
      const systems = req.user.role === UserRole.SUPER_ADMIN
        ? this.systemService.findAll()
        : this.systemService.findByAccount(req.user.accountId);
      if (includeDisabled === 'true')
        return systems;
      return systems.filter((system) => this.systemService.isOperational(system));
    } catch (error) {
      console.log(`Echec de recupération de la liste des systèmes. Erreur: ${error.message}`);
      throw new HttpException("Echec de recupération de la liste des systèmes", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      return this.systemService.findOneById(+id);
    } catch (error) {
      console.log(`Echec de recupération du système avec l'id ${id}. Erreur: ${error.message}`);
      throw new HttpException(`Echec de recupération du système avec l'id ${id}`, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Get(':id/settings')
  async getSystemSettings(@Param('id') id: string): Promise<SystemSettings> {
    try {
      return await this.systemService.getSystemSettingsById(+id);
    } catch (error) {
      console.log("Echec de recupération des paramètres du système avec l'id " + id);
      throw new HttpException("Echec de recupération des paramètres du système avec l'id " + id, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() updateSystemDto: UpdateSystemDto) {
    try {
      return await this.systemService.update(+id, updateSystemDto);
    } catch (error) {
      console.log(`Echec de mise à jour du système avec l'id ${id} avec les données ${updateSystemDto}. Erreur: ${error.message}`);
      throw new HttpException(`Echec de recupération du système avec l'id ${id}`, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Patch(':id/toggle-session-start')
  async toggleSessionStart(@Param('id') id: string, @Body() data: { enableSessions: boolean }) {
    try {
      const updateSettingDto: UpdateSystemDto = new UpdateSystemDto();
      updateSettingDto.enableSessions = data.enableSessions;
      const system = await this.systemService.update(+id, updateSettingDto);
      if (system)
        return { success: true };
      else
        return { error: true };
    } catch (error) {
      console.log("Echac d'activation/désactivation du lancement des sessions pour le système avec id " + id);
      console.log("Echac d'activation/désactivation du lancement des sessions pour le système avec id " + id, error.message);
    }
  }

  /**
   * Met un meuble hors exploitation. Rien n'est supprimé: casiers, parties et paiements
   * restent en base et continuent d'alimenter l'historique et les rapports.
   */
  @Patch(':id/deactivate')
  @Roles(['SUPER_ADMIN'])
  async deactivate(@Param('id') id: string, @Body() deactivateSystemDto: DeactivateSystemDto) {
    const system = this.systemService.findOneById(+id);
    if (!system)
      throw new HttpException(`Meuble introuvable (id: ${id})`, HttpStatus.NOT_FOUND);

    if (!this.systemService.isOperational(system) && !deactivateSystemDto.retire)
      return { success: true, message: `Le meuble ${system.code} est déjà hors service.`, alreadyDeactivated: true };

    const activeSessions = await this.gameSessionService.findCurrentSessionsBySystem(system.id);
    const runningSession = this.stripeService.getRunningSession(system.id);
    if (!deactivateSystemDto.force && (activeSessions.length > 0 || runningSession)) {
      throw new HttpException({
        error: true,
        code: 'ACTIVE_SESSIONS',
        message: `Désactivation refusée: ${activeSessions.length} partie(s) non clôturée(s) sur le meuble ${system.code}${runningSession ? ", et une interaction client est en cours sur le dispositif" : ""}. Clôturez-les d'abord, ou relancez avec force=true.`,
        interactionInProgress: !!runningSession,
        sessions: activeSessions.map((session) => ({
          id: session.id,
          lockerCode: session.locker?.code,
          status: session.status,
          startDatetime: session.startDatetime
        }))
      }, HttpStatus.CONFLICT);
    }

    try {
      if (activeSessions.length > 0 || runningSession)
        console.warn(systemLog(system.code), `Désactivation FORCÉE malgré ${activeSessions.length} partie(s) en cours (ids: ${activeSessions.map((s) => s.id).join(', ') || 'aucune'}). Cautions Stripe éventuellement non capturées: à vérifier manuellement.`);

      const updatedSystem = await this.systemService.deactivate(system.id, { retire: deactivateSystemDto.retire });
      if (!updatedSystem)
        throw new Error("La mise à jour du meuble n'a affecté aucune ligne");

      await this.stripeService.applySystemDeactivation(updatedSystem);
      console.log(systemLog(updatedSystem.code), deactivateSystemDto.retire ? "Meuble retiré définitivement." : "Meuble mis hors service.");
      return {
        success: true,
        message: deactivateSystemDto.retire
          ? `Meuble ${updatedSystem.code} retiré définitivement. Son historique reste consultable.`
          : `Meuble ${updatedSystem.code} mis hors service.`,
        system: { id: updatedSystem.id, code: updatedSystem.code, enabled: updatedSystem.enabled, status: updatedSystem.status, retiredAt: updatedSystem.retiredAt }
      };
    } catch (error) {
      const message = `Echec de désactivation du meuble ${system.code}: ${error.message}`;
      console.log(message);
      throw new HttpException(message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Remet un meuble en exploitation, y compris après un retrait effectué par erreur.
   */
  @Patch(':id/activate')
  @Roles(['SUPER_ADMIN'])
  async activate(@Param('id') id: string) {
    const system = this.systemService.findOneById(+id);
    if (!system)
      throw new HttpException(`Meuble introuvable (id: ${id})`, HttpStatus.NOT_FOUND);
    try {
      const wasRetired = !this.systemService.isOperational(system);
      const updatedSystem = await this.systemService.activate(system.id);
      if (!updatedSystem)
        throw new Error("La mise à jour du meuble n'a affecté aucune ligne");
      await this.stripeService.applySystemActivation(updatedSystem);
      console.log(systemLog(updatedSystem.code), wasRetired ? "Meuble remis en exploitation." : "Meuble déjà en exploitation, état confirmé.");
      return {
        success: true,
        message: `Meuble ${updatedSystem.code} remis en exploitation.`,
        system: { id: updatedSystem.id, code: updatedSystem.code, enabled: updatedSystem.enabled, status: updatedSystem.status, retiredAt: updatedSystem.retiredAt }
      };
    } catch (error) {
      const message = `Echec de réactivation du meuble ${system.code}: ${error.message}`;
      console.log(message);
      throw new HttpException(message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Delete(':id')
  @Roles(['SUPER_ADMIN'])
  async remove(@Param('id') id: string) {
    const system = this.systemService.findOneById(+id);
    if (!system)
      throw new HttpException(`Meuble introuvable (id: ${id})`, HttpStatus.NOT_FOUND);
    // Supprimer un meuble qui porte des contrôleurs romprait la chaine
    // game_sessions -> lockers -> controllers -> systems dont dépend tout l'historique.
    if (system.controllers?.length > 0)
      throw new HttpException({
        error: true,
        code: 'HAS_HISTORY',
        message: `Suppression interdite: le meuble ${system.code} porte ${system.controllers.length} contrôleur(s) et l'historique des parties en dépend. Utilisez PATCH /systems/${id}/deactivate avec retire=true.`
      }, HttpStatus.CONFLICT);
    try {
      return await this.systemService.remove(+id);
    } catch (error) {
      throw new HttpException("Echec de suppression du système", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
