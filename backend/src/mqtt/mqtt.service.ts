import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect, MqttClient } from 'mqtt';
import { Observable, ReplaySubject, Subject } from 'rxjs';

export interface MqttMessage {
  topic: string;
  payload: Buffer;
}

/**
 * Transport MQTT. **Ne connaît rien du métier** — ni meubles, ni casiers, ni protocole de trames.
 *
 * C'est ce qui permet à `MqttModule` de n'importer que `ConfigModule`, et donc d'éviter un cycle
 * avec `StripeModule`: la dépendance ne va que dans un sens, le métier appelle le transport. Les
 * messages entrants remontent par un flux auquel le métier s'abonne, jamais par un rappel que ce
 * service connaîtrait.
 *
 * Ne pas y ajouter de décodage de charge utile ni de résolution de topic: le premier appartient au
 * protocole du meuble, la seconde à `SystemService`.
 */
@Injectable()
export class MqttService implements OnModuleDestroy {

  private client: MqttClient;
  private readonly incoming = new Subject<MqttMessage>();
  private readonly connections = new ReplaySubject<void>(1);
  private readonly failures = new Subject<Error>();

  /** Messages entrants, bruts. */
  readonly messages$: Observable<MqttMessage> = this.incoming.asObservable();

  /**
   * Émis à chaque connexion établie, reconnexions comprises.
   * `ReplaySubject(1)`: un abonné qui arrive après la connexion la reçoit quand même. Sans cela,
   * une connexion plus rapide que le chargement des meubles laisserait le parc abonné à rien.
   */
  readonly connected$: Observable<void> = this.connections.asObservable();

  readonly errors$: Observable<Error> = this.failures.asObservable();

  constructor(private readonly configService: ConfigService) { }

  /**
   * Ouvre la connexion. Idempotent: les appels suivants sont sans effet, la reconnexion étant
   * gérée par le client lui-même.
   */
  connect() {
    if (this.client) return;
    // Identifiants facultatifs: un broker sans authentification les reçoit `undefined`, ce que
    // mqtt.js ignore. Ils sont indispensables au broker sécurisé vers lequel le parc migre.
    const username = this.configService.get<string>('MQTT_BROKER_USERNAME') || undefined;
    const password = this.configService.get<string>('MQTT_BROKER_PASSWORD') || undefined;
    if (username)
      console.log(`Connexion MQTT authentifiée, utilisateur: ${username}`);
    this.client = connect(this.configService.get<string>('MQTT_BROKER_URL'), {
      clientId: `mqtt_${Math.random().toString(16).slice(3)}`,
      username: username,
      password: password,
      reconnectPeriod: 1000,
      clean: true,
      connectTimeout: 4000,
    });
    this.client.on('connect', () => this.connections.next());
    this.client.on('message', (topic: string, payload: Buffer) => this.incoming.next({ topic, payload }));
    this.client.on('error', (error) => this.failures.next(error));
  }

  isConnected(): boolean {
    return this.client?.connected === true;
  }

  publish(topic: string, payload: string | Buffer) {
    this.client?.publish(topic, payload as any);
  }

  subscribe(topics: string | string[], callback?: (error?: Error) => void) {
    this.client?.subscribe(topics, (error) => callback?.(error));
  }

  unsubscribe(topics: string | string[], callback?: (error?: Error) => void) {
    this.client?.unsubscribe(topics, (error) => callback?.(error));
  }

  onModuleDestroy() {
    this.client?.end();
  }
}
