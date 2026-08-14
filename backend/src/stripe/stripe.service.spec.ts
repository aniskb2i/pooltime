import { Subject } from 'rxjs';
import { StripeService } from './stripe.service';
import { SystemService } from 'src/system/system.service';
import { ButtonOrder, SessionStartMode, SystemProtocol } from 'src/types';

/**
 * Filet de sécurité de l'extraction du `MqttService`.
 *
 * Ce test ne vérifie aucune règle métier: il **fige les trames émises** sur le broker pour les
 * chemins qui pilotent réellement le matériel. L'extraction du transport doit le laisser passer
 * sans modification — c'est la seule preuve disponible qu'elle est à iso-comportement, faute
 * d'environnement de test raccordé à un broker.
 *
 * Le scaffolding `nest g resource` qu'il remplace ne vérifiait que `toBeDefined()`.
 */
describe('StripeService — trames émises sur le broker', () => {

  let service: StripeService;
  let published: { topic: string, payload: string }[];
  let systemService: SystemService;

  /** Meuble existant: un topic unique par entité, utilisé dans les deux sens. */
  const legacySystem: any = {
    id: 1,
    code: 'SYS_LEGACY',
    protocol: SystemProtocol.LEGACY,
    deviceTopic: 'topic_device_legacy',
    enabled: true,
    status: 'functional',
    sessionStartMode: SessionStartMode.BUTTONS,
    buttonsOrder: ButtonOrder.OK_CANCEL,
    controllerSoftwareVersion: 2,
    controllers: [{
      id: 10,
      controllerTopic: 'topic_ctrl_legacy',
      lockers: [
        { id: 101, code: 1, opened: false, full: true },
        { id: 102, code: 2, opened: true, full: false },
      ]
    }]
  };

  /** Meuble nextpool: sens séparés, `<base>/action` en commande. */
  const nextpoolSystem: any = {
    id: 2,
    code: 'SYS_NEXTPOOL',
    protocol: SystemProtocol.NEXTPOOL,
    deviceTopic: 'nextpool/devices/aabbcc',
    enabled: true,
    status: 'functional',
    sessionStartMode: SessionStartMode.BUTTONS,
    buttonsOrder: ButtonOrder.OK_CANCEL,
    controllerSoftwareVersion: 2,
    controllers: [{
      id: 20,
      controllerTopic: 'nextpool/locker',
      lockers: [
        { id: 201, code: 1, opened: false, full: true },
        { id: 202, code: 2, opened: false, full: false },
      ]
    }]
  };

  beforeEach(() => {
    systemService = new SystemService(null as any);
    (systemService as any).systems = [legacySystem, nextpoolSystem];

    published = [];
    // Doublure de transport: seule la publication est observée, le reste est inerte.
    const mqttService: any = {
      connect: () => undefined,
      isConnected: () => true,
      publish: (topic: string, payload: any) => published.push({ topic, payload: payload.toString() }),
      subscribe: () => undefined,
      unsubscribe: () => undefined,
      messages$: new Subject(),
      connected$: new Subject(),
      errors$: new Subject(),
    };

    service = new StripeService(
      { get: () => undefined } as any, // ConfigService
      mqttService,
      null as any, null as any,        // AccountService, SystemService (remplacé ci-dessous)
      null as any, null as any, null as any, null as any, null as any, null as any
    );
    (service as any).systemService = systemService;
  });

  describe('openLocker()', () => {
    it('publie {gache} sur le topic du contrôleur pour un meuble existant', () => {
      service.openLocker(101);
      expect(published).toEqual([{ topic: 'topic_ctrl_legacy', payload: '{"gache":1}' }]);
    });

    it('publie {gache} sur <base>/action pour un meuble nextpool', () => {
      service.openLocker(201);
      expect(published).toEqual([{ topic: 'nextpool/locker/action', payload: '{"gache":1}' }]);
    });

    it('utilise la forme {action,value} quand controllerSoftwareVersion vaut 1', () => {
      const previous = legacySystem.controllerSoftwareVersion;
      legacySystem.controllerSoftwareVersion = 1;
      service.openLocker(102);
      legacySystem.controllerSoftwareVersion = previous;
      expect(published).toEqual([{ topic: 'topic_ctrl_legacy', payload: '{"action":"open","value":2}' }]);
    });
  });

  describe('updateControllerLeds()', () => {
    it('émet un tableau inversé précédé de 0 pour un meuble existant', () => {
      service.updateControllerLeds(legacySystem.controllers[0]);
      // Casier 2 ouvert et vide -> 2, casier 1 fermé et plein -> 7, dans l'ordre décroissant des codes
      expect(published).toEqual([{ topic: 'topic_ctrl_legacy', payload: '{"ledrvb":[0,2,7]}' }]);
    });

    it('émet un objet indexé par code de casier pour un meuble nextpool', () => {
      service.updateControllerLeds(nextpoolSystem.controllers[0]);
      // Casier 1 fermé et plein -> blanc (7, identique sur les deux firmwares) ; casier 2 fermé et
      // vide -> vert, codé 4 sur nextpool et 2 sur le parc existant: les deux firmwares échangent
      // les codes du rouge et du vert.
      expect(published).toEqual([{ topic: 'nextpool/locker/action', payload: '{"ledrvb":{"1":7,"2":4}}' }]);
    });

    it('applique les cinq couleurs selon l\'état du casier, par ordre de priorité', () => {
      const cas: [string, any, number][] = [
        // [intention, état du casier, code attendu sur un meuble existant]
        ['désactivé: éteint, quoi qu\'il arrive', { code: 1, enabled: false, opened: true, full: true }, 0],
        ['hors service: éteint', { code: 1, enabled: true, status: 'damaged', full: true }, 0],
        ['ouvert et plein: rouge', { code: 1, enabled: true, opened: true, full: true }, 4],
        ['ouvert et vide: vert', { code: 1, enabled: true, opened: true, full: false }, 2],
        ['fermé et réservé: bleu', { code: 1, enabled: true, opened: false, status: 'reserved', full: true }, 1],
        ['fermé et plein: blanc', { code: 1, enabled: true, opened: false, full: true }, 7],
        ['fermé et vide: vert', { code: 1, enabled: true, opened: false, full: false }, 2],
      ];
      cas.forEach(([intention, locker, attendu]) => {
        published = [];
        const controller: any = { id: 10, controllerTopic: 'topic_ctrl_legacy', lockers: [locker] };
        legacySystem.controllers = [controller];
        service.updateControllerLeds(controller);
        expect([intention, published[0].payload]).toEqual([intention, `{"ledrvb":[0,${attendu}]}`]);
      });
    });

    it('code la même couleur différemment selon le protocole', () => {
      const ouvertEtPlein: any = { id: 999, code: 1, opened: true, full: true }; // -> rouge
      const legacyController: any = { id: 10, controllerTopic: 'topic_ctrl_legacy', lockers: [ouvertEtPlein] };
      const nextpoolController: any = { id: 20, controllerTopic: 'nextpool/locker', lockers: [ouvertEtPlein] };
      legacySystem.controllers = [legacyController];
      nextpoolSystem.controllers = [nextpoolController];

      service.updateControllerLeds(legacyController);
      service.updateControllerLeds(nextpoolController);

      expect(published).toEqual([
        { topic: 'topic_ctrl_legacy', payload: '{"ledrvb":[0,4]}' },
        { topic: 'nextpool/locker/action', payload: '{"ledrvb":{"1":2}}' },
      ]);
    });
  });

  describe('initSystemState()', () => {
    it('interroge les contacts immédiatement, sur le topic de commande', () => {
      // Minuteurs simulés: la seconde interrogation est programmée à 5 s et laisserait sinon un
      // handle ouvert derrière la suite de tests.
      jest.useFakeTimers();
      service.initSystemState(legacySystem);
      expect(published).toEqual([{ topic: 'topic_ctrl_legacy', payload: '{"gache":""}' }]);
      jest.clearAllTimers();
      jest.useRealTimers();
    });
  });

  describe('resetScreen()', () => {
    it('appelle l\'image stockée du meuble existant selon l\'ordre des boutons', () => {
      service.resetScreen(legacySystem);
      expect(published).toEqual([{ topic: 'topic_device_legacy', payload: '{"affiche_img_nom":"welcome3.jpg"}' }]);
    });
  });

  // Non couvert volontairement: l'écran d'accueil nextpool, qui est asynchrone et écrit un fichier
  // sur le disque avant de publier une URL. Il ne passe par aucun chemin que l'extraction modifie.
});
