import { Controller, Get, Post, Body, Patch, Param, Delete, HttpException, HttpStatus, Req, Request, Query } from '@nestjs/common';
import { SystemService } from './system.service';
import { CreateSystemDto } from './dto/create-system.dto';
import { UpdateSystemDto } from './dto/update-system.dto';
import { DeactivateSystemDto } from './dto/deactivate-system.dto';
import { Roles } from 'src/auth/roles.decorator';
import { SystemSettings, UserRole } from 'src/types';
import { System } from './entities/system.entity';
import { GameSessionService } from 'src/game-session/game-session.service';
import { StripeService } from 'src/stripe/stripe.service';
import { AccountService } from 'src/account/account.service';
import { ControllerService } from 'src/controller/controller.service';
import { CreateControllerDto } from 'src/controller/dto/create-controller.dto';
import { UpdateControllerDto } from 'src/controller/dto/update-controller.dto';
import { systemLog } from 'src/utils';

@Controller('systems')
@Roles(['SUPER_ADMIN', 'ACCOUNT_ADMIN', 'SYSTEM_ADMIN', 'SUPERVISOR'])
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly gameSessionService: GameSessionService,
    private readonly stripeService: StripeService,
    private readonly accountService: AccountService,
    private readonly controllerService: ControllerService
  ) { }

  /**
   * L'entité Account porte la clé secrète Stripe du client: elle ne doit jamais sortir de l'API.
   * Le cache de SystemService renvoyant ses objets par référence, on recopie au lieu de muter,
   * sous peine de vider la clé du cache pour toute l'application.
   */
  private toResponse(system: System) {
    if (!system) return system;
    const { account, ...rest } = system;
    return {
      ...rest,
      account: account ? { id: account.id, companyName: account.companyName } : null
    };
  }

  @Get('test')
  test() {
    const system = this.systemService.findOneById(1);
    const availableRandomLocker = this.systemService.getAvailableRandomLocker(system);
    return availableRandomLocker;
  }

  @Post()
  @Roles(['SUPER_ADMIN'])
  async create(@Body() createSystemDto: CreateSystemDto) {
    // Les colonnes code, establishment_name, terminal_id et device_topic sont NOT NULL:
    // sans ce contrôle, l'insertion échoue avec une erreur SQL peu lisible.
    const missingFields = ['code', 'establishmentName', 'terminalId', 'deviceTopic']
      .filter((field) => !createSystemDto[field]);
    if (missingFields.length > 0)
      throw new HttpException({ error: true, message: `Champs obligatoires manquants: ${missingFields.join(', ')}` }, HttpStatus.BAD_REQUEST);

    // Un topic ou un terminal partagé entre deux meubles rendrait la résolution des messages
    // MQTT et des webhooks Stripe non déterministe.
    if (this.systemService.findOneByCode(createSystemDto.code))
      throw new HttpException({ error: true, message: `Un meuble avec le code ${createSystemDto.code} existe déjà.` }, HttpStatus.CONFLICT);
    if (this.systemService.findOneByTerminalId(createSystemDto.terminalId))
      throw new HttpException({ error: true, message: `Le terminal ${createSystemDto.terminalId} est déjà rattaché à un autre meuble.` }, HttpStatus.CONFLICT);
    if (this.systemService.findOneByAnyTopic(createSystemDto.deviceTopic))
      throw new HttpException({ error: true, message: `Le topic ${createSystemDto.deviceTopic} est déjà utilisé par un autre meuble ou contrôleur.` }, HttpStatus.CONFLICT);

    try {
      if (!createSystemDto.accountId)
        throw new HttpException({ error: true, message: "Le compte client (accountId) est obligatoire." }, HttpStatus.BAD_REQUEST);
      const account = await this.accountService.findOneById(createSystemDto.accountId);
      if (!account)
        throw new HttpException({ error: true, message: `Compte client introuvable (id: ${createSystemDto.accountId}).` }, HttpStatus.BAD_REQUEST);
      createSystemDto.account = account;
      // accountId n'est pas une colonne de l'entité: on ne le transmet pas au repository
      delete createSystemDto.accountId;

      const createdSystem = await this.systemService.create(createSystemDto);
      // Abonnement immédiat aux topics, sinon le meuble reste muet jusqu'au prochain redémarrage.
      // Ses contrôleurs n'existent pas encore: seul le topic du dispositif est concerné ici.
      await this.stripeService.applySystemActivation(createdSystem);
      console.log(systemLog(createdSystem.code), `Meuble créé (id: ${createdSystem.id}, compte: ${account.companyName}).`);
      return createdSystem;
    } catch (error: any) {
      if (error instanceof HttpException) throw error;
      console.log(`Echec de création du meuble ${createSystemDto.code}. Erreur: ${error.message}`);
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
      const visibleSystems = includeDisabled === 'true'
        ? systems
        : systems.filter((system) => this.systemService.isOperational(system));
      return visibleSystems.map((system) => this.toResponse(system));
    } catch (error) {
      console.log(`Echec de recupération de la liste des systèmes. Erreur: ${error.message}`);
      throw new HttpException("Echec de recupération de la liste des systèmes", HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Get(':id')
  async findOne(@Param('id') id: string) {
    try {
      return this.toResponse(this.systemService.findOneById(+id));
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
   * Rattache un contrôleur à un meuble. Exposé ici et non sur /controllers parce que le
   * rattachement au meuble est la donnée structurante, et que cela évite un cycle de modules
   * (ControllerModule reste sans dépendance).
   * Les casiers s'accrochant à un contrôleur, un meuble sans contrôleur ne peut recevoir aucun casier.
   */
  @Post(':id/controllers')
  @Roles(['SUPER_ADMIN'])
  async createController(@Param('id') id: string, @Body() createControllerDto: CreateControllerDto) {
    const system = this.systemService.findOneById(+id);
    if (!system)
      throw new HttpException(`Meuble introuvable (id: ${id})`, HttpStatus.NOT_FOUND);
    if (!createControllerDto.controllerTopic)
      throw new HttpException({ error: true, message: "Le topic du contrôleur est obligatoire." }, HttpStatus.BAD_REQUEST);
    // Un topic partagé rendrait la résolution des messages MQTT non déterministe
    if (this.systemService.findOneByAnyTopic(createControllerDto.controllerTopic))
      throw new HttpException({ error: true, message: `Le topic ${createControllerDto.controllerTopic} est déjà utilisé par un autre meuble ou contrôleur.` }, HttpStatus.CONFLICT);

    try {
      createControllerDto.system = system;
      const controller = await this.controllerService.create(createControllerDto);
      this.systemService.addController(system.id, controller);
      await this.stripeService.subscribeController(system, controller);
      console.log(systemLog(system.code), `Contrôleur ${controller.id} créé (topic: ${controller.controllerTopic}).`);
      return controller;
    } catch (error) {
      const message = `Echec de création du contrôleur pour le meuble ${system.code}: ${error.message}`;
      console.log(message);
      throw new HttpException(message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Modifie un contrôleur. Exposé ici et non sur `/controllers` pour la même raison que la
   * création: `ControllerModule` reste sans dépendance, et seul ce module dispose à la fois de
   * `ControllerService` et de `SystemService` — donc du cache que les handlers MQTT consultent.
   */
  @Patch(':id/controllers/:controllerId')
  @Roles(['SUPER_ADMIN'])
  async updateController(@Param('id') id: string, @Param('controllerId') controllerId: string, @Body() updateControllerDto: UpdateControllerDto) {
    const system = this.systemService.findOneById(+id);
    if (!system)
      throw new HttpException(`Meuble introuvable (id: ${id})`, HttpStatus.NOT_FOUND);
    const controller = system.controllers?.find((c) => c.id == +controllerId);
    if (!controller)
      throw new HttpException(`Contrôleur ${controllerId} introuvable sur le meuble ${system.code}.`, HttpStatus.NOT_FOUND);

    const newTopic = updateControllerDto.controllerTopic;
    const topicChanged = newTopic !== undefined && newTopic !== controller.controllerTopic;
    // Même contrôle qu'à la création: un topic partagé rendrait la résolution des messages non
    // déterministe. findOneByAnyTopic() trouverait le contrôleur lui-même si le topic est inchangé.
    if (topicChanged && this.systemService.findOneByAnyTopic(newTopic))
      throw new HttpException({ error: true, message: `Le topic ${newTopic} est déjà utilisé par un autre meuble ou contrôleur.` }, HttpStatus.CONFLICT);

    const previousTopic = controller.controllerTopic;
    try {
      await this.controllerService.update(controller.id, updateControllerDto);
      this.systemService.updateController(controller.id, updateControllerDto);
      // Le changement de topic n'a d'effet que si l'on quitte l'ancien et rejoint le nouveau:
      // sans cela le serveur resterait à l'écoute d'un topic que le matériel n'utilise plus.
      if (topicChanged) {
        this.stripeService.unsubscribeController(system, previousTopic);
        await this.stripeService.subscribeController(system, controller);
      }
      console.log(systemLog(system.code), `Contrôleur ${controller.id} modifié${topicChanged ? ` (topic: ${previousTopic} -> ${newTopic})` : ''}.`);
      return controller;
    } catch (error) {
      const message = `Echec de mise à jour du contrôleur ${controllerId}: ${error.message}`;
      console.log(message);
      throw new HttpException(message, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  /**
   * Supprime un contrôleur. Refusé s'il porte des casiers: l'historique des parties remonte
   * par game_sessions -> lockers -> controllers, le même motif que la suppression d'un meuble.
   */
  @Delete(':id/controllers/:controllerId')
  @Roles(['SUPER_ADMIN'])
  async removeController(@Param('id') id: string, @Param('controllerId') controllerId: string) {
    const system = this.systemService.findOneById(+id);
    if (!system)
      throw new HttpException(`Meuble introuvable (id: ${id})`, HttpStatus.NOT_FOUND);
    const controller = system.controllers?.find((c) => c.id == +controllerId);
    if (!controller)
      throw new HttpException(`Contrôleur ${controllerId} introuvable sur le meuble ${system.code}.`, HttpStatus.NOT_FOUND);
    if (controller.lockers?.length > 0)
      throw new HttpException({
        error: true,
        code: 'HAS_LOCKERS',
        message: `Suppression interdite: le contrôleur ${controller.id} porte ${controller.lockers.length} casier(s) et l'historique des parties en dépend.`
      }, HttpStatus.CONFLICT);
    try {
      const deleteResult = await this.controllerService.remove(controller.id);
      // Purge du cache et désabonnement: sans eux, le contrôleur supprimé continuerait de
      // répondre aux messages MQTT jusqu'au prochain redémarrage.
      this.systemService.removeController(controller.id);
      this.stripeService.unsubscribeController(system, controller.controllerTopic);
      console.log(systemLog(system.code), `Contrôleur ${controller.id} supprimé (topic: ${controller.controllerTopic}).`);
      return deleteResult;
    } catch (error) {
      const message = `Echec de suppression du contrôleur ${controllerId}: ${error.message}`;
      console.log(message);
      throw new HttpException(message, HttpStatus.INTERNAL_SERVER_ERROR);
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
