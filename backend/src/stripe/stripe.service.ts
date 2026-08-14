import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import moment from 'moment';
import { AccountService } from 'src/account/account.service';
import { CardService } from 'src/card/card.service';
import { SystemService } from 'src/system/system.service';
import { UpdateGameSessionDto } from 'src/game-session/dto/update-game-session.dto';
import { GameSession } from 'src/game-session/entities/game-session.entity';
import { GameSessionService } from 'src/game-session/game-session.service';
import { ImageService } from 'src/image.service';
import { Locker } from 'src/locker/entities/locker.entity';
import { LockerService } from 'src/locker/locker.service';
import { PaymentMethodService } from 'src/payment-method/payment-method.service';
import { CreatePaymentDto } from 'src/payment/dto/create-payment.dto';
import { PaymentService } from 'src/payment/payment.service';
import { ButtonOrder, CardStatus, LockerStatus, RunningSession, SessionStartMode, SessionStatus, SystemProtocol } from 'src/types';
import { calculateAmount, cardErrorsMapping, closestVariable, getCurrentDatetime, getDateTime, interpolate, sortArrayByAttribute, systemLog } from 'src/utils';
import Stripe from 'stripe';
import { System } from 'src/system/entities/system.entity';
import { Controller } from 'src/controller/entities/controller.entity';
import { MqttService } from 'src/mqtt/mqtt.service';
import { Canvas } from 'canvas';

/** Couleur voulue pour la LED d'un casier, indépendamment du codage propre à chaque firmware. */
type LockerLedColor = 'vert' | 'rouge' | 'bleu' | 'blanc' | 'eteint';

@Injectable()
export class StripeService implements OnModuleInit {

  private runningSessions: RunningSession[];
  private systemLocks: Map<number, boolean>;
  private pendingLockers = new Map<number, { resolve: (value: boolean) => void; timeout: NodeJS.Timeout; promise: Promise<boolean>; startedAt: number }>();
  private blinkingLockers: Map<number, number>;
  private SYSTEM_LOCK_TIMEOUT = 3000;
  // Les trames d'état nextpool sont répétitives (une par carte toutes les ~15 s). Cet ensemble ne
  // sert qu'à ne signaler une anomalie de pesée qu'à son apparition et à son retour à la normale,
  // au lieu de la répéter indéfiniment. Il ne porte aucun état métier.
  private balanceAnomalies = new Set<string>();
  /**
   * Temps de repos imposé entre l'ouverture d'une gâche et la pesée suivante, sur le même
   * contrôleur. Deux raisons, toutes deux tirées du guide nextpool: la gâche est une bobine, sa
   * commutation induit des pics sur les lignes de mesure et rien ne doit être décidé dans la
   * seconde qui suit ; et la carte reste **sourde ~0,8 s** pendant une ouverture, si bien qu'une
   * commande émise pendant ce laps est perdue sans notification (ni QoS 1, ni rétention).
   * 1500 ms garde une marge sur cette seconde.
   */
  private BALANCE_SETTLE_DELAY = 1500;
  private lastGacheCommandAt = new Map<number, number>();
  /**
   * Codes couleur des LEDs de casier, **par protocole**.
   *
   * Les deux firmwares n'interprètent pas le même nombre de la même façon: sur nextpool, le rouge
   * et le vert sont **échangés** par rapport au parc existant — constaté en clientèle le
   * 2026-08-14, un casier attendu vert s'allumant rouge et inversement. Tout se passe comme si les
   * deux premiers bits du masque étaient lus dans l'ordre inverse, ce qui laisse le blanc (7) et
   * l'éteint (0) inchangés: parmi les couleurs que le serveur émet, seules ces deux-là diffèrent.
   *
   * Les valeurs `legacy` sont celles en service depuis toujours et ne doivent pas bouger. Les
   * valeurs `nextpool` sont **déduites de l'observation**, non d'une documentation: si le firmware
   * publie un jour sa table, c'est ici et nulle part ailleurs qu'elle se corrige.
   */
  private readonly LED_COLOR_CODES: Record<string, Record<LockerLedColor, number>> = {
    [SystemProtocol.LEGACY]: { rouge: 4, vert: 2, bleu: 1, blanc: 7, eteint: 0 },
    [SystemProtocol.NEXTPOOL]: { rouge: 2, vert: 4, bleu: 1, blanc: 7, eteint: 0 },
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly mqttService: MqttService,
    private readonly accountService: AccountService,
    private readonly systemService: SystemService,
    private readonly lockerService: LockerService,
    private readonly gameSessionService: GameSessionService,
    private readonly cardService: CardService,
    private readonly paymentService: PaymentService,
    private readonly paymentMethodService: PaymentMethodService,
    private readonly imageService: ImageService
  ) { }

