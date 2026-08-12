import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import moment from 'moment';
import { connect, MqttClient } from 'mqtt';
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
import { ButtonOrder, CardStatus, LockerStatus, RunningSession, SessionStartMode, SessionStatus } from 'src/types';
import { calculateAmount, cardErrorsMapping, closestVariable, getCurrentDatetime, getDateTime, interpolate, sortArrayByAttribute, systemLog } from 'src/utils';
import Stripe from 'stripe';
import { System } from 'src/system/entities/system.entity';
import { Controller } from 'src/controller/entities/controller.entity';
import { UpdateResult } from 'typeorm';

@Injectable()
export class StripeService implements OnModuleInit {

  private mqttClient: MqttClient;
  private runningSessions: RunningSession[];
  private systemLocks: Map<number, boolean>;
  private pendingLockers = new Map<number, { resolve: (value: boolean) => void; timeout: NodeJS.Timeout }>();
  private blinkingLockers: Map<number, number>;
  private SYSTEM_LOCK_TIMEOUT = 3000;

  constructor(
    private readonly configService: ConfigService,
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

    // Create MQTT client connection
    this.mqttClient = connect(this.configService.get<string>('MQTT_BROKER_URL'), {
      clientId: `mqtt_${Math.random().toString(16).slice(3)}`,
      reconnectPeriod: 1000,
      clean: true,
      connectTimeout: 4000,
    });

    this.mqttClient.on('connect', () => {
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
        const topics = [...system.controllers.map(c => c.controllerTopic), system.deviceTopic];
        this.mqttClient.subscribe(topics, (err) => {
          if (err) {
            console.log(`Failed to subscribe to topics ${topics}, Erreur`, err);
          }
        });
        console.log("Listening to topics", topics.join(','));
      });
    });

    this.mqttClient.on("message", async (topic: string, payload: any) => {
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
          const json = JSON.parse(payload);
          if (json.event) {
            const system = this.systemService.findOneByControllerTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic controller: ${topic}`);
              return;
            }
            const controller = system.controllers.find(c => c.controllerTopic == topic);
            if (!controller) {
              console.warn(`MQTT: Contrôleur non trouvé dans le système ${system.code} pour le topic: ${topic}`);
              return;
            }
            //console.log(`Event: ${json.event}`);
            switch (json.event) {
              case "esp_call":
                this.handleActionEvent(system, "button_press", "esp_call");
                break;
              case "esp_cancel":
                console.log(getDateTime(), `[${system.code}]`, "Bouton Cancel appuyé...");
                this.handleActionEvent(system, "button_press", "esp_cancel");
                break;
              case "weights":
                await this.lockerService.updateStates(json.value, controller);
                break;
              case "opened":
                //Casier n° json.value ouvert
                if (json.value)
                  await this.handleOpenedLocker(json.value, controller);
                else
                  console.log("Erreur évènement ouverture casier. code casier null.");
                break;
              case "closed":
                //Casier n° json.value fermé
                if (json.value)
                  await this.handleClosedLocker(json.value, controller);
                else
                  console.log("Erreur évènement fermeture casier. code casier null.");
                break;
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
          } else if (json.appui_bp1 !== undefined) {
            //console.log("Appui bouton 1 (rouge)...");
            //await this.handleRejectButton(controller);
          } else if (json.appui_bp2 !== undefined) {
            //console.log("Appui bouton 2 (bleu)...");
            //await this.handleAcceptButton(controller);
          } else if (json.etat_contacts !== undefined || Object.keys(json)[0] === "rep/gache") {
            const controller = this.systemService.findControllerByTopic(topic);
            if (!controller) {
              console.warn(`MQTT: Contrôleur non trouvé pour le topic (etat_contacts): ${topic}`);
              return;
            }
            //this.updateLockersState(controller, json.etat_contacts || Object.values(json)[0]);
            this.updateLockersContacts(controller, json.etat_contacts || Object.values(json)[0]);
          } else if (json.etat_balances) {
            const system = this.systemService.findOneByControllerTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic controller (etat_balances): ${topic}`);
              return;
            }
            const controller = system.controllers.find(c => { return c.controllerTopic === topic });
            if (!controller) {
              console.warn(`MQTT: Contrôleur non trouvé dans le système ${system.code} (etat_balances): ${topic}`);
              return;
            }
            console.log(getDateTime(), `[${system.code}]`, `Etat balances: ${json.etat_balances}`);
            this.updateBalances(controller, json.etat_balances);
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
          if (Object.keys(json)[0] === "rep/balance") {
            const system = this.systemService.findOneByControllerTopic(topic);
            if (!system) {
              console.warn(`MQTT: Système non trouvé pour le topic controller (rep/balance): ${topic}`);
              return;
            }
            const controller = system.controllers.find(c => { return c.controllerTopic === topic });
            if (!controller) {
              console.warn(`MQTT: Contrôleur non trouvé dans le système ${system.code} (rep/balance): ${topic}`);
              return;
            }
            console.log(`Contrôleur ${controller.id}, rep/balance: ${json.valeur}`)
            await this.handleBalanceUpdate(controller, Object.values(json)[0] as number, json.valeur);
          }
        }
      } catch (error) {
        console.error(`MQTT Message handling error for topic ${topic}:`, error);
      }
    });

    this.mqttClient.on("error", function (error) {
      console.error("Echec de connexion au Broker MQTT", error);
    });

  }

  async handleActionEvent(system: System, type: string, value: any) {
    console.log(getDateTime(), `[${system.code}]`, `Action reçue ===> type: ${type}, value: ${value}`);
    if (!this.systemService.isOperational(system)) {
      console.warn(getDateTime(), `[${system.code}]`, `Action ignorée: meuble hors exploitation (statut: ${system.status})`);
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
        this.displayImageOnDevice(system.deviceTopic, "loading.jpg");
        await this.createSetupIntentWithoutCustomer(system);
        this.displayImageOnDevice(system.deviceTopic, "payment.jpg");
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
      this.displayImageOnDevice(system.deviceTopic, "payment.jpg");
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
              this.mqttClient.publish(system.deviceTopic, JSON.stringify({ affiche_img_nom: `c${availableRandomLocker.code}.jpg` }));
              this.blink(10000, 'green', system.deviceTopic);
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
            this.mqttClient.publish(system.deviceTopic, JSON.stringify({ affiche_img_nom: `c${availableRandomLocker.code}.jpg` }));
            this.blink(10000, 'green', system.deviceTopic);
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

  displayImageOnDevice(deviceTopic: string, imageName: string) {
    this.mqttClient.publish(deviceTopic, JSON.stringify({ affiche_img_nom: imageName }));
  }

  async displayTermsOfService(system: System, sessionType: string) {
    let template: string;
    if (sessionType === "credit")
      template = `Une caution de {caution} € sera bloquée. À la fin de la partie, vous paierez uniquement la durée jouée ({unitAmountValue} €/h). Minimum facturable: {minAmount} €`;
    else if (sessionType === "rfid")
      template = "Carte RFID détectée. Voulez-vous lancer une nouvelle partie de billard? NB: le minimum facturable est {minAmount} €";
    const message = interpolate(template, { caution: system.reservedAmountValue, unitAmountValue: system.unitAmountValue, minAmount: system.minAmountValue.toFixed() });
    const title = "A l'étape suivante";
    let buffer: Buffer;
    if (system.sessionStartMode === SessionStartMode.SCREEN_TOUCH)
      buffer = await this.imageService.generateMultilineTextImageWithButtons(title, message, 18, 34, 'confirm', 'cancel', 'info');
    else if (system.sessionStartMode === SessionStartMode.BUTTONS) {
      if (system.buttonsOrder === ButtonOrder.OK_CANCEL)
        buffer = await this.imageService.generateMultilineTextImageWithButtons(title, message, 18, 34, 'confirm2', 'cancel2', 'info');
      else
        buffer = await this.imageService.generateMultilineTextImageWithButtons(title, message, 18, 34, 'cancel2', 'confirm2', 'info');
    }
    this.mqttClient.publish(system.deviceTopic, '{ "affiche_img_env": "" }');
    this.mqttClient.publish(system.deviceTopic, buffer);
    this.deviceLight(14000, 'blue', system.deviceTopic);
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
    let buffer: Buffer;
    if (system.sessionStartMode === SessionStartMode.SCREEN_TOUCH)
      buffer = await this.imageService.generateMultilineTextImageWithButtons(title, message, 18, 32, 'finish', 'continue', 'info');
    else {
      if (system.buttonsOrder === ButtonOrder.CANCEL_OK)
        buffer = await this.imageService.generateMultilineTextImageWithButtons(title, message, 18, 32, 'continue2', 'finish2', 'info');
      else
        buffer = await this.imageService.generateMultilineTextImageWithButtons(title, message, 18, 32, 'finish2', 'continue2', 'info');
    }
    this.mqttClient.publish(system.deviceTopic, '{ "affiche_img_env": "" }');
    this.mqttClient.publish(system.deviceTopic, buffer);
    this.deviceLight(14000, 'blue', system.deviceTopic);
  }

  private async displayConfirmationMessage(system: System, lockerId: number) {
    const template = "Le casier n° {lockerId}  est ouvert. Vous pouvez recupérer le plateau de billard et fermer le casier. Passez des bons moments avec nous.";
    const message = interpolate(template, { lockerId: lockerId });
    const title = "Operation terminée";
    const buffer: Buffer = await this.imageService.generateMultilineTextImage(title, message, 24, 19, 32, 'success');
    this.mqttClient.publish(system.deviceTopic, '{ "affiche_img_env": "" }');
    this.mqttClient.publish(system.deviceTopic, buffer);
    this.blink(14000, 'green', system.deviceTopic);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  async displayRecapMessage(system: System, hours: number, minutes: number, amount: number) {
    const template = "Vous avez joué {hours} heure(s) et {minutes} minute(s). Un montant de {amount} € a été débité de votre carte.";
    const message = interpolate(template, { hours: hours, minutes: minutes, amount: amount });
    const title = "Operation terminée";
    const buffer: Buffer = await this.imageService.generateMultilineTextImage(title, message, 24, 19, 32, 'success');
    this.mqttClient.publish(system.deviceTopic, '{ "affiche_img_env": "" }');
    this.mqttClient.publish(system.deviceTopic, buffer);
    this.blink(14000, 'green', system.deviceTopic);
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
    const buffer: Buffer = await this.imageService.generateMultilineTextImage(title, message, 26, 24, 28, 'success');
    this.mqttClient.publish(system.deviceTopic, JSON.stringify({ affiche_img_env: "" }));
    this.mqttClient.publish(system.deviceTopic, buffer);
    this.blink(14000, 'green', system.deviceTopic);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  async displayRfidRecapMessage(system: System, message: string) {
    const title = "Fin de partie";
    const buffer: Buffer = await this.imageService.generateMultilineTextImage(title, message, 24, 19, 32, 'success');
    this.mqttClient.publish(system.deviceTopic, '{ "affiche_img_env": "" }');
    this.mqttClient.publish(system.deviceTopic, buffer);
    this.blink(14000, 'green', system.deviceTopic);
    setTimeout(() => {
      this.resetScreen(system);
    }, 14000);
  }

  async displayMessage(system: System, message: string) {
    const title = "Avertissement";
    const buffer: Buffer = await this.imageService.generateMultilineTextImage(title, message, 24, 19, 32, 'error');
    this.mqttClient.publish(system.deviceTopic, '{ "affiche_img_env": "" }');
    this.mqttClient.publish(system.deviceTopic, buffer);
    this.blink(14000, 'red', system.deviceTopic);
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
    this.mqttClient.publish(controller.controllerTopic, JSON.stringify(payload));
  }

  async forceOpenLocker(lockerId: number) {
    if (this.pendingLockers.has(lockerId)) {
      return this.pendingLockers.get(lockerId).resolve(true); // Retourne la promesse existante si elle est déjà en attente
    }
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingLockers.delete(lockerId);
        reject(new Error(`Timeout: No response from locker ${lockerId}`));
      }, 5000);
      this.pendingLockers.set(lockerId, { resolve, timeout });
      this.openLocker(lockerId);
    });
  }

  async handleOpenedLocker(code: number, controller: Controller) {
    try {
      const locker = this.systemService.findLockerByCodeAndController(code, controller.id);
      if (!locker) {
        console.error(getCurrentDatetime(), `Problème d'ouverture du casier code: ${code}, id controlleur: ${controller.id}`);
        return;
      }
      if (this.pendingLockers.has(locker.id)) {
        const { resolve, timeout } = this.pendingLockers.get(locker.id);
        clearTimeout(timeout);
        resolve(true);
        this.pendingLockers.delete(locker.id);
      }
      const updateResult = await this.lockerService.update(locker.id, { opened: true, lastOpenDatetime: new Date() });
      if (updateResult.affected == 0)
        console.log(getCurrentDatetime(), `Echec de maj du casier ${locker.id} dans la BD, après ouverture.`);
      this.updateControllerLeds(controller);
      const interval = setInterval(() => {
        this.mqttClient.publish(controller.controllerTopic, JSON.stringify({ balance: locker.code }));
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
        this.mqttClient.publish(controller.controllerTopic, JSON.stringify({ balance: locker.code }));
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

  async handleBalanceUpdate(controller: Controller, lockerCode: number, value: number) {
    const locker = controller.lockers.find(l => l.code === lockerCode);
    const result = closestVariable(value, {
      raw_empty: locker.rawEmpty,
      raw_full: locker.rawFull,
      raw_minus_one: locker.rawMinusOne,
      raw_plus_one: locker.rawPlusOne
    });
    console.log(`Update balance sid ${controller.id}, casier ${lockerCode}, valeur: ${value}, ===> ${result}`);
    const newState = result === 'raw_full';
    //if (locker.full === !newState) {
    const updateResult = await this.lockerService.update(locker.id, { full: newState });
    if (updateResult.affected > 0) {
      this.updateControllerLeds(controller);
    }
    //}
  }

  /*async setLockerLight(topic: string, lockerCode: number, colorCode: number) {
    const controller = this.controllerService.findOneByDeviceTopicOrControllerTopic(topic);
    const inversedLockersList = sortArrayByAttribute([...controller.lockers], "code", "DESC");
    const states = inversedLockersList.map((l: Locker) => { if (l.code === lockerCode) return colorCode; else return 0; });
    states.unshift(0);
    this.mqttClient.publish(topic, JSON.stringify({ ledrvb: states }));
  }*/

  publish(topic: string, message: any) {
    this.mqttClient.publish(topic, message);
  }

  blink(duration: number, color: string, topic: string) {
    const r = color === 'red' ? 255 : 0;
    const v = color === 'green' ? 255 : 0;
    const b = color === 'blue' ? 255 : 0;
    const ton = 500;
    const toff = 500;
    this.mqttClient.publish(topic, JSON.stringify({ "ledrvb": [r, v, b, ton, toff, duration] }));
  }

  deviceLight(duration: number, color: string, topic: string) {
    const r = color === 'red' ? 255 : 0;
    const v = color === 'green' ? 255 : 0;
    const b = color === 'blue' ? 255 : 0;
    const ton = 500;
    const toff = 0;
    this.mqttClient.publish(topic, JSON.stringify({ "ledrvb": [r, v, b, ton, toff, duration] }));
  }

  getLockerBalanceState(lockerCode: number, controllerTopic: string) {
    this.mqttClient.publish(controllerTopic, JSON.stringify({ balance: lockerCode }));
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
      this.mqttClient.publish(controller.controllerTopic, JSON.stringify({ "gache": "" }));
      setTimeout(() => {
        this.mqttClient.publish(controller.controllerTopic, JSON.stringify({ toutes_les_balances: "" }));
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

  async updateLockersContacts(controller: Controller, etatContacts: number[]): Promise<void> {
    const statusList = etatContacts.slice().reverse();
    const lockerMapping = controller.lockerMapping || {};
    // Vérifier que la trame est cohérente avec le nombre de canaux dans lockerMapping
    const expectedChannels = Object.keys(lockerMapping).length;
    if (statusList.length !== expectedChannels) {
      throw new Error(
        `La trame d’état des contacts contient ${statusList.length} valeurs, alors que lockerMapping en attend ${expectedChannels}.`,
      );
    }
    const updates: Promise<UpdateResult>[] = [];
    // Parcourir chaque canal défini dans lockerMapping
    Object.entries(lockerMapping).forEach(async ([channelId, lockerCode]) => {
      if (lockerCode) {
        // Les canaux dans etatContacts sont indexés de 0 à n-1
        const channelIndex = parseInt(channelId, 10) - 1;
        if (channelIndex >= 0 && channelIndex < statusList.length) {
          const isOpen = statusList[channelIndex] === 1;
          // Trouver le casier correspondant
          const locker = controller.lockers.find((l) => l.code === lockerCode);
          if (locker && locker.opened !== isOpen) {
            if (isOpen)
              await this.handleOpenedLocker(locker.code, controller);
            else
              await this.handleClosedLocker(locker.code, controller);
          }
        }
      }
    });
    // Exécuter toutes les mises à jour en parallèle
    await Promise.all(updates);
  }

  updateBalances(controller: Controller, etats_balances: number[]) {
    const states = etats_balances.reverse();
    states.forEach(async (state: number, i: number) => {
      const locker = controller.lockers.find(l => l.code === i + 1)
      const result = closestVariable(state, {
        raw_empty: locker.rawEmpty,
        raw_full: locker.rawFull,
        raw_minus_one: locker.rawMinusOne,
        raw_plus_one: locker.rawPlusOne
      });
      const newState = result === 'raw_full';
      this.lockerService.update(locker.id, { full: newState });
    });
    this.updateControllerLeds(controller);
  }

  /**
   * Écran "hors service" définitif: contrairement aux autres messages, aucun retour à
   * l'écran d'accueil n'est programmé, le dispositif doit rester sur cet affichage.
   */
  async displayOutOfServiceScreen(system: System) {
    const title = "Hors service";
    const message = "Ce meuble n'est plus en service. Merci de vous adresser à l'accueil.";
    const buffer: Buffer = await this.imageService.generateMultilineTextImage(title, message, 24, 19, 32, 'error');
    this.mqttClient.publish(system.deviceTopic, '{ "affiche_img_env": "" }');
    this.mqttClient.publish(system.deviceTopic, buffer);
  }

  /**
   * Coupe un meuble côté matériel: dernier écran "hors service" puis désabonnement de ses
   * topics. À appeler après que la base et le cache ont été mis à jour.
   */
  async applySystemDeactivation(system: System) {
    this.removeRunningSession(system.id);
    this.systemLocks.delete(system.id);
    if (!this.mqttClient?.connected) {
      console.warn(systemLog(system.code), "Client MQTT indisponible: le dispositif n'a pas été notifié, il le sera au prochain démarrage de l'application.");
      return;
    }
    try {
      await this.displayOutOfServiceScreen(system);
    } catch (error) {
      console.warn(systemLog(system.code), `Affichage de l'écran hors service impossible: ${error.message}`);
    }
    const topics = [...(system.controllers?.map(c => c.controllerTopic) || []), system.deviceTopic];
    this.mqttClient.unsubscribe(topics, (err) => {
      if (err)
        console.log(systemLog(system.code), `Echec du désabonnement des topics ${topics.join(',')}:`, err);
      else
        console.log(systemLog(system.code), `Désabonnement des topics: ${topics.join(',')}`);
    });
  }

  /**
   * Remet un meuble en service côté matériel: réabonnement, écran d'accueil et
   * resynchronisation de l'état des casiers.
   */
  async applySystemActivation(system: System) {
    if (!this.mqttClient?.connected) {
      console.warn(systemLog(system.code), "Client MQTT indisponible: le meuble sera réabonné au prochain démarrage de l'application.");
      return;
    }
    const topics = [...(system.controllers?.map(c => c.controllerTopic) || []), system.deviceTopic];
    this.mqttClient.subscribe(topics, (err) => {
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
    if (system.sessionStartMode === SessionStartMode.SCREEN_TOUCH)
      this.mqttClient.publish(system.deviceTopic, JSON.stringify({ affiche_img_nom: "welcome.jpg" }));
    else {
      if (system.buttonsOrder === ButtonOrder.CANCEL_OK)
        this.mqttClient.publish(system.deviceTopic, JSON.stringify({ affiche_img_nom: "welcome2.jpg" }));
      else
        this.mqttClient.publish(system.deviceTopic, JSON.stringify({ affiche_img_nom: "welcome3.jpg" }));
    }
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

  updateControllerLeds(controller: Controller) {
    const inversedLockersList = sortArrayByAttribute([...controller.lockers], "code", "DESC");
    let states: any[] = inversedLockersList.map((l: Locker) => {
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
    });
    states.unshift(0);
    this.mqttClient.publish(controller.controllerTopic, JSON.stringify({ ledrvb: states }));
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
      this.mqttClient.publish(controller.controllerTopic, JSON.stringify({ ledrvb: states }));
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
