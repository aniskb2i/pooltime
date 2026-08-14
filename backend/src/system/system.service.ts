import { Injectable, OnModuleInit } from '@nestjs/common';
import { CreateSystemDto } from './dto/create-system.dto';
import { UpdateSystemDto } from './dto/update-system.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { System } from './entities/system.entity';
import { DeleteResult, Repository, UpdateResult } from 'typeorm';
import { LockerStatus, SystemProtocol, SystemSettings, SystemStatus } from 'src/types';
import { Locker } from 'src/locker/entities/locker.entity';
import { getRandomElement } from 'src/utils';
import { UpdateLockerDto } from 'src/locker/dto/update-locker.dto';
import { Controller } from 'src/controller/entities/controller.entity';
import { UpdateControllerDto } from 'src/controller/dto/update-controller.dto';

@Injectable()
export class SystemService implements OnModuleInit {

  private systems: System[] = [];
  private systemsLoaded: boolean = false;
  private loadingPromise: Promise<void> | null = null;

  constructor(
    @InjectRepository(System) private readonly systemRepository: Repository<System>
  ) { }

  async onModuleInit() {
    await this.loadSystems();
  }

  private async loadSystems(): Promise<void> {
    if (this.systemsLoaded) {
      return;
    }

    if (this.loadingPromise) {
      return this.loadingPromise;
    }

    this.loadingPromise = (async () => {
      this.systems = await this.systemRepository.find({
        relations: ['controllers', 'controllers.lockers', 'account'],
        //order: { controllers: { lockers: { code: 'asc' } } }
      });
      // Trier les lockers par code manuellement
      this.systems.map((system) => ({
        ...system,
        controllers: system.controllers.map((controller) => ({
          ...controller,
          lockers: controller.lockers.sort((a, b) => a.code - b.code),
        })),
      }));
      this.systemsLoaded = true;
      console.log(`SystemService: Loaded ${this.systems.length} systems from database`);
    })();

    return this.loadingPromise;
  }

  async ensureSystemsLoaded(): Promise<void> {
    if (!this.systemsLoaded) {
      await this.loadSystems();
    }
  }

  async create(createSystemDto: CreateSystemDto): Promise<System> {
    const system = await this.systemRepository.save(createSystemDto);
    // Le meuble est rechargé avec exactement les mêmes relations que loadSystems(): le cache est lu
    // en synchrone par les handlers MQTT, qui déréférencent system.controllers et system.account.
    // Empiler l'entité renvoyée par save() y laisserait ces relations indéfinies.
    const createdSystem = await this.systemRepository.findOne({
      where: { id: system.id },
      relations: ['controllers', 'controllers.lockers', 'account']
    });
    this.systems.push(createdSystem);
    return createdSystem;
  }

  findAll(): System[] {
    return this.systems;
  }

  /**
   * Un meuble est exploitable s'il est activé ET non retiré.
   * `enabled !== false` et non `enabled === true`: les lignes existantes dont la colonne
   * serait nulle restent exploitables au lieu d'être coupées silencieusement.
   */
  isOperational(system: System): boolean {
    return !!system && system.enabled !== false && system.status !== SystemStatus.RETIRED;
  }

  findAllOperational(): System[] {
    return this.systems.filter((system) => this.isOperational(system));
  }

  findByAccount(accountId: number): System[] {
    return this.systems.filter((system) => { return system.account.id == accountId });
  }

  /**
   * Topic sur lequel publier une commande à destination d'une entité (dispositif ou contrôleur).
   * Le protocole nextpool sépare les sens: la base stockée en base de données ne suffit plus,
   * il faut lui ajouter le suffixe. Le legacy publie sur la base elle-même.
   */
  commandTopic(system: System, base: string): string {
    if (!base) return base;
    return system?.protocol === SystemProtocol.NEXTPOOL ? `${base}/action` : base;
  }

  /** Topic auquel s'abonner pour recevoir les événements d'une entité. */
  eventTopic(system: System, base: string): string {
    if (!base) return base;
    return system?.protocol === SystemProtocol.NEXTPOOL ? `${base}/event` : base;
  }

  /** Tous les topics à écouter pour un meuble: son dispositif et chacun de ses contrôleurs. */
  eventTopics(system: System): string[] {
    return [
      ...(system.controllers?.map((controller) => this.eventTopic(system, controller.controllerTopic)) || []),
      this.eventTopic(system, system.deviceTopic)
    ].filter(Boolean);
  }