  async onModuleInit() {
    this.runningSessions = [];
    this.systemLocks = new Map<number, boolean>();
    this.displayRunningSessions();

    // Ensure SystemService has loaded systems from database
    await this.systemService.ensureSystemsLoaded();

    // Charger les systèmes avant de se connecter au MQTT
    const systems = this.systemService.findAll();
    if (!systems || systems.length === 0) {
      console.log("Aucun système configuré pour la connexion MQTT");
      return;
    }

    console.log(`Initializing MQTT connection for ${systems.length} systems...`);

    // Le transport est ouvert ici, et non par MqttService lui-même, pour garantir que les meubles
    // sont chargés avant le premier abonnement. `connected$` étant un ReplaySubject, l'ordre des
    // deux appels ci-dessous n'a de toute façon pas d'importance.
    this.mqttService.connect();

    this.mqttService.connected$.subscribe(() => {
      console.log('Mqtt client Connected');
      const systems = this.systemService.findAllOperational();
      console.log('systems', systems.length);
      const ignoredSystems = this.systemService.findAll().filter(s => !this.systemService.isOperational(s));
      if (ignoredSystems.length > 0)
        console.log(`Meubles hors exploitation, non abonnés: ${ignoredSystems.map(s => `${s.code} (statut: ${s.status}, activé: ${s.enabled})`).join(', ')}`);
      if (!systems || systems.length === 0) {
        console.log("Aucun système opérationnel pour la connexion MQTT");
        return;
      }
      console.log(`Subscribing to topics of ${systems.length} systems...`);
      systems.forEach(system => {
        this.resetScreen(system);
        this.initSystemState(system);
        const topics = this.systemService.eventTopics(system);
        this.mqttService.subscribe(topics, (err) => {
          if (err) {
            console.log(`Failed to subscribe to topics ${topics}, Erreur`, err);
          }
        });
        console.log("Listening to topics", topics.join(','));
      });
    });

    this.mqttService.messages$.subscribe(async ({ topic, payload }) => {
      //console.log(`Message received:Topic: ${topic}, type: ${typeof (payload)}`);
      try {
        // Filet de sécurité: un meuble hors service ne doit plus rien piloter, même si son
        // matériel est encore alimenté et publie (reconnexion, messages retenus, désabonnement raté).
        const owningSystem = this.systemService.findOneByAnyTopic(topic);
        if (owningSystem && !this.systemService.isOperational(owningSystem)) {
          console.warn(`MQTT: message ignoré, meuble ${owningSystem.code} hors exploitation (statut: ${owningSystem.status}), topic: ${topic}`);
          return;
        }
        if (payload.buffer.byteLength < 1024) {
          const json = JSON.parse(payload.toString());
          if (json.event) {
            // Les boutons arrivent selon le meuble sur le topic du contrôleur (legacy) ou sur celui
            // du dispositif (nextpool): on résout donc par n'importe lequel des topics du meuble.
            const system = this.systemService.findOneByAnyTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic: ${topic}`);
              return;
            }
            //console.log(`Event: ${json.event}`);
            switch (json.event) {
              // Les deux boutons concernent le meuble entier: aucun contrôleur n'est nécessaire
              case "esp_call":
                this.handleActionEvent(system, "button_press", "esp_call");
                break;
              case "esp_cancel":
                console.log(getDateTime(), `[${system.code}]`, "Bouton Cancel appuyé...");
                this.handleActionEvent(system, "button_press", "esp_cancel");
                break;
              // Les évènements suivants portent sur des casiers: le contrôleur est indispensable
              case "weights":
              case "opened":
              case "closed": {
                const controller = this.systemService.findControllerByTopic(topic);
                if (!controller) {
                  console.warn(`MQTT: Contrôleur non trouvé dans le système ${system.code} pour le topic: ${topic}`);
                  return;
                }
                if (json.event === "weights")
                  await this.lockerService.updateStates(json.value, controller);
                else if (json.value)
                  //Casier n° json.value ouvert ou fermé
                  await (json.event === "opened"
                    ? this.handleOpenedLocker(json.value, controller)
                    : this.handleClosedLocker(json.value, controller));
                else
                  console.log(`Erreur évènement ${json.event} casier. code casier null.`);
                break;
              }
            }
          } else if (json.boot !== undefined) {
            const system = this.systemService.findOneByDeviceTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic device (boot): ${topic}`);
              return;
            }
            console.log(getDateTime(), `[${system.code}]`, `Dispositif démarré`, json);
            this.removeRunningSession(system.id);
            this.resetScreen(system);
            this.initSystemState(system);
            // Les couleurs de LED ne survivent pas au redémarrage d'une carte: sans cette
            // réapplication, les casiers resteraient éteints jusqu'au prochain changement d'état,
            // qui peut ne jamais venir sur un meuble au repos.
            system.controllers?.forEach((controller) => this.updateControllerLeds(controller));
          } else if (json.appui_bp1 !== undefined) {
            //console.log("Appui bouton 1 (rouge)...");
            //await this.handleRejectButton(controller);
          } else if (json.appui_bp2 !== undefined) {
            //console.log("Appui bouton 2 (bleu)...");
            //await this.handleAcceptButton(controller);
          } else if (json.touche_recu) {
            const system = this.systemService.findOneByDeviceTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic device (touche_recu): ${topic}`);
              return;
            }
            console.log(getDateTime(), `[${system.code}]`, json);
            this.handleActionEvent(system, "screen_touch", json.touche_recu);
          } else if (json.code_rfid) {
            const system = this.systemService.findOneByDeviceTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic device (code_rfid): ${topic}`);
              return;
            }
            console.log(getDateTime(), `[${system.code}]`, json);
            this.handleRfidCardDetected(system, json.code_rfid);
          }
          // Les trames d'état ne sont pas exclusives les unes des autres et ne peuvent donc pas
          // être chaînées en else-if: un battement de cœur nextpool porte à la fois etat_contacts
          // et etat_balances, et un retour d'ouverture (rep/gache) porte etat_contacts. Chaînés,
          // les seconds n'étaient jamais lus — d'où des poids figés entre deux redémarrages.
          const carriesState = json.hb !== undefined
            || json.etat_contacts !== undefined
            || json.etat_balances !== undefined
            || Object.keys(json)[0] === "rep/gache";
          if (carriesState) {
            const controller = this.systemService.findControllerByTopic(topic);
            if (!controller) {
              console.warn(`MQTT: Contrôleur non trouvé pour le topic (trame d'état): ${topic}`);
              return;
            }
            if (json.hb !== undefined)
              console.log(getDateTime(), `[${owningSystem?.code}]`,
                `Battement de cœur ${json.hb}, carte ${json.bank}, contrôleur ${controller.id} (en ligne: ${json.online}, rssi: ${json.rssi}, uptime: ${this.formatUptime(json.uptime_s)})`);
            if (json.etat_contacts !== undefined || Object.keys(json)[0] === "rep/gache")
              //this.updateLockersState(controller, json.etat_contacts || Object.values(json)[0]);
              await this.updateLockersContacts(controller, json.etat_contacts || Object.values(json)[0]);
            if (json.etat_balances !== undefined)
              await this.updateBalances(controller, json.etat_balances);
            // Après traitement seulement: on journalise l'état du **cache**, celui-là même que
            // l'écran des casiers affiche. Une divergence entre cette ligne et la trame reçue
            // ci-dessus se lit alors directement, sans avoir à interroger la base.
            if (json.hb !== undefined)
              console.log(getDateTime(), `[${owningSystem?.code}]`, `État après traitement — ${this.describeLockers(controller, json)}`);
          }
          if (Object.keys(json)[0] === "rep/balance") {
            const system = this.systemService.findOneByControllerTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic controller (rep/balance): ${topic}`);
              return;
            }
            const controller = this.systemService.findControllerInSystemByTopic(system, topic);
            if (!controller) {
              console.warn(`MQTT: Contrôleur non trouvé dans le système ${system.code} (rep/balance): ${topic}`);
              return;
            }
            console.log(`Contrôleur ${controller.id}, rep/balance: ${json.valeur}`)
            // `valide` n'existe que sur le firmware nextpool: absent, la mesure est réputée valable.
            await this.handleBalanceUpdate(controller, Object.values(json)[0] as number, json.valeur, json.valide);
          }
        }
      } catch (error) {
        console.error(`MQTT Message handling error for topic ${topic}:`, error);
      }
    });

    this.mqttService.errors$.subscribe((error) => {
      console.error("Echec de connexion au Broker MQTT", error);
    });

  }

  async handleActionEvent(system: System, type: string, value: any) {
    console.log(getDateTime(), `[${system.code}]`, `Action reçue ===> type: ${type}, value: ${value}`);
    if (!this.systemService.isOperational(system)) {
      console.warn(getDateTime(), `[${system.code}]`, `Action ignorée: meuble hors exploitation (statut: ${system.status})`);
      return;
    }
    // Les deux canaux d'interaction coexistent physiquement: seul le mode configuré fait foi.
    // Sur un meuble à boutons, un appui sur l'écran déclencherait une action réelle, et le verrou
    // anti-rebond ci-dessous ferait ensuite avaler l'appui légitime sur le bouton.
    if (system.sessionStartMode === SessionStartMode.BUTTONS && type === "screen_touch") {
      console.warn(getDateTime(), `[${system.code}]`, `Appui écran ignoré: le meuble est en mode boutons physiques.`);
      return;
    }
    if (this.systemLocks.get(system.id) === true) {
      console.log(getDateTime(), `[${system.code}]`, "System Locked...");
      return;
    }
    this.systemLocks.set(system.id, true); // Bloquer les autres événements

    try {
      if (type === "screen_touch") {
        if (value[0] <= 170)
          await this.handleAction(system, "ok");
        else if (value[0] > 205)
          await this.handleAction(system, "cancel");
      } else {
        if (value === "esp_call")
          await this.handleAction(system, "ok");
        else if (value === "esp_cancel")
          await this.handleAction(system, "cancel");
      }
    } finally {
      // Débloquer après la fin de l'opération async, avec un délai minimum anti-rebond
      setTimeout(() => {
        this.systemLocks.set(system.id, false);
      }, this.SYSTEM_LOCK_TIMEOUT);
    }
  }

  async handleAction(system: System, action: string) {
    try {
      const runningSession = this.getRunningSession(system.id);
      if (runningSession) {
        if (runningSession.mode === "start") {
          switch (runningSession.step) {
            case 0:
              console.log(getDateTime(), `[${system.code}]`, `Nouvelle partie étape 0`);
            case 1:
              console.log(getDateTime(), `[${system.code}]`, `Nouvelle partie étape 1`);
              if (action === "ok") {
                console.log(getDateTime(), `[${system.code}]`, "Confirmer: Lancer une nouvelle partie");
                if (runningSession.type === "credit")
                  await this.processPrepayment(system);
                else if (runningSession.type === "rfid")
                  await this.handleRfidNewGameSession(system, runningSession.code);
              } else if (action === "cancel") {
                console.log(getDateTime(), `[${system.code}]`, "Annuler nouvelle partie");
                this.removeRunningSession(system.id);
                this.resetScreen(system);
              }
              break;
            default:
              console.log("Confirmation ", runningSession);
              break;
          }
        } else {
          switch (runningSession.step) {
            case 1:
              if (action === "ok") {
                if (runningSession.type === "credit")
                  this.captureFinalPayment(system, runningSession.code);
                else
                  this.finishRfidSession(system, runningSession.code);
              } else if (action === "cancel") {
                this.removeRunningSession(system.id);
                this.resetScreen(system);
              }
              break;
            default:
              console.log("Annulation", runningSession);
              break;
          }
        }
      } else {
        this.displayImageOnDevice(system,"loading.jpg");
        await this.createSetupIntentWithoutCustomer(system);
        this.displayImageOnDevice(system,"payment.jpg");
      }
    } catch (error) {
      console.error('Error processing payment:', error);
      this.resetScreen(system);
    }
  }

  async startNewGameSession(system: System, type: string, code: string) {
    // Point de passage unique de tout démarrage de partie (carte bancaire et RFID)
    if (!this.systemService.isOperational(system)) {
      console.warn(getDateTime(), `[${system.code}]`, `Démarrage de partie refusé: meuble hors exploitation (statut: ${system.status})`);
      return;
    }
    const systemSettings = await this.systemService.getSystemSettingsById(system.id);
    if (systemSettings.enableSessions && systemSettings.enableSessions === true) {
      const isAvailableLocker = this.systemService.istAvailableLocker(system);
      if (isAvailableLocker === true) {
        this.addRunningSession(system.id, type, "start", 1, code);
        await this.displayTermsOfService(system, type);
      } else {
        const message = "Impossible de démarrer une session, Veuillez patientez...";
        await this.displayMessage(system, message);
        console.log(getDateTime(), `[${system.code}]`, "Aucun Casier libre !");
      }
    } else {
      this.displayMessage(system, "Désolés. Le lancement des parties de billard est actuellement indisponible");
    }
  }

  async createSetupIntentWithoutCustomer(system: System) {
    const stripe = await this.getStripeInstance(system.account.id);
    try {
      const setupIntent = await stripe.setupIntents.create({
        payment_method_types: ['card_present'], // Type de méthode de paiement pour terminal
        expand: ['payment_method'],
        usage: "on_session",
        metadata: {
          terminalId: system.terminalId
        }
      });
      console.log("Created Setup Intent", setupIntent.id);
      const confirmSetupIntent = await stripe.terminal.readers.processSetupIntent(
        system.terminalId,
        {
          setup_intent: setupIntent.id,
          //customer_consent_collected: true, deprecated and replaced by:,
          allow_redisplay: 'limited'
        }
      );
      //Si aucune session pendant 10 secondes annuler
      setTimeout(async () => {
        const runningSession = this.getRunningSession(system.id);
        if (!runningSession) {
          await this.safeCancelSetupIntent(stripe, setupIntent.id, system.code);
          await this.safeCancelAction(stripe, system);
          /*const updatedSetupIntent = await stripe.setupIntents.retrieve(setupIntent.id);
          if (updatedSetupIntent && (updatedSetupIntent.status === 'requires_payment_method'||updatedSetupIntent.status === ''))
            stripe.setupIntents.cancel(setupIntent.id);*/
        }
      }, 15000);
    } catch (error) {
      console.log("Create and confirm setup intent", error.message);
      await this.safeCancelAction(stripe, system);
    }
  }

  private async safeCancelSetupIntent(stripe: any, setupIntentId: string, systemCode: string) {
    try {
      const setupIntent: Stripe.SetupIntent = await stripe.setupIntents.retrieve(setupIntentId);
      const status = setupIntent?.status;
      //if (!['succeeded', 'canceled'].includes(status)) {
      if (setupIntent && (setupIntent.status === 'requires_payment_method' || setupIntent.status === 'requires_action')) {
        await stripe.setupIntents.cancel(setupIntentId);
        console.log(getDateTime(), `[${systemCode}]`, `SetupIntent ${setupIntentId} annulé avec succès.`);
      } else {
        console.log(getDateTime(), `[${systemCode}]`, `Aucune annulation nécessaire pour SetupIntent ${setupIntentId} (statut : ${status}).`);
      }
    } catch (error) {
      console.log(`Erreur lors de l'annulation sécurisée du SetupIntent ${setupIntentId} :`, error.message);
    }
  }

  private async safeCancelAction(stripe: any, system: System) {
    try {
      this.removeRunningSession(system.id);
      this.resetScreen(system);
      await stripe.terminal.readers.cancelAction(system.terminalId);
    } catch (cancelError) {
      console.warn(`Impossible d'annuler l'action en cours sur le terminal ${system.terminalId} :`, cancelError.message);
    }
  }

