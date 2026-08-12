# Améliorations — propositions détaillées

Ce document contient les propositions d'évolution suffisamment lourdes pour mériter une conception
écrite avant réalisation. `TODO.md` reste la liste de tâches ; ici on explique **pourquoi** et
**comment**, y compris les solutions écartées et la raison de leur rejet.

Une proposition retirée de ce fichier est soit réalisée — elle passe alors dans `CHANGELOG.md` —
soit abandonnée, et dans ce cas on garde la trace de l'abandon.

---

## Configuration MQTT par meuble : support de plusieurs brokers

**Statut :** proposé, non réalisé — **Ouvert le :** 2026-08-12

### Contexte

Après le remplacement d'un meuble chez un client, l'équipe a raccordé le nouveau matériel à un
**autre broker MQTT** que celui défini par `MQTT_BROKER_URL`. Le nouveau broker est en **mqtts**
avec utilisateur et mot de passe ; l'ancien n'a aucune authentification. Le client concerné doit être
migré vers le nouveau broker, et les autres suivront.

Or le backend ne sait se connecter qu'à **un seul broker**, sans identifiants :

```ts
// src/stripe/stripe.service.ts:65
this.mqttClient = connect(this.configService.get<string>('MQTT_BROKER_URL'), {
  clientId: `mqtt_${Math.random().toString(16).slice(3)}`,
  reconnectPeriod: 1000, clean: true, connectTimeout: 4000,
});
```

`this.mqttClient` est utilisé à **43 endroits**, tous dans `stripe.service.ts`. Les variables
`MQTT_BROKER_USERNAME` et `MQTT_BROKER_PASSWORD` figurent en commentaire dans les `.env` mais ne sont
lues nulle part.

### Décision : configuration en base, via une table dédiée

```sql
CREATE TABLE brokers (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  label    VARCHAR(45)  NOT NULL,          -- nom lisible, ex: "Broker sécurisé OVH"
  url      VARCHAR(255) NOT NULL,          -- mqtt://hote:1883 ou mqtts://hote:8883
  username VARCHAR(255) NULL,
  password VARCHAR(255) NULL,
  enabled  BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP(2) DEFAULT CURRENT_TIMESTAMP(2),
  updated_at TIMESTAMP(2) DEFAULT CURRENT_TIMESTAMP(2) ON UPDATE CURRENT_TIMESTAMP(2)
);

ALTER TABLE systems  ADD COLUMN broker_id INT NULL, ADD FOREIGN KEY (broker_id) REFERENCES brokers(id);
ALTER TABLE accounts ADD COLUMN broker_id INT NULL, ADD FOREIGN KEY (broker_id) REFERENCES brokers(id);
```

**Résolution, dans cet ordre :** `system.broker` → `system.account.broker` → `MQTT_BROKER_URL` de
l'environnement.

Ce triple niveau n'est pas du luxe : la migration est décidée **par client**, mais elle s'exécute
**par dispositif**, puisqu'un technicien reconfigure chaque meuble l'un après l'autre. Entre le
premier et le dernier, un même client a donc des meubles sur les deux brokers — un état intermédiaire
qu'une configuration par compte seule ne saurait pas décrire. On rattache le compte au nouveau
broker, et on surcharge au niveau du meuble tant qu'un dispositif n'a pas basculé.

Les clients non concernés gardent leurs deux colonnes nulles et ne voient aucun changement : le
déploiement est sans effet sur l'existant.

**Le mot de passe est stocké dans une colonne séparée, jamais dans l'URL.** Ce code journalise
beaucoup ; une URL de la forme `mqtts://user:motdepasse@hote` finirait tôt ou tard dans les logs.
Colonnes distinctes : l'URL reste journalisable, le mot de passe ne l'est jamais.

### Solution écartée : tout en variables d'environnement

Une déclaration par suffixe numéroté (`MQTT_BROKER_2_URL`, `MQTT_BROKER_2_SYSTEMS=PT-BLOIS-01,…`)
avait été envisagée : plus simple, aucun changement de schéma, et les identifiants restaient dans
`.env` — donc hors de la base et hors des réponses d'API.

Écartée pour deux raisons de fiabilité :

1. **Le redémarrage.** Changer l'affectation d'un seul meuble impose de redémarrer le backend, ce qui
   réabonne tout le parc, republie l'écran d'accueil sur tous les dispositifs et perd l'état en
   mémoire (`runningSessions`, `pendingLockers`). Migrer un meuble ne doit pas avoir d'effet sur les
   autres clients.
2. **L'échec silencieux.** Une faute de frappe dans la liste de codes fait retomber le meuble sur le
   broker par défaut sans erreur : il devient sourd sans que rien ne le signale. Une clé étrangère
   rend cette erreur impossible.

S'ajoutent la configuration invisible depuis la console et la duplication de la source de vérité
entre `.env` et base.

### Impacts sur le code

**Extraction préalable d'un `MqttService`.** La possession du client, les abonnements et les 43
publications sortent de `StripeService`. Cette extraction se fait **à iso-fonctionnalité** — toujours
un seul broker, même configuration — pour être vérifiable en comparant les trames émises. C'est ce
code qui ouvre les casiers en clientèle : rien d'autre ne doit être mêlé à cette étape. Elle entame
au passage le premier point de dette technique de `TODO.md`.