  /**
   * Un topic reçu correspond-il à cette base ? On accepte la base nue autant que ses deux formes
   * suffixées, afin que les appelants qui passent déjà une valeur stockée continuent de résoudre.
   */
  private topicMatches(system: System, base: string, topic: string): boolean {
    if (!base || !topic) return false;
    return topic === base
      || topic === this.eventTopic(system, base)
      || topic === this.commandTopic(system, base);
  }

  findOneById(id: number): System {
    return this.systems.find((system) => { return system.id == id });
  }

  findOneByCode(code: string): System {
    return this.systems.find((s) => { return s.code == code });
  }

  findOneByControllerTopic(controllerTopic: string): System {
    return this.systems.find(system =>
      system.controllers?.some(controller =>
        this.topicMatches(system, controller.controllerTopic, controllerTopic)
      )
    );
  }

  findOneByDeviceTopic(deviceTopic: string): System {
    return this.systems.find((system) => this.topicMatches(system, system.deviceTopic, deviceTopic));
  }

  findOneByControllerId(controllerId: number): System {
    return this.systems.find((system) => system.controllers?.some((controller) => controller.id == controllerId));
  }

  /**
   * Retrouve le meuble propriétaire d'un topic, qu'il s'agisse du topic du dispositif
   * ou de celui d'un de ses contrôleurs. Utilisé pour filtrer en amont les messages MQTT
   * d'un meuble désactivé dont le matériel serait encore alimenté.
   */
  findOneByAnyTopic(topic: string): System {
    return this.systems.find(system =>
      this.topicMatches(system, system.deviceTopic, topic) ||
      system.controllers?.some(controller => this.topicMatches(system, controller.controllerTopic, topic))
    );
  }

  findOneByTerminalId(id: string): System {
    return this.systems.find((s) => { return s.terminalId == id });
  }

  findOneByLockerId(id: number): System {
    return this.systems.find((s) => s.controllers.some(c => c.lockers.some(l => l.id == id)));
  }

  findLockerByCodeAndController(lockerCode: number, controllerId: number): Locker {
    const system = this.systems.find(system => system.controllers.some(controller => controller.id == controllerId));
    if (!system) return null;
    const lockers = system.controllers.flatMap(controller => controller.lockers);
    return lockers.find(locker => locker.code == lockerCode);
  }

  findLockerByLockerId(lockerId: number): Locker {
    const system = this.findOneByLockerId(lockerId);
    if (!system) return null;
    const lockers = system.controllers.flatMap(controller => controller.lockers);
    return lockers.find(locker => locker.id == lockerId);
  }

  async update(id: number, updateSystemDto: UpdateSystemDto): Promise<System> {
    // Vérifier si le système existe
    const existingSystem = this.findOneById(id);
    if (!existingSystem) {
      throw new Error(`System with ID ${id} not found.`);
    }
    // Aucun ValidationPipe global n'est configuré: le corps de la requête arrive tel quel, sans
    // filtrage par le DTO. On ne retient donc que les colonnes réellement connues de l'entité,
    // sinon repository.update() lève une EntityPropertyNotFoundError sur le premier champ étranger.
    const columnNames = this.systemRepository.metadata.columns.map((column) => column.propertyName);
    const entries = Object.entries(updateSystemDto).filter(([, value]) => value !== undefined);
    const changes = entries.filter(([key]) => columnNames.includes(key));
    const ignoredKeys = entries.filter(([key]) => !columnNames.includes(key)).map(([key]) => key);
    if (ignoredKeys.length > 0)
      console.warn(`SystemService.update(${id}): champs ignorés car absents de l'entité System: ${ignoredKeys.join(', ')}`);
    if (changes.length === 0)
      return existingSystem;

    const updateResult = await this.systemRepository.update(id, Object.fromEntries(changes));
    if (updateResult.affected == 1) {
      // Ne recopier dans le cache que les champs réellement fournis: un champ absent du DTO
      // ne doit pas écraser la valeur en mémoire. La mise à jour se fait sur place pour que
      // toutes les références déja détenues (handlers MQTT, sessions en cours) voient le
      // nouvel état, et que les relations (controllers, lockers, account) soient préservées.
      changes.forEach(([key, value]) => existingSystem[key] = value);
      return existingSystem;
    }
    return null;
  }