  async retriveFingerprint(system: System, paymentMethodId: string) {
    const stripe = await this.getStripeInstance(system.account.id);
    const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId);
    const fingerprint = paymentMethod.card.fingerprint;
    console.log("fingeeeeerprint:", fingerprint);
    const pendingSession = await this.gameSessionService.findPendingSessionByFingerPrint(fingerprint);
    if (pendingSession) {
      console.log(`Session de jeux en cours avec fingerprint=${fingerprint}`, pendingSession.id);
      this.addRunningSession(system.id, "credit", "end", 1, fingerprint);
      //this.updateRunningSession(controller.id, 1, fingerprint);
      await this.displayPendingSessionData(system, pendingSession);
    } else {
      this.startNewGameSession(system, "credit", fingerprint);
    }
  }

  private async handleRfidCardDetected(system: System, rfidCode: string) {
    const card = await this.cardService.findOneByRfidCode(rfidCode);
    if (card) {
      if (card.status == CardStatus.AVAILABLE) {
        this.startNewGameSession(system, "rfid", rfidCode);
      } else if (card.status === CardStatus.USED) {
        const gameSession = await this.gameSessionService.findPendingSessionByCard(card.id);
        if (gameSession) {
          this.addRunningSession(system.id, "rfid", "end", 1, rfidCode);
          this.displayPendingSessionData(system, gameSession);
        } else {
          this.displayMessage(system, "Impossible de démarrer une partie. Vériferz l'état de la carte.");
        }
      } else if (card.status === CardStatus.BLOCKED) {
        this.displayMessage(system, "Impossible de démarrer une partie. Cette carte est bloquée.");
      }
    } else {
      this.displayMessage(system, "Carte invalide ou non enregistrée");
    }
  }

  async processPrepayment(system: System) {
    try {
      const stripe = await this.getStripeInstance(system.account.id)
      //Create new Payment intent for prepayment 
      const paymentIntent = await stripe.paymentIntents.create({
        amount: system.reservedAmountValue * 100, //conversion euros en centimes
        currency: 'eur',
        capture_method: 'manual', // Capture manuel pour permettre une capture partielle
        //customer: customerId, // Associez le PaymentIntent au client
        payment_method_types: ['card_present'], // Utiliser 'card_present' pour les paiements via terminal
        metadata: {
          terminalId: system.terminalId,
          datetime: new Date().toLocaleDateString()
        }
      });
      const response = await stripe.terminal.readers.processPaymentIntent(
        system.terminalId,
        {
          payment_intent: paymentIntent.id,
          process_config: {
            allow_redisplay: 'limited'
          }
        }
      );
      console.log(getDateTime(), `Process payment intent response, terminal: ${response.id}, statut: ${response.status}`);
      this.updateRunningSession(system.id, 2);
      this.displayImageOnDevice(system,"payment.jpg");
      setTimeout(async () => {
        const pi = await stripe.paymentIntents.retrieve(paymentIntent.id);
        if (pi.status === 'requires_payment_method' || pi.status === 'processing' || pi.status === 'requires_action') {
          console.log(getDateTime(), `[${system.code}]`, `Process de lancement de jeux incomplet sur terminal ${system.terminalId}, payment intent: ${pi.id}`);
          stripe.paymentIntents.cancel(paymentIntent.id);
          await stripe.terminal.readers.cancelAction(system.terminalId);
          this.removeRunningSession(system.id);
          this.resetScreen(system);
        }
      }, 60000);
    } catch (e) {
      switch (e.type) {
        case 'StripeCardError':
          console.log(`A payment error occurred: ${e.message}`);
          break;
        case 'StripeInvalidRequestError':
          console.log('An invalid request occurred.');
          break;
        default:
          console.log('Another problem occurred, maybe unrelated to Stripe.', e.type + " " + e.message);
          break;
      }
    }
  }

  async handleNewGameSession(terminalId: string, paymentIntentId: string, fingerprint: string) {
    try {
      const system = this.systemService.findOneByTerminalId(terminalId);
      if (!system) {
        console.error(`Système non trouvé pour le terminal ID: ${terminalId}`);
        return;
      }
      // Le paiement a déja été encaissé côté Stripe: on ne crée pas de partie sur un meuble
      // hors exploitation, mais on trace de quoi rembourser manuellement.
      if (!this.systemService.isOperational(system)) {
        console.error(getDateTime(), `[${system.code}]`, `ATTENTION: encaissement reçu sur un meuble hors exploitation (statut: ${system.status}). Aucune partie créée. PaymentIntent ${paymentIntentId} à traiter manuellement (remboursement éventuel).`);
        return;
      }
      const runningSession = this.getRunningSession(system.id);
      console.log("Running credit card session", runningSession);
      if (runningSession.code !== fingerprint) {
        console.log(getDateTime(), `[${system.code}]`, "Paiement par autre carte ou mobile détecté...");
        console.log(`fingerprint1 = ${runningSession.code}, fingerprint2 = ${fingerprint}`);
        //Cancel payment intent
        const stripe = await this.getStripeInstance(system.account.id);
        await stripe.paymentIntents.cancel(paymentIntentId);
        this.displayMessage(system, `Paiement refusé : veuillez utiliser le même mode de paiement que celui enregistré lors de l'identification.`);
        this.removeRunningSession(system.id);
      } else {
        this.updateRunningSession(system.id, 3);
        const systemSettings = await this.systemService.getSystemSettingsById(system.id);
        const availableRandomLocker = this.systemService.getAvailableRandomLocker(system);
        if (availableRandomLocker) {
          await this.displayConfirmationMessage(system, availableRandomLocker.code);
          const date = new Date();
          const gameSession = await this.gameSessionService.create({
            locker: availableRandomLocker,
            fingerprint: fingerprint,
            stripePaymentIntentId: paymentIntentId,
            startDatetime: date,
            reservedAmount: systemSettings.reservedAmountValue,
            status: SessionStatus.PLAYING
          });
          if (gameSession) {
            const updateLockerStateResult = await this.lockerService.update(availableRandomLocker.id, { status: LockerStatus.RESERVED });
            if (updateLockerStateResult.affected > 0) {
              await this.openLocker(availableRandomLocker.id);
              this.removeRunningSession(system.id);
              this.displayLockerNumber(system, availableRandomLocker.code);
              this.blink(10000, 'green', system);
              setTimeout(() => {
                this.resetScreen(system);
              }, 10000);
            } else {
              this.displayMessage(system, "Failed to save data!");
            }
          } else {
            this.displayMessage(system, "Failed to save data!");
          }
        } else {
          this.displayMessage(system, "Aucun emplacement disponible");
        }
        this.removeRunningSession(system.id);
      }
    } catch (error) {
      console.error('Error retrieving fingerprint:', error);
      const system = this.systemService.findOneByTerminalId(terminalId);
      this.displayMessage(system, error.message);
    }
  }

  async handleRfidNewGameSession(system: System, rfidCode: string) {
    console.log(getDateTime(), `[${system.code}]`, `Nouvelle partie par carte RFID, rfid: ${rfidCode}`);
    try {
      const date = new Date();
      this.updateRunningSession(system.id, 2);
      const availableRandomLocker = this.systemService.getAvailableRandomLocker(system);
      if (availableRandomLocker) {
        console.log("Available locker", availableRandomLocker);
        const card = await this.cardService.findOneByRfidCode(rfidCode);
        console.log("RFID Card", card);
        const gameSession = await this.gameSessionService.create({
          locker: availableRandomLocker,
          card: card,
          startDatetime: date,
          status: SessionStatus.PLAYING
        });
        if (gameSession) {
          const updateLockerStateResult = await this.lockerService.update(availableRandomLocker.id, { status: LockerStatus.RESERVED });
          if (updateLockerStateResult.affected > 0) {
            await this.cardService.update(card.id, {
              status: CardStatus.USED
            });
            await this.openLocker(availableRandomLocker.id);
            this.displayLockerNumber(system, availableRandomLocker.code);
            this.blink(10000, 'green', system);
            setTimeout(() => {
              this.resetScreen(system);
            }, 10000);
          } else {
            this.displayMessage(system, "Une erreur est survenue. Réessayez plus tard!");
          }
        } else {
          this.displayMessage(system, "Une erreur est survenue. Réessayez plus tard!");
        }
        this.removeRunningSession(system.id);
      } else {
        this.displayMessage(system, "Aucun billard disponible actuellement. Veuillez réessayer plus tard!");
      }
    } catch (error) {
      console.log("Erreur lors de la création de session avec carte RFID", error.message);
    }
  }

  async finishRfidSession(system: System, rfidCode: string/*gameSession: GameSession, datetime: Date, settings: systemSettings*/) {
    const datetime = new Date();
    const gameSession = await this.gameSessionService.findPendingSessionByRfid(rfidCode);
    const settings = await this.systemService.getSystemSettingsById(system.id);
    const amount = calculateAmount(gameSession.startDatetime, datetime, settings);
    console.log("Calculated amount", amount);
    const UpdateResult = await this.gameSessionService.update(gameSession.id, {
      endDatetime: datetime,
      amount: amount.amount,
      duration: amount.duration,
      status: SessionStatus.PROCESSING,
    });
    await this.openLocker(gameSession.locker.id);
    await this.displayRfidRecapMessage(system, `Vous avez joué ${amount.hours} heures et ${amount.minutes} minutes. Montant à payer: ${amount.amount} €. Merci de retourner le plateau de billard et fermer le casier n° ${gameSession.locker.code}`);
    await this.lockerService.update(gameSession.locker.id, {
      status: LockerStatus.FREE
    });
    this.removeRunningSession(system.id);
  }

  async captureFinalPayment(system: System, fingerprint: string) {
    const gameSession = await this.gameSessionService.findPendingSessionByFingerPrint(fingerprint);
    const systemSettings = await this.systemService.getSystemSettingsById(system.id);
    const date = new Date();
    const lockerId = gameSession.locker.id;
    const amount = calculateAmount(gameSession.startDatetime, date, systemSettings);
    const metadata = {
      gameSessionId: gameSession.id,
      amount: amount.amount,
      duration: amount.duration,
      hours: amount.hours,
      minutes: amount.minutes,
      lockerId: lockerId,
      terminalId: system.terminalId,
    };
    await this.displayRecapMessage(system, parseInt(metadata.hours), parseInt(metadata.minutes), parseFloat(metadata.amount));
    let updateSessionDto = {
      endDatetime: date,
      amount: amount.amount,
      duration: amount.duration
    } as UpdateGameSessionDto;
    //Vrifier si la capture est activée
    if (systemSettings.enableCapture) {
      await this.capturePaymentIntent(system.account.id, gameSession.stripePaymentIntentId, metadata, amount.amount);
    }
    await this.openLocker(gameSession.locker.id);
    await this.gameSessionService.update(gameSession.id, updateSessionDto);
    await this.lockerService.update(lockerId, {
      status: LockerStatus.FREE
    });
    this.removeRunningSession(system.id);
    //}
  }

  async capturePaymentIntent(accountId: number, paymentIntentId: string, metadata: any, amount?: number): Promise<Stripe.PaymentIntent> {
    try {
      console.log({ ...metadata, amount });
      let options: any = {
        metadata: metadata
      };
      if (amount) {
        options.amount = amount * 100;
        options.expand = ['payment_method'];
      }
      const stripe = await this.getStripeInstance(accountId);
      const paymentIntent = await stripe.paymentIntents.capture(paymentIntentId, options);
      console.log('PaymentIntent captured:', `Status: ${paymentIntent.status}, Amount: ${paymentIntent.amount}, Amount capturable: ${paymentIntent.amount_capturable}`);
      return paymentIntent;
    } catch (error) {
      console.log("Erreur lors de la capture du montant", error.message);
      return;
    }
  }

  async updateSessionAmountsData(terminalId: string, paymentIntentId: string, amountReceived: number, latestChargeId: string) {
    try {
      if (paymentIntentId && latestChargeId) {
        const gameSession = await this.gameSessionService.findOneByPaymentIntentId(paymentIntentId);
        if (!gameSession) {
          console.log("Aucune session trouvée avec le PaymentIntent réussi", paymentIntentId);
          return;
        }
        const system = this.systemService.findOneByTerminalId(terminalId);
        const stripe = await this.getStripeInstance(system.account.id);
        const charge = await stripe.charges.retrieve(latestChargeId);
        const chargeBalanceTransaction = await stripe.balanceTransactions.retrieve(charge.balance_transaction.toString());
        const stripePaymentMethod = await this.paymentMethodService.findOne(1);
        let createPaymentDto: CreatePaymentDto = {
          gameSession: gameSession,
          paymentMethod: stripePaymentMethod,
          cashable: true,
          chargeAmount: chargeBalanceTransaction.amount / 100,
          chargeFee: chargeBalanceTransaction.fee / 100,
          chargeNet: chargeBalanceTransaction.net / 100,
          amount: amountReceived / 100,
          refundAmount: (chargeBalanceTransaction.amount - charge.amount_captured) / 100
        } as CreatePaymentDto;
        const refunds = await stripe.refunds.list({
          payment_intent: paymentIntentId,
          expand: ['data.balance_transaction']
        });
        if (refunds.data.length > 0) {
          const refundBalanceTransaction = refunds.data[0].balance_transaction as Stripe.BalanceTransaction;
          createPaymentDto.refundFee = Math.abs(refundBalanceTransaction.fee) / 100;
          createPaymentDto.refundNet = Math.abs(refundBalanceTransaction.net) / 100;
          createPaymentDto.amountNet = (charge.amount_captured - chargeBalanceTransaction.fee - refundBalanceTransaction.fee) / 100;
        } else {
          createPaymentDto.refundFee = 0;
          createPaymentDto.refundNet = 0;
          createPaymentDto.amountNet = (charge.amount_captured - chargeBalanceTransaction.fee) / 100;
        }
        const payment = await this.paymentService.create(createPaymentDto);
        if (!payment) console.log(`Echec d'enregistrement de payment réussi. pi: ${paymentIntentId}, sessionId: ${gameSession.id}`);
      } else {
        console.log(`Echec de mise à jour des montants. paymenytIntentId: ${paymentIntentId}, latestChargeId: ${latestChargeId}`);
      }
    } catch (error) {
      console.log(getDateTime(), `Echec de mise à jour des montants d'une session avec le paymentIntent réussi: ${paymentIntentId} sur terminal ${terminalId}`);
    }
  }

  async getStripeInstance(accountId: number) {
    const account = await this.accountService.findOneById(accountId);
    return new Stripe(account.stripeSecretKey, {
      //apiVersion: accountSettings.stripeApiVersion
      apiVersion: this.configService.get<string>('STRIPE_API_VERSION')
    } as Stripe.StripeConfig);
  }

  async cancelPaymentIntent(accountId: number, paymentIntentId: string, reason: any) {
    const stripe = await this.getStripeInstance(accountId);
    return await stripe.paymentIntents.cancel(paymentIntentId, {
      cancellation_reason: reason
    });
  }

  async getPaymentIntent(accountId: number, pid: string) {
    const stripe = await this.getStripeInstance(accountId);
    return stripe.paymentIntents.retrieve(pid);
  }

  async isenableSessions(systemId: number): Promise<boolean> {
    const system = await this.systemService.findOneById(systemId);
    if (system.enableSessions) {
      return true;
    } else {
      return false;
    }
  }

  /**
   * Équivalents construits des écrans « stockés ». `affiche_img_nom` ne transporte pas d'image:
   * il désigne un fichier présent dans la mémoire du dispositif. Le boîtier nextpool n'en possède
   * aucun, il faut donc lui fabriquer l'écran.
   */
  private readonly NEXTPOOL_STORED_SCREENS: Record<string, { title: string, message: string, type: string }> = {
    'loading.jpg': { title: 'Veuillez patienter', message: 'Opération en cours...', type: 'info' },
    'payment.jpg': { title: 'Paiement', message: 'Présentez votre carte bancaire sur le lecteur.', type: 'info' },
  };

  async displayImageOnDevice(system: System, imageName: string) {
    if (system.protocol !== SystemProtocol.NEXTPOOL) {
      this.publishToDevice(system, JSON.stringify({ affiche_img_nom: imageName }));
      return;
    }
    const screen = this.NEXTPOOL_STORED_SCREENS[imageName];
    if (!screen) {
      console.warn(systemLog(system.code), `Aucun équivalent construit pour l'écran stocké ${imageName}: rien n'est affiché sur un boîtier nextpool.`);
      return;
    }
    try {
      const canvas = await this.imageService.buildMultilineTextCanvas(screen.title, screen.message, 24, 19, 32, screen.type);
      this.displayScreen(system, imageName.replace('.jpg', ''), canvas);
    } catch (error) {
      console.error(systemLog(system.code), `Echec de génération de l'écran ${imageName}: ${error.message}`);
    }
  }

  /**
   * Annonce du casier attribué. Les meubles existants embarquent une image par numéro
   * (`c1.jpg`, `c2.jpg`, …); le boîtier nextpool n'en a aucune, l'écran est donc composé.
   */
  private async displayLockerNumber(system: System, lockerCode: number) {
    if (system.protocol !== SystemProtocol.NEXTPOOL) {
      this.publishToDevice(system, JSON.stringify({ affiche_img_nom: `c${lockerCode}.jpg` }));
      return;
    }
    try {
      const canvas = await this.imageService.buildMultilineTextCanvas('Votre casier', `Casier n° ${lockerCode}`, 24, 44, 18, 'success');
      this.displayScreen(system, 'casier', canvas);
    } catch (error) {
      console.error(systemLog(system.code), `Echec de génération de l'écran du casier ${lockerCode}: ${error.message}`);
    }
  }

  async displayTermsOfService(system: System, sessionType: string) {
    let template: string;
    if (sessionType === "credit")
      template = `Une caution de {caution} € sera bloquée. À la fin de la partie, vous paierez uniquement la durée jouée ({unitAmountValue} €/h). Minimum facturable: {minAmount} €`;
    else if (sessionType === "rfid")
      template = "Carte RFID détectée. Voulez-vous lancer une nouvelle partie de billard? NB: le minimum facturable est {minAmount} €";
    const message = interpolate(template, { caution: system.reservedAmountValue, unitAmountValue: system.unitAmountValue, minAmount: system.minAmountValue.toFixed() });
    const title = "A l'étape suivante";
    let canvas: Canvas;
    if (system.sessionStartMode === SessionStartMode.SCREEN_TOUCH)
      canvas = await this.imageService.buildMultilineTextWithButtonsCanvas(title, message, 18, 34, 'confirm', 'cancel', 'info');
    else if (system.sessionStartMode === SessionStartMode.BUTTONS) {
      if (system.buttonsOrder === ButtonOrder.OK_CANCEL)
        canvas = await this.imageService.buildMultilineTextWithButtonsCanvas(title, message, 18, 34, 'confirm2', 'cancel2', 'info');
      else
        canvas = await this.imageService.buildMultilineTextWithButtonsCanvas(title, message, 18, 34, 'cancel2', 'confirm2', 'info');
    }
    this.displayScreen(system, 'conditions', canvas);
    this.deviceLight(14000, 'blue', system);
  }

  async displayPendingSessionData(system: System, pendingSession: GameSession) {
    const date = new Date();
    const amount = calculateAmount(pendingSession.startDatetime, date, system);
    let template: string;
    if (system.sessionStartMode === SessionStartMode.SCREEN_TOUCH)
      template = "Vous avez joué {hours} heure(s) et {minutes} minute(s). Un montant de {amount} € sera débité de votre carte. Que voulez-vous faire?";
    else
      template = "Vous avez joué {hours} heure(s) et {minutes} minute(s), équivalent à un montant de {amount} €. Que voulez-vous faire?";
    const message = interpolate(template, { hours: amount.hours, minutes: amount.minutes, amount: amount.amount });
    const title = "Partie en cours";
    let canvas: Canvas;
    if (system.sessionStartMode === SessionStartMode.SCREEN_TOUCH)
      canvas = await this.imageService.buildMultilineTextWithButtonsCanvas(title, message, 18, 32, 'finish', 'continue', 'info');
    else {
      if (system.buttonsOrder === ButtonOrder.CANCEL_OK)
        canvas = await this.imageService.buildMultilineTextWithButtonsCanvas(title, message, 18, 32, 'continue2', 'finish2', 'info');
      else
        canvas = await this.imageService.buildMultilineTextWithButtonsCanvas(title, message, 18, 32, 'finish2', 'continue2', 'info');
    }
    this.displayScreen(system, 'partie-en-cours', canvas);
    this.deviceLight(14000, 'blue', system);
  }

  private async displayConfirmationMessage(system: System, lockerId: number) {
    const template = "Le casier n° {lockerId}  est ouvert. Vous pouvez recupérer le plateau de billard et fermer le casier. Passez des bons moments avec nous.";
    const message = interpolate(template, { lockerId: lockerId });
    const title = "Operation terminée";
    const canvas = await this.imageService.buildMultilineTextCanvas(title, message, 24, 19, 32, 'success');
    this.displayScreen(system, 'casier-ouvert', canvas);
    this.blink(14000, 'green', system);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  async displayRecapMessage(system: System, hours: number, minutes: number, amount: number) {
    const template = "Vous avez joué {hours} heure(s) et {minutes} minute(s). Un montant de {amount} € a été débité de votre carte.";
    const message = interpolate(template, { hours: hours, minutes: minutes, amount: amount });
    const title = "Operation terminée";
    const canvas = await this.imageService.buildMultilineTextCanvas(title, message, 24, 19, 32, 'success');
    this.displayScreen(system, 'recapitulatif', canvas);
    this.blink(14000, 'green', system);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  async displayPaymentSuccedMessage(terminalId: string, hours: string, minutes: string, amount: string) {
    const system = this.systemService.findOneByTerminalId(terminalId);
    if (!system) {
      console.error(`Système non trouvé pour le terminal ID: ${terminalId}, affichage du récapitulatif de paiement impossible.`);
      return;
    }
    // L'enregistrement comptable du paiement reste fait par l'appelant: seul l'affichage est coupé.
    if (!this.systemService.isOperational(system)) {
      console.warn(systemLog(system.code), `Récapitulatif de paiement non affiché: meuble hors exploitation (statut: ${system.status}).`);
      return;
    }
    const title = "Paiement effectué";
    const message = `Temps de jeu: ${hours}h:${minutes}m, Montant: ${amount} €`;
    const canvas = await this.imageService.buildMultilineTextCanvas(title, message, 26, 24, 28, 'success');
    this.displayScreen(system, 'paiement', canvas);
    this.blink(14000, 'green', system);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  async displayRfidRecapMessage(system: System, message: string) {
    const title = "Fin de partie";
    const canvas = await this.imageService.buildMultilineTextCanvas(title, message, 24, 19, 32, 'success');
    this.displayScreen(system, 'fin-partie', canvas);
    this.blink(14000, 'green', system);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  async displayMessage(system: System, message: string) {
    const title = "Avertissement";
    const canvas = await this.imageService.buildMultilineTextCanvas(title, message, 24, 19, 32, 'error');
    this.displayScreen(system, 'avertissement', canvas);
    this.blink(14000, 'red', system);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  openLocker(lockerId: number) {
    const system = this.systemService.findOneByLockerId(lockerId);
    if (!system) {
      console.error(`Système non trouvé pour le locker ID: ${lockerId}`);
      return;
    }
    const controller = this.systemService.findControllerByLockerId(system, lockerId);
    if (!controller) {
      console.error(`Contrôleur non trouvé pour le locker ID: ${lockerId} dans le système ${system.code}`);
      return;
    }
    const locker = controller.lockers.find(l => l.id == lockerId);
    if (!locker) {
      console.error(`Locker non trouvé avec ID: ${lockerId} dans le contrôleur ${controller.id}`);
      return;
    }
    console.log(getDateTime(), `[${system.code}]`, `Ouverture casier n° ${locker.code} par MQTT, topic: ${controller.controllerTopic}`);
    const payload = system.controllerSoftwareVersion == 1 ? { action: "open", value: locker.code } : { gache: locker.code };
    this.publishToController(controller,JSON.stringify(payload));
    // Instant de référence du temps de repos: c'est la commande qui met la bobine sous tension,
    // pas l'évènement d'ouverture qui, lui, arrive déjà perturbé.
    this.lastGacheCommandAt.set(controller.id, Date.now());
  }

  async forceOpenLocker(lockerId: number) {
    // L'identifiant arrive en **chaîne de caractères** depuis la route HTTP — aucun ValidationPipe
    // global n'est configuré — alors que les handlers MQTT manipulent des nombres. `pendingLockers`
    // étant une Map, "42" et 42 y sont deux clés distinctes: sans cette normalisation,
    // handleOpenedLocker() ne retrouvait jamais la promesse en attente, et toute ouverture manuelle
    // finissait en délai dépassé alors même que le casier s'était réellement ouvert.
    const id = Number(lockerId);
    // Demande déjà en cours: on attend la même confirmation. L'ancien code résolvait la promesse
    // de l'autre requête sans rien attendre, ce qui annonçait une ouverture non confirmée.
    const pending = this.pendingLockers.get(id);
    if (pending)
      return pending.promise;
    let resolve: (value: boolean) => void;
    let reject: (reason?: any) => void;
    const promise = new Promise<boolean>((res, rej) => { resolve = res; reject = rej; });
    const timeout = setTimeout(() => {
      this.pendingLockers.delete(id);
      console.warn(getCurrentDatetime(), `Aucune confirmation d'ouverture reçue du matériel pour le casier id ${id} en 5 s.`);
      reject(new Error(`Timeout: No response from locker ${id}`));
    }, 5000);
    this.pendingLockers.set(id, { resolve, timeout, promise, startedAt: Date.now() });
    this.openLocker(id);
    return promise;
  }

  async handleOpenedLocker(code: number, controller: Controller) {
    try {
      const locker = this.systemService.findLockerByCodeAndController(code, controller.id);
      if (!locker) {
        console.error(getCurrentDatetime(), `Problème d'ouverture du casier code: ${code}, id controlleur: ${controller.id}`);
        return;
      }
      if (this.pendingLockers.has(locker.id)) {
        const { resolve, timeout, startedAt } = this.pendingLockers.get(locker.id);
        clearTimeout(timeout);
        resolve(true);
        this.pendingLockers.delete(locker.id);
        // Aller-retour complet: publication vers le broker, ouverture de la gâche, relecture du
        // contact par la carte, retour de l'évènement. Journalisé en millisecondes parce que les
        // horodatages à la seconde ne permettent pas de distinguer le réseau du matériel.
        console.log(getCurrentDatetime(), `Ouverture du casier n° ${locker.code} confirmée par le matériel en ${Date.now() - startedAt} ms.`);
      }
      // Symétrique de handleClosedLocker(): sans cette trace, une ouverture confirmée par le
      // matériel ne laissait aucune trace dans le journal, et paraissait donc non traitée.
      console.log(getCurrentDatetime(), `Casier n° ${locker.code} (id: ${locker.id}) ouvert`);
      const updateResult = await this.lockerService.update(locker.id, { opened: true, lastOpenDatetime: new Date() });
      if (updateResult.affected == 0)
        console.log(getCurrentDatetime(), `Echec de maj du casier ${locker.id} dans la BD, après ouverture.`);
      this.updateControllerLeds(controller);
      const interval = setInterval(() => {
        this.requestBalance(controller, JSON.stringify({ balance: locker.code }));
      }, 2000);
      setTimeout(() => {
        clearInterval(interval);
      }, 6000);
    } catch (error) {
      console.error(`Erreur lors de la mise à jour du casier ouvert (code casier: ${code}, controller: ${controller.id})`, error.message);
    }
  }

  async handleClosedLocker(code: number, controller: Controller) {
    console.log(`Handle closed locker... code: ${code}, controller: ${controller.id}`);
    try {
      const locker = this.systemService.findLockerByCodeAndController(code, controller.id);
      if (!locker) {
        console.error(getCurrentDatetime(), `Problème de fermeture du casier code: ${code}, id controlleur: ${controller.id}`);
        return;
      }
      console.log(getCurrentDatetime(), `Casier n° ${locker.code} (id: ${locker.id}) fermé`);
      const updateResult = await this.lockerService.update(locker.id, { opened: false, lastCloseDatetime: new Date() });
      if (updateResult.affected == 0)
        console.log(getCurrentDatetime(), `Echec de maj du casier ${locker.id} dans la BD, après fermeture`);
      this.updateControllerLeds(controller);
      const interval = setInterval(() => {
        this.requestBalance(controller, JSON.stringify({ balance: locker.code }));
      }, 1000);
      setTimeout(() => {
        clearInterval(interval);
      }, 3000);
      setTimeout(() => {
        this.checkPendingSession(locker);
      }, 4000);
    } catch (error) {
      console.error(`Erreur lors de la mise à jour du casier fermé (code casier: ${code}, controller: ${controller.id})`, error.message);
    }
  }

  async checkPendingSession(locker: Locker) {
    const pendingSession = await this.gameSessionService.findPendingSessionByLocker(locker.id);
    const system = this.systemService.findOneByLockerId(locker.id);
    if (!system) {
      console.error(`Système non trouvé pour le locker ID: ${locker.id} (code: ${locker.code})`);
      return;
    }
    console.log(getDateTime(), `[${system.code}]`, `Vérification et fermeture de la session ${JSON.stringify(pendingSession)}, casier n° ${locker.code}`);
    if (pendingSession && pendingSession.endDatetime) {
      const lockerWithNewState = this.systemService.findLockerByLockerId(locker.id);
      if (!lockerWithNewState) {
        console.error(`Locker non trouvé avec ID: ${locker.id} lors de checkPendingSession`);
        return;
      }
      let status: SessionStatus;
      if (system.enableCapture && system.enableCapture === true) {
        if (lockerWithNewState.full)
          status = SessionStatus.COMPLETED;
        else
          status = SessionStatus.PENDING;
      } else {
        status = SessionStatus.PENDING;
      }
      console.log(`MAJ de la session n° ${pendingSession.id}, statut: ${status}`)
      await this.gameSessionService.update(pendingSession.id, { status: status });
      if (locker.full)
        await this.lockerService.update(locker.id, {
          status: LockerStatus.FREE
        })
    }
  }

  async handleBalanceUpdate(controller: Controller, lockerCode: number, value: number, valide?: boolean) {
    if (await this.applyBalanceMeasure(controller, lockerCode, value, valide))
      this.updateControllerLeds(controller);
  }

  /*async setLockerLight(topic: string, lockerCode: number, colorCode: number) {
    const controller = this.controllerService.findOneByDeviceTopicOrControllerTopic(topic);
    const inversedLockersList = sortArrayByAttribute([...controller.lockers], "code", "DESC");
    const states = inversedLockersList.map((l: Locker) => { if (l.code === lockerCode) return colorCode; else return 0; });
    states.unshift(0);
    this.mqttService.publish(topic, JSON.stringify({ ledrvb: states }));
  }*/

  /**
   * Publication brute sur un topic déjà résolu. Réservée aux routes de test:
   * le code métier passe par publishToDevice() / publishToController(), qui appliquent
   * le suffixe de commande propre au protocole du meuble.
   */
  publish(topic: string, message: any) {
    this.mqttService.publish(topic, message);
  }

  /** Publie une commande vers le dispositif d'un meuble, sur le bon topic selon son protocole. */
  private publishToDevice(system: System, message: any) {
    this.mqttService.publish(this.systemService.commandTopic(system, system.deviceTopic), message);
  }

  /**
   * Demande une pesée à un contrôleur, en respectant le temps de repos qui suit une ouverture de
   * gâche sur cette même carte.
   *
   * La demande n'est jamais abandonnée: si elle tombe trop tôt, elle est **différée** du reliquat.
   * L'abandonner reviendrait à perdre la mesure, et c'est précisément celle qui sert à décider
   * qu'un plateau a été repris.
   *
   * Ne s'applique qu'aux meubles nextpool: les meubles existants conservent exactement leur
   * cadence actuelle, éprouvée en clientèle.
   */
  private requestBalance(controller: Controller, payload: string) {
    const system = this.systemService.findOneByControllerId(controller.id);
    if (system?.protocol !== SystemProtocol.NEXTPOOL) {
      this.publishToController(controller, payload);
      return;
    }
    const wait = this.BALANCE_SETTLE_DELAY - (Date.now() - (this.lastGacheCommandAt.get(controller.id) || 0));
    if (wait <= 0) {
      this.publishToController(controller, payload);
      return;
    }
    console.log(getDateTime(), `[${system.code}]`, `Contrôleur ${controller.id}: pesée différée de ${wait} ms, ouverture de gâche trop récente.`);
    setTimeout(() => this.publishToController(controller, payload), wait);
  }

  /** Publie une commande vers un contrôleur, sur le bon topic selon le protocole de son meuble. */
  private publishToController(controller: Controller, message: any) {
    const system = this.systemService.findOneByControllerId(controller.id);
    if (!system) {
      console.warn(`Meuble introuvable pour le contrôleur ${controller.id}: commande non envoyée.`);
      return;
    }
    this.mqttService.publish(this.systemService.commandTopic(system, controller.controllerTopic), message);
  }

  blink(duration: number, color: string, system: System) {
    const r = color === 'red' ? 255 : 0;
    const v = color === 'green' ? 255 : 0;
    const b = color === 'blue' ? 255 : 0;
    const ton = 500;
    const toff = 500;
    this.publishToDevice(system, JSON.stringify({ "ledrvb": [r, v, b, ton, toff, duration] }));
  }

  deviceLight(duration: number, color: string, system: System) {
    const r = color === 'red' ? 255 : 0;
    const v = color === 'green' ? 255 : 0;
    const b = color === 'blue' ? 255 : 0;
    const ton = 500;
    const toff = 0;
    this.publishToDevice(system, JSON.stringify({ "ledrvb": [r, v, b, ton, toff, duration] }));
  }

  getRunningSession(controllerId: number): RunningSession | undefined {
    return this.runningSessions.find(s => s.controllerId === controllerId);
  }

  addRunningSession(controllerId: number, type: string, mode: string, step: number, code: string) {
    this.runningSessions.push({
      controllerId: controllerId,
      type: type,
      mode: mode,
      step: step,
      code: code
    });
    console.log(`Ajout de session en cours sid: ${controllerId}, mode: ${mode}, step: '${step}`);
  }

  updateRunningSession(controllerId: number, step: number, code?: string) {
    console.log(`Mise à jour de session en cours sid: ${controllerId}, step: ${step} ${code ? ',code: ' + code : ''}`);
    const session = this.runningSessions.find(s => s.controllerId === controllerId);
    if (session) {
      session.step = step;
      if (code)
        session.code = code;
    }
  }

  removeRunningSession(controllerId: number) {
    console.log(`Session en cours supprimée sid: ${controllerId}`);
    const index = this.runningSessions.findIndex(s => s.controllerId === controllerId);
    if (index !== -1) {
      this.runningSessions.splice(index, 1);
    }
  }

  displayRunningSessions() {
    console.log('Running sessions:', JSON.stringify(this.runningSessions));
  }

  initSystemState(system: System) {
    system.controllers.forEach(controller => {
      this.publishToController(controller,JSON.stringify({ "gache": "" }));
      setTimeout(() => {
        this.requestBalance(controller, JSON.stringify({ toutes_les_balances: "" }));
      }, 5000);
    });
  }

  updateLockersState(controller: Controller, contactStates: number[]) {
    console.log("Update Locker state:", contactStates + " controller: " + controller.id);
    const states = contactStates.reverse();
    states.forEach(async (state: number, i: number) => {
      const locker = controller.lockers.find(l => l.code == i + 1);
      if (state === 1) {
        if (!locker.opened)
          await this.handleOpenedLocker(i + 1, controller);
      } else {
        if (locker.opened)
          await this.handleClosedLocker(i + 1, controller);
      }
    });
  }

  /** Durée de fonctionnement d'une carte, en clair dans le journal. */
  private formatUptime(seconds: number): string {
    if (typeof seconds !== 'number') return 'inconnu';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
  }

  /**
   * État **en cache** des casiers cités par une trame, suivi de la mesure reçue pour chacun.
   *
   * C'est volontairement le cache qui est lu, et non la trame ni la base: `GET /systems` le sert
   * tel quel, et l'écran des casiers l'affiche. Une divergence entre la valeur reçue et l'état
   * retenu se lit donc sur une seule ligne.
   */
  private describeLockers(controller: Controller, json: any): string {
    const codes = Array.from(new Set([
      ...Object.keys(json.etat_contacts || {}),
      ...Object.keys(json.etat_balances || {})
    ]))
      .map(code => parseInt(code, 10))
      .filter(code => !isNaN(code))
      .sort((a, b) => a - b);
    if (codes.length === 0)
      return 'aucun casier cité';
    return codes.map(code => {
      const locker = controller.lockers.find(l => l.code == code);
      if (!locker)
        return `${code}:absent-du-cache`;
      const mesure = json.etat_balances ? json.etat_balances[String(code)] : undefined;
      const valeur = !mesure ? 'sans mesure' : mesure.valide === false ? 'indisponible' : mesure.valeur;
      return `${code}:${locker.opened ? 'ouvert' : 'fermé'}/${locker.full ? 'plein' : 'vide'}(${valeur})`;
    }).join('  ');
  }

  /**
   * Applique l'état d'un contact de porte. Ne fait rien si l'état connu est déjà le bon:
   * les trames d'état sont répétitives (interrogation, retour d'ouverture, battement de cœur)
   * et rejouer une ouverture relancerait toute la séquence de pesée.
   */
  private async applyContactState(controller: Controller, lockerCode: number, isOpen: boolean): Promise<void> {
    const locker = controller.lockers.find((l) => l.code == lockerCode);
    if (!locker) {
      console.warn(`Contrôleur ${controller.id}: contact reçu pour un casier inconnu (code ${lockerCode}).`);
      return;
    }
    if (locker.opened === isOpen)
      return;
    if (isOpen)
      await this.handleOpenedLocker(locker.code, controller);
    else
      await this.handleClosedLocker(locker.code, controller);
  }

  /**
   * Deux formes coexistent, distinguées par la trame elle-même plutôt que par le protocole
   * du meuble — le firmware est la seule source de vérité sur ce qu'il émet:
   * - existant: tableau positionnel inversé, dont les canaux sont traduits en codes de casier
   *   par `controller.lockerMapping`;
   * - nextpool: objet indexé par code de casier global (`{"1":0,"2":1,…}`, 1 = ouvert). Le
   *   mappage étant fait à bord, `lockerMapping` n'intervient pas.
   */
  async updateLockersContacts(controller: Controller, etatContacts: number[] | Record<string, number>): Promise<void> {
    if (!Array.isArray(etatContacts)) {
      for (const [lockerCode, state] of Object.entries(etatContacts || {})) {
        await this.applyContactState(controller, parseInt(lockerCode, 10), Number(state) === 1);
      }
      return;
    }
    const statusList = etatContacts.slice().reverse();
    const lockerMapping = controller.lockerMapping || {};
    // Vérifier que la trame est cohérente avec le nombre de canaux dans lockerMapping.
    // Avertissement et non exception: cette méthode est appelée sans await depuis le handler
    // MQTT, une exception y deviendrait un rejet de promesse non capturé — donc l'arrêt du
    // processus, en pleine partie. Un contrôleur sans lockerMapping tombe aussi dans ce cas.
    const expectedChannels = Object.keys(lockerMapping).length;
    if (statusList.length !== expectedChannels) {
      console.warn(
        `Contrôleur ${controller.id}: trame d'état des contacts de ${statusList.length} valeurs, alors que lockerMapping en attend ${expectedChannels}. Trame ignorée.`,
      );
      return;
    }
    // Parcourir chaque canal défini dans lockerMapping
    for (const [channelId, lockerCode] of Object.entries(lockerMapping)) {
      if (!lockerCode) continue;
      // Les canaux dans etatContacts sont indexés de 0 à n-1
      const channelIndex = parseInt(channelId, 10) - 1;
      if (channelIndex >= 0 && channelIndex < statusList.length)
        await this.applyContactState(controller, lockerCode, statusList[channelIndex] === 1);
    }
  }

  /**
   * Décide de l'état « plein » d'un casier à partir d'une mesure brute de cellule.
   *
   * `valide === false` (nextpool) signifie « mesure indisponible »: le firmware omet alors
   * `valeur`. Sans ce test, `closestVariable(undefined, …)` compare `NaN` partout et renvoie
   * `null`, le casier serait déclaré non plein, et une cellule en panne passerait silencieusement
   * pour un casier vide. On conserve donc l'état connu plutôt que de conclure.
   *
   * @returns true si l'état du casier a réellement changé en base.
   */
  private async applyBalanceMeasure(controller: Controller, lockerCode: number, value: number, valide?: boolean): Promise<boolean> {
    const anomalyKey = `${controller.id}:${lockerCode}`;
    const locker = controller.lockers.find(l => l.code == lockerCode);
    if (!locker)
      return this.reportBalanceAnomaly(anomalyKey, `Contrôleur ${controller.id}: mesure reçue pour un casier inconnu (code ${lockerCode}). Le meuble déclare ce casier, la base non.`);
    if (valide === false || typeof value !== 'number' || Number.isNaN(value))
      return this.reportBalanceAnomaly(anomalyKey, `Contrôleur ${controller.id}, casier ${lockerCode}: mesure indisponible (valide: ${valide}, valeur: ${value}). État « plein » conservé à ${locker.full}.`);
    const calibration = {
      raw_empty: locker.rawEmpty,
      raw_full: locker.rawFull,
      raw_minus_one: locker.rawMinusOne,
      raw_plus_one: locker.rawPlusOne
    };
    // Sans repères, closestVariable() compare à des valeurs nulles et renvoie le premier nom venu:
    // le casier serait déclaré non plein en permanence, donc jamais attribuable, sans rien signaler.
    if (!Object.values(calibration).some(repere => typeof repere === 'number' && repere !== 0))
      return this.reportBalanceAnomaly(anomalyKey, `Contrôleur ${controller.id}, casier ${lockerCode}: aucun repère de calibrage (raw_empty / raw_full / raw_minus_one / raw_plus_one). Mesure ${value} inexploitable, état « plein » conservé à ${locker.full}.`);
    this.clearBalanceAnomaly(anomalyKey, `Contrôleur ${controller.id}, casier ${lockerCode}: mesure de nouveau exploitable.`);
    const result = closestVariable(value, calibration);
    const newState = result === 'raw_full';
    // Les trames d'état sont répétitives: n'écrire et ne journaliser que sur changement réel.
    if (locker.full === newState)
      return false;
    console.log(getDateTime(), `Contrôleur ${controller.id}, casier ${lockerCode}: valeur ${value} ===> ${result}, plein: ${locker.full} -> ${newState}`);
    const updateResult = await this.lockerService.update(locker.id, { full: newState });
    return updateResult.affected > 0;
  }

  /** Signale une anomalie de pesée à son apparition seulement. Renvoie toujours false: rien n'a changé. */
  private reportBalanceAnomaly(key: string, message: string): boolean {
    if (!this.balanceAnomalies.has(key)) {
      this.balanceAnomalies.add(key);
      console.warn(getDateTime(), message, "(signalé une seule fois, jusqu'au retour à la normale)");
    }
    return false;
  }

  private clearBalanceAnomaly(key: string, message: string) {
    if (this.balanceAnomalies.delete(key))
      console.log(getDateTime(), message);
  }

  /**
   * Deux formes, distinguées par la trame:
   * - existant: tableau inversé, indexé par position (casier n = index n-1 après inversion);
   * - nextpool: objet indexé par code de casier, chaque entrée portant `valide` et, si la mesure
   *   a abouti, `valeur` — `{"6":{"valide":true,"valeur":123456},"7":{"valide":false}}`.
   */
  async updateBalances(controller: Controller, etats_balances: number[] | Record<string, { valide?: boolean, valeur?: number }>) {
    let changed = false;
    if (Array.isArray(etats_balances)) {
      const states = etats_balances.slice().reverse();
      for (const [i, state] of states.entries()) {
        changed = await this.applyBalanceMeasure(controller, i + 1, state) || changed;
      }
    } else {
      for (const [lockerCode, mesure] of Object.entries(etats_balances || {})) {
        changed = await this.applyBalanceMeasure(controller, parseInt(lockerCode, 10), mesure?.valeur, mesure?.valide) || changed;
      }
    }
    // Ne republier les LEDs que sur changement: sans cela, chaque battement de cœur en émettrait.
    if (changed)
      this.updateControllerLeds(controller);
  }

  /**
   * Écran "hors service" définitif: contrairement aux autres messages, aucun retour à
   * l'écran d'accueil n'est programmé, le dispositif doit rester sur cet affichage.
   */
  async displayOutOfServiceScreen(system: System) {
    const title = "Hors service";
    const message = "Ce meuble n'est plus en service. Merci de vous adresser à l'accueil.";
    const canvas = await this.imageService.buildMultilineTextCanvas(title, message, 24, 19, 32, 'error');
    this.displayScreen(system, 'hors-service', canvas);
  }

  /**
   * Coupe un meuble côté matériel: dernier écran "hors service" puis désabonnement de ses
   * topics. À appeler après que la base et le cache ont été mis à jour.
   */
  async applySystemDeactivation(system: System) {
    this.removeRunningSession(system.id);
    this.systemLocks.delete(system.id);
    if (!this.mqttService.isConnected()) {
      console.warn(systemLog(system.code), "Client MQTT indisponible: le dispositif n'a pas été notifié, il le sera au prochain démarrage de l'application.");
      return;
    }
    try {
      await this.displayOutOfServiceScreen(system);
    } catch (error) {
      console.warn(systemLog(system.code), `Affichage de l'écran hors service impossible: ${error.message}`);
    }
    const topics = this.systemService.eventTopics(system);
    this.mqttService.unsubscribe(topics, (err) => {
      if (err)
        console.log(systemLog(system.code), `Echec du désabonnement des topics ${topics.join(',')}:`, err);
      else
        console.log(systemLog(system.code), `Désabonnement des topics: ${topics.join(',')}`);
    });
  }

  /**
   * Abonne un contrôleur qui vient d'être ajouté à un meuble déjà en service.
   * Sans cela, ses casiers resteraient muets jusqu'au prochain redémarrage de l'application.
   */
  /**
   * Désabonne le topic d'un contrôleur. Symétrique de `subscribeController()`: sans elle, un
   * contrôleur supprimé — ou dont le topic a changé — laisserait le serveur à l'écoute de
   * l'ancien topic jusqu'au prochain redémarrage.
   */
  unsubscribeController(system: System, controllerTopic: string) {
    if (!this.mqttService.isConnected()) {
      console.warn(systemLog(system.code), `Client MQTT indisponible: désabonnement de ${controllerTopic} sans effet, il sera effectif au prochain démarrage.`);
      return;
    }
    const topic = this.systemService.eventTopic(system, controllerTopic);
    this.mqttService.unsubscribe(topic, (err) => {
      if (err)
        console.log(systemLog(system.code), `Echec du désabonnement du topic ${topic}:`, err);
      else
        console.log(systemLog(system.code), `Désabonnement du topic: ${topic}`);
    });
  }

  async subscribeController(system: System, controller: Controller) {
    if (!this.systemService.isOperational(system)) {
      console.warn(systemLog(system.code), `Contrôleur ${controller.id} non abonné: meuble hors exploitation.`);
      return;
    }
    if (!this.mqttService.isConnected()) {
      console.warn(systemLog(system.code), `Client MQTT indisponible: le contrôleur ${controller.id} sera abonné au prochain démarrage.`);
      return;
    }
    this.mqttService.subscribe(this.systemService.eventTopic(system, controller.controllerTopic), (err) => {
      if (err)
        console.log(systemLog(system.code), `Echec de l'abonnement au topic ${controller.controllerTopic}:`, err);
      else
        console.log(systemLog(system.code), `Abonnement au topic du contrôleur ${controller.id}: ${controller.controllerTopic}`);
    });
    // Même séquence d'initialisation que initSystemState(), mais pour ce seul contrôleur
    this.publishToController(controller,JSON.stringify({ "gache": "" }));
    setTimeout(() => {
      this.requestBalance(controller, JSON.stringify({ toutes_les_balances: "" }));
    }, 5000);
  }

  /**
   * Remet un meuble en service côté matériel: réabonnement, écran d'accueil et
   * resynchronisation de l'état des casiers.
   */
  async applySystemActivation(system: System) {
    if (!this.mqttService.isConnected()) {
      console.warn(systemLog(system.code), "Client MQTT indisponible: le meuble sera réabonné au prochain démarrage de l'application.");
      return;
    }
    const topics = this.systemService.eventTopics(system);
    this.mqttService.subscribe(topics, (err) => {
      if (err)
        console.log(systemLog(system.code), `Echec de l'abonnement aux topics ${topics.join(',')}:`, err);
      else
        console.log(systemLog(system.code), `Abonnement aux topics: ${topics.join(',')}`);
    });
    this.resetScreen(system);
    this.initSystemState(system);
  }

  resetScreen(system: System) {
    // Point de passage commun de tous les retours à l'accueil, y compris ceux programmés en
    // setTimeout avant la désactivation: sans ce garde-fou, l'écran "hors service" serait écrasé.
    if (!this.systemService.isOperational(system)) {
      console.warn(getDateTime(), `[${system.code}]`, `Retour à l'écran d'accueil ignoré: meuble hors exploitation (statut: ${system.status})`);
      return;
    }
    console.log(getDateTime(), `[${system.code}]`, `Resetting screen for device  ${system.deviceTopic}...`);
    if (system.protocol === SystemProtocol.NEXTPOOL)
      // Aucune image n'est stockée dans le boîtier, y compris en mode écran tactile: les deux
      // zones de l'écran construit coïncident avec les seuils de touche gérés plus haut.
      this.displayHomeScreen(system);
    else if (system.sessionStartMode === SessionStartMode.SCREEN_TOUCH)
      this.publishToDevice(system,JSON.stringify({ affiche_img_nom: "welcome.jpg" }));
    else {
      if (system.buttonsOrder === ButtonOrder.CANCEL_OK)
        this.publishToDevice(system,JSON.stringify({ affiche_img_nom: "welcome2.jpg" }));
      else
        this.publishToDevice(system,JSON.stringify({ affiche_img_nom: "welcome3.jpg" }));
    }
  }

  /**
   * Écran d'accueil d'un meuble à boutons physiques, **construit par le serveur**.
   *
   * `affiche_img_nom` ne fait qu'appeler une image **déjà stockée dans le dispositif**. Les meubles
   * existants embarquent `welcome2.jpg` / `welcome3.jpg`; le boîtier nextpool, lui, n'a aucune de
   * ces images: la commande partait bien sur `<deviceTopic>/action` mais ne pouvait rien afficher.
   * L'écran est donc généré ici puis envoyé en clair, comme les conditions d'utilisation.
   *
   * Aucun changement de gestion de session: à l'accueil, les deux boutons déclenchent la même
   * suite — lecture de la carte, puis nouvelle partie ou fin de partie selon l'empreinte reconnue.
   * Les deux libellés annoncent ces deux cas, ils n'affectent pas un bouton à chacun.
   */
  private async displayHomeScreen(system: System) {
    const NEW_GAME = "Nouvelle partie";
    const RETURN_BALLS = "Retour des boules";
    try {
      // Même convention d'ordre que les autres écrans à boutons: OK_CANCEL place l'action
      // positive à gauche.
      const [left, right] = system.buttonsOrder === ButtonOrder.CANCEL_OK
        ? [RETURN_BALLS, NEW_GAME]
        : [NEW_GAME, RETURN_BALLS];
      const canvas = this.imageService.buildChoicesCanvas(
        "Billard",
        "Appuyez sur un bouton, puis présentez votre carte",
        left,
        right
      );
      this.displayScreen(system, 'accueil', canvas);
    } catch (error) {
      console.error(systemLog(system.code), `Echec de génération de l'écran d'accueil: ${error.message}`);
    }
  }

  /**
   * Affiche une image sur un dispositif nextpool.
   *
   * Le boîtier ne **reçoit** pas l'image, il va la **chercher**: on lui transmet une URL, qu'il
   * télécharge en HTTP — jamais en HTTPS — et qui doit servir un BMP 8 bits. L'image est donc
   * écrite sous `files/`, exposé statiquement sur `/files`, et seule l'URL transite par MQTT.
   *
   * C'est l'inverse du chemin des meubles existants, qui reçoivent le JPEG en clair après un
   * `{"affiche_img_env":""}`. Le champ `name` du protocole est facultatif pour une URL: il n'est
   * pas transmis.
   */
  /**
   * Envoie un écran généré au dispositif, par la voie propre à son protocole. **Point de passage
   * unique**: aucun écran ne doit publier `affiche_img_env` ni de tampon d'image directement.
   *
   * - meubles existants: l'image part en clair, précédée de `{"affiche_img_env":""}` ;
   * - nextpool: le boîtier ne reçoit rien, il télécharge un BMP 8 bits à l'URL qu'on lui donne.
   */
  private displayScreen(system: System, screenName: string, canvas: Canvas) {
    if (system.protocol === SystemProtocol.NEXTPOOL) {
      this.displayImageByUrl(system, `${screenName}-${system.id}.bmp`, this.imageService.encodeBmp8(canvas));
      return;
    }
    this.publishToDevice(system, '{ "affiche_img_env": "" }');
    this.publishToDevice(system, this.imageService.encodeJpeg(canvas));
  }

  private displayImageByUrl(system: System, filename: string, buffer: Buffer) {
    const baseUrl = this.configService.get<string>('DEVICE_IMAGES_BASE_URL');
    if (!baseUrl) {
      console.error(systemLog(system.code), `Affichage impossible: DEVICE_IMAGES_BASE_URL n'est pas renseigné dans .env. Le boîtier nextpool a besoin d'une URL HTTP joignable depuis son réseau pour télécharger l'écran.`);
      return;
    }
    if (baseUrl.startsWith('https://'))
      console.warn(systemLog(system.code), `DEVICE_IMAGES_BASE_URL est en HTTPS: le boîtier nextpool ne sait pas le télécharger. Utiliser http://.`);
    const publicPath = this.imageService.saveDeviceImage(filename, buffer);
    // L'URL change à chaque envoi, sans quoi le boîtier resservirait l'image qu'il a en cache.
    const url = `${baseUrl.replace(/\/+$/, '')}${publicPath}?v=${Date.now()}`;
    console.log(systemLog(system.code), `Affichage de l'écran ${filename} par URL: ${url}`);
    this.publishToDevice(system, JSON.stringify({ show_image: "", url: url }));
  }

  async hanldePaymentIntentFailedError(terminalId: string, error: Stripe.PaymentIntent.LastPaymentError) {
    try {
      const system = this.systemService.findOneByTerminalId(terminalId);
      console.log(getDateTime(), `[${system.code}]`, `Echec de la transaction sur terminal ${terminalId}:`, error);
      this.removeRunningSession(system.id);
      // Seul l'affichage est coupé sur un meuble hors service: l'annulation de l'action en
      // cours sur le terminal Stripe doit rester faite, sinon le lecteur reste bloqué.
      if (!this.systemService.isOperational(system)) {
        console.warn(systemLog(system.code), `Message d'erreur non affiché: meuble hors exploitation (statut: ${system.status}).`);
      } else {
        switch (error.type) {
          case 'card_error':
            const code = error.decline_code || error.code;
            const msg = cardErrorsMapping[code] || "Echec de paiement par votre carte bancaire! Veuillez vérifier avec votre banque.";
            this.displayMessage(system, msg);
            break;
          case 'invalid_request_error':
            this.displayMessage(system, "Une erreur est survenue. Veuillez réessayer plus tard!");
            break;
          default:
            this.displayMessage(system, "Une erreur est survenue durant la transaction. Veuillez réessayer plus tard!");
            break;
        }
      }
      const stripe = await this.getStripeInstance(system.account.id);
      await stripe.terminal.readers.cancelAction(terminalId);
    } catch (error) {
      console.log(`Echec de traitement d'erreur de payment intent sur terminal ${terminalId}. Erreur: ${error.message}`);
    }
  }

  /**
   * Code couleur d'un casier. Les valeurs (4, 2, 7) sont celles en service sur le parc existant;
   * le guide nextpool propose une autre convention (porte ouverte prioritaire, jaune pour bille
   * manquante, magenta pour plateau absent). La réconcilier est un choix d'exploitation, pas
   * technique: on garde donc la même convention sur les deux protocoles — voir AMELIORATIONS.md.
   */
  private lockerColorCode(locker: Locker, protocol?: string): number {
    const table = this.LED_COLOR_CODES[protocol] || this.LED_COLOR_CODES[SystemProtocol.LEGACY];
    return table[this.lockerLedColor(locker)];
  }

  /**
   * Couleur voulue selon l'état du casier, par ordre de priorité. Son codage dépend du firmware.
   *
   * Un casier retiré de l'exploitation n'éclaire pas — ni désactivé, ni hors service — et cela
   * prime sur tout le reste: une LED allumée invite le client à s'en servir.
   */
  private lockerLedColor(locker: Locker): LockerLedColor {
    if (locker.enabled === false || locker.status === LockerStatus.DAMAGED)
      return 'eteint';
    if (locker.opened)
      return locker.full ? 'rouge' : 'vert';
    // Casier fermé et attribué à une partie en cours.
    if (locker.status === LockerStatus.RESERVED)
      return 'bleu';
    return locker.full ? 'blanc' : 'vert';
  }

  /**
   * Réémet les LEDs du contrôleur qui porte ce casier. À appeler après un changement d'état venu
   * de la console: sans cela la LED garderait sa couleur jusqu'au prochain évènement matériel, qui
   * peut ne jamais venir sur un meuble au repos.
   */
  refreshLedsForLocker(lockerId: number) {
    const system = this.systemService.findOneByLockerId(lockerId);
    if (!system) return;
    const controller = this.systemService.findControllerByLockerId(system, lockerId);
    if (controller)
      this.updateControllerLeds(controller);
  }

  updateControllerLeds(controller: Controller) {
    const system = this.systemService.findOneByControllerId(controller.id);
    if (system?.protocol === SystemProtocol.NEXTPOOL) {
      // nextpool: objet indexé par code de casier, sans inversion ni décalage — le mappage
      // canal/position est fait à bord.
      const states: Record<string, number> = {};
      controller.lockers.forEach((l: Locker) => { states[String(l.code)] = this.lockerColorCode(l, system.protocol); });
      this.publishToController(controller, JSON.stringify({ ledrvb: states }));
      return;
    }
    const inversedLockersList = sortArrayByAttribute([...controller.lockers], "code", "DESC");
    let states: any[] = inversedLockersList.map((l: Locker) => this.lockerColorCode(l, system?.protocol));
    states.unshift(0);
    this.publishToController(controller,JSON.stringify({ ledrvb: states }));
  }

  //@Cron('*/2 * * * * *')
  /*async updateAllControllersLeds() {
    console.log(new Date(), "Updating lockers leds for all controllers...");
    const controllers = this.controllerService.findAll();
    controllers.forEach(async (controller) => {
      const inversedLockersList = sortArrayByAttribute([...controller.lockers], "code", "DESC");
      let states: any[] = inversedLockersList.map((l: Locker) => {
        if (l.blinkColorCode !== undefined) {
          console.log(`Locker: ${l.code}, blinkColorCode: ${l.blinkColorCode}`);
          if (l.blinkColorCode === 0) {
            this.controllerService.updateLocker({ ...l, blinkColorCode: 2 });
            return 0;
          } else if (l.blinkColorCode === 2) {
            this.controllerService.updateLocker({ ...l, blinkColorCode: 0 });
            return 2;
          }
        } else {
          if (l.opened) {
            if (l.full)
              return 4;
            else
              return 2;
          } else {
            if (l.full)
              return 7;
            else
              return 2;
          }
        }
      });
      states.unshift(0);
      this.publishToController(controller,JSON.stringify({ ledrvb: states }));
    });
  }*/

  @Cron('*/1 * * * *')
  async checkCurrentSessions() {
    //console.log("Checking sessions...");
    const systems = this.systemService.findAll();
    systems.forEach(async (system) => {
      const currentSessions = await this.gameSessionService.findCurrentSessionsBySystem(system.id);
      if (currentSessions.length > 0) {
        currentSessions.forEach(async (session) => {
          if (session.status === SessionStatus.PENDING) {
            if (session.status === SessionStatus.PENDING && system.enableCapture && session.locker.full && !session.locker.opened && session.endDatetime) {
              console.log(getDateTime(), `[${system.code}]`, `Tâche planifiée: Finalisation de la session n° ${session.id} avec état PENDING et casier OK`);
              await this.gameSessionService.update(session.id, { status: SessionStatus.COMPLETED, closingMode: 'normal' });
            }
          } else {
            const duration = moment(new Date()).diff(session.startDatetime, 'minutes');
            //if (duration >= system.sessionMaxDuration - 5 && duration < system.sessionMaxDuration)
            //console.log(`La session n° ${session.id} sur casier n° ${session.locker.code} a passé ${duration} minutes et va dépasser la durée maximale de ${system.sessionMaxDuration} minute(s) (équivalente à la caution ${system.reservedAmountValue} €)`);
            if (duration >= system.sessionMaxDuration) {
              this.systemService.updateLocker({ ...session.locker, blinkColorCode: 0 });
              console.log(getDateTime(), `[${system.code}]`, `La session n° ${session.id} sur casier n° ${session.locker.code} a dépassé la durée maximale de ${system.sessionMaxDuration}`);
            }
          }
        });
      }
    });
  }

  @Cron('0 5 * * *')
  async checkSessionsEnabled() {
    try {
      console.log(getDateTime(), "Vérification quotidienne à 05h:00 du matin de l'activation des sessions...");
      // Sans ce filtre, un meuble retiré verrait enableSessions remis à true chaque matin
      const systems = this.systemService.findAllOperational();
      systems.forEach(async (system) => {
        if (system.enableSessions === false)
          await this.systemService.update(system.id, { enableSessions: true });
      });
    } catch (error) {
      console.log(`Echec du job cron pour vérification de l'activation des sessions: ${error.message}`);
    }
  }

}