**Toute la résolution passe par une seule fonction**, `resolveBroker(system)`. C'est ce qui permettra
de changer de stratégie plus tard sans toucher au reste.

**Un client par broker distinct, pas par meuble.** La clé du pool est l'identifiant du broker : les
meubles partageant un broker partagent une connexion. Cycle de vie associé — ouverture à la création
ou la réactivation d'un meuble, fermeture quand plus aucun meuble actif n'utilise ce broker.

**La résolution entrante devient portée par broker.** `SystemService.findOneByAnyTopic(topic)`
cherche aujourd'hui dans tous les meubles. Avec plusieurs brokers, deux meubles pourraient porter le
même nom de topic sur des brokers différents. Deux protections à conserver ensemble : l'unicité
globale des topics, déjà imposée par le contrôle 409 à la création d'un meuble, **et** la
transmission du broker d'origine à la résolution.

**Isolation des pannes.** Aujourd'hui, un broker injoignable met tout à l'arrêt. Un broker en échec ne
doit pas empêcher les autres de s'abonner.

**Récapitulatif au démarrage.** Afficher l'affectation broker par broker, dans l'esprit du résumé déjà
décrit dans `backend/MQTT_DIAGNOSTIC_GUIDE.md`.

**Console.** CRUD des brokers réservé au SUPER_ADMIN, et champ de sélection dans `SystemForm`.

### Sécurité

- **Le mot de passe ne doit sortir d'aucune réponse d'API.** Étendre le masquage déjà en place dans
  `SystemController.toResponse()` et `AccountController.toResponse()`, qui ne traitent aujourd'hui que
  `accounts.stripe_secret_key`.
- **mqtts ne suffit pas.** TLS chiffre et authentifie le serveur, pas les clients. Si le broker
  accepte encore les connexions anonymes, n'importe qui peut toujours publier `{"gache": 3}` et
  ouvrir un casier, simplement à travers un tunnel chiffré. Il faut `allow_anonymous false`, des
  identifiants **par dispositif** et des ACL limitant chaque dispositif à ses propres topics — c'est
  cette dernière mesure qui empêche le meuble d'un client d'agir sur celui d'un autre.
- **Ne jamais désactiver `rejectUnauthorized`.** Le certificat du nouveau broker provient d'une
  autorité publique : le magasin de confiance de Node suffit, aucune option TLS ni certificat CA à
  embarquer. Si une erreur TLS survient un jour, le correctif est du côté du certificat.
- Le mot de passe sera stocké en clair en base, comme `accounts.stripe_secret_key` aujourd'hui. Ce
  n'est pas satisfaisant, mais c'est cohérent avec l'existant ; la sortie de ces secrets vers un
  gestionnaire dédié est un sujet à part.

### Découpage

| Étape | Contenu | Remarque |
|---|---|---|
| 0 | Lire `MQTT_BROKER_USERNAME` / `MQTT_BROKER_PASSWORD` et les passer à `connect()` | Trois lignes, indépendant. Permet de valider la connexion mqtts au nouveau broker **avant** d'engager la refonte |
| 1 | Extraction du `MqttService`, à iso-fonctionnalité | Étape la plus risquée, à isoler |
| 2 | Table `brokers`, `resolveBroker()`, pool par broker, résolution entrante portée, isolation des pannes, récapitulatif au démarrage | |
| 3 | CRUD des brokers et sélection dans `SystemForm` | |
| 4 | Migration du client, meuble par meuble | Voir ci-dessous |

### Migration opérationnelle d'un meuble

Le mécanisme livré à l'étape 1 de la gestion des meubles (voir `CHANGELOG.md` du 2026-08-12) couvre
exactement ce besoin :

1. mettre le meuble **hors service** depuis l'écran `/systems` — le refus en 409 garantit qu'aucune
   partie n'est en cours, et l'écran « Hors service » avertit les clients ;
2. reconfigurer le dispositif vers le nouveau broker et renseigner `systems.broker_id` ;
3. **remettre en exploitation** — `applySystemActivation()` se réabonne, cette fois sur le bon client.

Aucune fenêtre pendant laquelle le backend écoute un broker et le dispositif publie sur l'autre, et
aucune caution Stripe abandonnée en route.

Une fois tout le parc migré : `MQTT_BROKER_URL` prend l'URL sécurisée, les surcharges sont vidées,
l'ancien broker est décommissionné et son adresse retirée de `backend/MQTT_DIAGNOSTIC_GUIDE.md`.

### Préalable

**Il n'existe aucun environnement de test.** Démarrer l'application avec le `.env` actuel publie sur
le broker de production et pilote du matériel en clientèle. Sans au minimum un mosquitto local — et
idéalement un meuble d'essai — le premier test réel de cette refonte se ferait sur des installations
en service. Pour du code qui ouvre des casiers et capture des paiements, c'est le prérequis à traiter
avant l'étape 1.

### Points ouverts

- Faut-il durcir l'ancien broker en attendant la fin de la migration ? Passer `allow_anonymous false`
  oblige à fournir des identifiants à **chaque dispositif**, soit le même déplacement terrain que la
  migration elle-même. Une restriction réseau sur le port 1883 (liste d'adresses autorisées) est une
  mesure intermédiaire qui ne demande aucune intervention sur le matériel.
- Rattacher un broker à un compte suffit-il en régime permanent, ou faut-il conserver la surcharge par
  meuble une fois les migrations terminées ?