  /**
   * Met un meuble hors exploitation sans rien supprimer: l'historique reste atteignable par
   * game_sessions -> lockers -> controllers -> systems, et les rapports continuent de l'agréger.
   * @param retire true = retrait définitif (statut 'retired'), false = hors service réversible.
   */
  async deactivate(id: number, options: { retire?: boolean } = {}): Promise<System> {
    const updateSystemDto = new UpdateSystemDto();
    updateSystemDto.enabled = false;
    if (options.retire) {
      updateSystemDto.status = SystemStatus.RETIRED;
      updateSystemDto.retiredAt = new Date();
    }
    return await this.update(id, updateSystemDto);
  }

  /**
   * Remet un meuble en exploitation, y compris après un retrait effectué par erreur.
   */
  async activate(id: number): Promise<System> {
    const updateSystemDto = new UpdateSystemDto();
    updateSystemDto.enabled = true;
    updateSystemDto.status = SystemStatus.FUNCTIONAL;
    updateSystemDto.retiredAt = null;
    return await this.update(id, updateSystemDto);
  }

  async remove(id: number): Promise<DeleteResult> {
    const deleteResult = await this.systemRepository.delete(id);
    // Sans cette purge, un meuble supprimé en base resterait actif dans le cache mémoire
    // et continuerait de répondre aux messages MQTT jusqu'au prochain redémarrage.
    if (deleteResult.affected > 0)
      this.systems = this.systems.filter((system) => system.id !== id);
    return deleteResult;
  }

  istAvailableLocker(system: System): boolean {
    return system.controllers.some(controller => controller.lockers.some(l => l.status === LockerStatus.FREE && l.full && l.enabled === true));
  }

  getAvailableRandomLocker(system: System): Locker {
    let availableLockers = system.controllers.flatMap(controller => controller.lockers.filter(locker => locker.enabled && locker.full && locker.status == LockerStatus.FREE));
    if (availableLockers.length == 0) return null;
    if (availableLockers.length == 1) return availableLockers[0];
    else return getRandomElement(availableLockers);
  }

  async getSystemSettingsById(id: number): Promise<SystemSettings> {
    const system = await this.systemRepository.findOne({ where: { id: id } });
    return {
      reservedAmountValue: system.reservedAmountValue,
      minAmountValue: system.minAmountValue,
      unitAmountValue: system.unitAmountValue,
      sessionMinDuration: system.sessionMinDuration,
      sessionMaxDuration: system.sessionMaxDuration,
      preSessionDelay: system.preSessionDelay,
      postSessionDelay: system.postSessionDelay,
      enableSessions: system.enableSessions,
      enableCapture: system.enableCapture,
    }
  }

  /**
   * Ajoute un contrôleur au cache mémoire. Sans cela, un contrôleur créé n'apparaitrait dans
   * GET /systems qu'après redémarrage, et addLocker() ne le trouverait pas: le casier serait
   * enregistré en base mais invisible du reste de l'application.
   */
  addController(systemId: number, controller: Controller) {
    const system = this.findOneById(systemId);
    if (!system) {
      console.warn(`SystemService.addController: meuble ${systemId} introuvable dans le cache.`);
      return;
    }
    // Les handlers MQTT parcourent controller.lockers en synchrone: le tableau doit exister.
    system.controllers = [...(system.controllers || []), { ...controller, lockers: controller.lockers || [] }];
    console.log(`Contrôleur ${controller.id} (topic: ${controller.controllerTopic}) ajouté au meuble ${system.code}`);
  }

  findControllerById(controllerId: number): Controller {
    return this.systems.flatMap((system) => system.controllers || []).find((controller) => controller.id == controllerId);
  }

  /**
   * Applique une modification de contrôleur au cache mémoire, **sur place** — même raison que
   * `updateLocker()`: les handlers MQTT détiennent des références directes à ces objets. Sans cela,
   * un mappage modifié ne serait pris en compte qu'au prochain redémarrage.
   */
  updateController(controllerId: number, changes: UpdateControllerDto) {
    const controller = this.findControllerById(controllerId);
    if (!controller) {
      console.warn(`SystemService.updateController: contrôleur ${controllerId} introuvable dans le cache.`);
      return;
    }
    const fields: (keyof UpdateControllerDto & keyof Controller)[] = ['controllerTopic', 'lockerMapping', 'scaleMapping', 'ledMapping'];
    fields.forEach((field) => {
      if (changes[field] !== undefined)
        (controller as any)[field] = changes[field];
    });
  }

  /**
   * Retire un contrôleur du cache mémoire. Sans cette purge, un contrôleur supprimé en base
   * continuerait de répondre aux messages MQTT jusqu'au prochain redémarrage — exactement le
   * défaut corrigé sur `remove()` pour les meubles.
   */
  removeController(controllerId: number) {
    const system = this.findOneByControllerId(controllerId);
    if (!system) return;
    system.controllers = system.controllers.filter((controller) => controller.id != controllerId);
  }

  addLocker(controllerId: number, locker: Locker) {
    this.systems = this.systems.map(system =>
      system.controllers.some(controller => controller.id == controllerId) ?
        {
          ...system,
          controllers: system.controllers.map(controller =>
            controller.id == controllerId ?
              {
                ...controller,
                lockers: [...controller.lockers, locker],
              } :
              controller
          )
        } :
        system
    );
    console.log("Locker added successfully");
  }

  /**
   * Applique une modification de casier au cache mémoire, **sur place** — comme le fait `update()`
   * pour un meuble, et pour la même raison: les handlers MQTT, les sessions en cours et l'ouverture
   * manuelle détiennent des références directes à ces objets (`controller.lockers`, `locker`).
   * L'implémentation précédente reconstruisait `this.systems` par recopie, ce qui rendait obsolète,
   * sans le signaler, toute référence déjà obtenue — y compris le `controller` que le handler MQTT
   * traverse d'un casier à l'autre au sein d'une même trame.
   *
   * Seuls les champs réellement fournis sont recopiés. C'est ce qui manquait: `rawEmpty` était
   * écrasé par `lockerData.rawEmpty` — donc par `undefined` sur une simple mise à jour d'état —
   * et `blinkColorCode` l'était sans condition. Le cache perdait ainsi son repère « vide » dès la
   * première pesée, et `closestVariable()` ne pouvait plus conclure qu'un casier était vide.
   */
  updateLocker(lockerData: UpdateLockerDto) {
    const locker = this.findLockerByLockerId(lockerData.id);
    if (!locker) return; // Casier inconnu du cache: rien à faire

    // Liste explicite: le DTO peut porter des clés étrangères à l'entité (controllerId, controller),
    // qui n'ont rien à faire dans le cache.
    const fields: (keyof UpdateLockerDto & keyof Locker)[] = [
      'code', 'full', 'opened', 'status', 'enabled', 'direction',
      'lastOpenDatetime', 'lastCloseDatetime',
      'rawEmpty', 'rawMinusOne', 'rawFull', 'rawPlusOne', 'blinkColorCode'
    ];
    fields.forEach((field) => {
      if (lockerData[field] !== undefined)
        (locker as any)[field] = lockerData[field];
    });
  }

  /**
   * Retrouve, dans un meuble déjà résolu, le contrôleur correspondant à un topic reçu.
   * À utiliser systématiquement plutôt qu'une égalité stricte sur `controllerTopic`: en mode
   * nextpool le topic entrant porte le suffixe `/event` alors que la base stocke le topic nu,
   * si bien qu'une comparaison directe échoue toujours alors que le meuble, lui, a été trouvé.
   */
  findControllerInSystemByTopic(system: System, topic: string): Controller | undefined {
    return system?.controllers?.find(
      controller => this.topicMatches(system, controller.controllerTopic, topic)
    );
  }

  findControllerByTopic(controllerTopic: string): Controller | undefined {
    for (const system of this.systems) {
      const controller = this.findControllerInSystemByTopic(system, controllerTopic);
      if (controller) {
        return controller;
      }
    }
    return undefined;
  }

  findControllerByLockerId(system: System, lockerId: number) {
    for (const controller of system.controllers) {
      if (controller.lockers.some(locker => locker.id == lockerId))
        return controller;
    }
    return null; // Si aucun contrôleur correspondant n'est trouvé
  }

  findLockerByControllerTopicAndCode(controllerTopic: string, lockerCode: number) {
    for (const system of this.systems) {
      const controller = this.findControllerInSystemByTopic(system, controllerTopic);
      if (controller && controller.lockers.some(l => l.code == lockerCode))
        return controller.lockers.find(l => l.code == lockerCode);
    }
    return null; // Si aucun casier correspondant n'est trouvé
  }

}
