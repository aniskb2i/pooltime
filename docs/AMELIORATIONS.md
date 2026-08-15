# Améliorations — propositions détaillées

Ce document contient les propositions d'évolution suffisamment lourdes pour mériter une conception
écrite avant réalisation. `TODO.md` reste la liste de tâches ; ici on explique **pourquoi** et
**comment**, y compris les solutions écartées et la raison de leur rejet.

Une proposition retirée de ce fichier est soit réalisée — elle passe alors dans `CHANGELOG.md` —
soit abandonnée, et dans ce cas on garde la trace de l'abandon.

---

## Support du meuble NextPool 2en1 (firmware NEXTPOOL_MEUBLE_10)

**Statut :** **partiellement réalisé** — étapes A et B livrées les 2026-08-12 et 2026-08-13, un
meuble en service (`SYS_BLOIS_02`). Restent l'adaptateur de protocole, la surveillance des cartes et
la mesure jusqu'à stabilité. — **Ouvert le :** 2026-08-12
**Source :** `docs/NextPool_Guide_MQTT.pdf` (non versionné, `docs/` est exclu de git)

### Ce qu'est le nouveau meuble

Deux ESP32 (`bank` 0 et 1) pilotant **10 casiers numérotés globalement de 1 à 10** — 1 à 5 sur la
carte 0, 6 à 10 sur la carte 1. Les deux cartes ne communiquent jamais entre elles : elles
s'abonnent au même topic de commandes et publient sur le même topic d'événements, chacune ignorant
en silence ce qui ne la concerne pas. Côté application, le routage est transparent : on adresse un
casier de 1 à 10 sans savoir quelle carte répond.

Chaque casier possède une cellule de pesée, une gâche à impulsion, un contact de porte et trois LEDs
RGB pilotées ensemble. Deux boutons — Confirmer et Annuler — sont câblés sur la carte 0 mais valent
pour le meuble entier.

### Le changement structurant : le modèle de topics

| | Meubles existants | NextPool 2en1 |
|---|---|---|
| Topics | `deviceTopic` (meuble) + un `controllerTopic` par contrôleur | **une seule paire par meuble** : `<base>/action` et `<base>/event` |
| Sens | publication et abonnement **sur les mêmes topics** | strictement séparés : on publie sur `/action`, on s'abonne à `/event` |
| Résolution du contrôleur | par le topic d'origine du message | **par le champ `bank`** présent dans chaque événement |
| Base | libre | `nextpool1/devices`, identique sur les deux cartes ; **un second meuble impose une autre base** |

C'est le point qui casse le plus de code : `SystemService.findOneByControllerTopic()`,
`findControllerByTopic()` et `findOneByAnyTopic()` reposent sur l'idée qu'un topic identifie un
contrôleur. Ici, un seul topic porte les événements des deux cartes et des dix casiers.

Conséquence de modélisation : puisque le routage est transparent et que **toutes les charges utiles
sont indexées par identifiant global de casier**, le plus simple est de représenter ce meuble par
**un seul `Controller`** portant ses 10 casiers, et non un par carte. Les deux réponses à une
commande globale se fusionnent alors naturellement par code de casier, sans avoir à manipuler `bank`.

### Différences de charges utiles

| Objet | Existant | NextPool 2en1 | Effet sur le code |
|---|---|---|---|
| Ouverture | `{"gache":N}` (v2) ou `{"action":"open","value":N}` (v1) | `{"action":"open","gache":N}` — la forme `{"gache":N}` reste acceptée mais déconseillée | **La commande actuelle fonctionne telle quelle.** Seul le retour change |
| Retour d'ouverture | événement `opened` | `{"rep/gache":N,"action":"open","etat":"ouvert","ouvert":true,"etat_contacts":{…},"bank":0}` — l'ouverture est **vérifiée**, la carte relit le contact | ✅ **fait le 2026-08-13** — la trame porte `etat_contacts` : elle est traitée par le bloc d'état, et l'ouverture confirmée résout la promesse de `forceOpenLocker()` |
| État des contacts | tableau, inversé, indexé par canal via `lockerMapping` | objet indexé par casier global : `{"1":0,"2":1,…}`, **1 = ouvert** | ✅ **fait le 2026-08-12** — `updateLockersContacts()` traite les deux formes. `lockerMapping` n'intervient pas sur la forme objet : le mappage est fait à bord |
| Balances (unitaire) | `{"rep/balance":N,…,"valeur":V}` | idem **plus `valide`** : `{"rep/balance":7,"valide":true,"valeur":123456,"grammes":420.5}` | ✅ **fait le 2026-08-12** — `valide` est désormais lu, voir le risque ci-dessous. `grammes` reste ignoré |
| Balances (global) | tableau inversé indexé par position | objet : `{"etat_balances":{"6":{"valide":true,…},"7":{"valide":false}}}` | ✅ **fait le 2026-08-12** — `updateBalances()` traite les deux formes |
| LEDs | tableau inversé avec `unshift(0)` | objet à clés **chaînes** : `{"ledrvb":{"3":4,"7":2}}`, ou scalaire pour tous, ou `{"3":{"couleur":6,"ms":500}}` | ✅ **fait le 2026-08-12** — forme objet émise pour un meuble `nextpool`. La forme `{"couleur","ms"}` (clignotement à bord) n'est pas utilisée |
| Clignotement | non géré (cron commenté, champ `blinkColorCode`) | **géré à bord** : un seul message, `ms` = demi-période | Le bricolage `blinkColorCode` devient inutile |
| Boutons | `{"event":"esp_call"}` / `"esp_cancel"` | ~~`{"bouton":"confirmer","bank":0}` / `{"bouton":"annuler","bank":0}`~~ — **abandonné le 2026-08-12** : le firmware conserve `esp_call` / `esp_cancel` | **Rien à faire**, le format existant est conservé |
| Interrogation initiale | `{"gache":""}` puis `{"toutes_les_balances":""}` | `{"status":""}` renvoie identité, contacts et poids en un message ; `{"calibration":""}` dit quels casiers sont calibrés | `initSystemState()` à adapter |

### Le risque le plus sérieux : `valide`

Une cellule muette ne publie **pas** un poids nul : le firmware marque `"valide": false` et **omet**
les champs `valeur` et `grammes`. Le code actuel ne teste pas ce champ. `handleBalanceUpdate()`
appellerait alors `closestVariable(undefined, …)`, dont toutes les comparaisons valent `NaN` : la
fonction renvoie `null`, le test `result === 'raw_full'` échoue, et **le casier est marqué comme non
plein**. Une cellule en panne se traduirait donc silencieusement par un casier considéré comme vide,
donc attribuable à un client alors qu'il contient peut-être un plateau.

À traiter en priorité, indépendamment du reste : `valide !== true` doit produire un état
« mesure indisponible », jamais un poids.

✅ **Traité le 2026-08-12.** `applyBalanceMeasure()` refuse de conclure sur `valide === false` ou sur
une `valeur` non numérique : l'état « plein » connu est **conservé**, et un avertissement nommant le
casier est journalisé. Reste ouvert : rien ne remonte cette panne à l'exploitant, et un casier dont
la cellule est morte garde indéfiniment son dernier état. C'est le sujet du « mesure indisponible »
comme état de casier à part entière, que le modèle actuel (`full` booléen) ne sait pas représenter.

### Capacités nouvelles qui n'existent pas côté application

- **Battement de cœur** : chaque carte publie `hb` avec son état complet — contacts et poids. Deux
  battements manqués signalent une carte muette. *Constaté sur `SYS_BLOIS_02` le 2026-08-13 : la
  cadence réelle est d'environ **15 s par carte**, et non 30 s.* Depuis cette date, le contenu de ces
  trames est traité comme tout autre état et **chaque battement est journalisé** avec l'état du cache
  qui en résulte (2026-08-13) ; **la
  surveillance elle-même (carte muette → `SystemStatus`) reste à faire**, étape 5.
- **Testament MQTT** : le broker publie `{"offline":true,"bank":N}` ~45 s après la disparition d'une
  carte. Aucune surveillance à écrire.
  Ces deux signaux donnent enfin un contenu réel à `SystemStatus.NON_FUNCTIONAL`, aujourd'hui
  inutilisé.
- **Ouverture vérifiée** : `rep/gache` dit si la porte s'est réellement ouverte. `forceOpenLocker()`
  peut résoudre sa promesse là-dessus plutôt que d'attendre un événement `opened` séparé.
- **Calibrage lisible et inscriptible** : `{"calibration":""}` indique quels casiers sont calibrés,
  et la forme objet permet de restaurer une sauvegarde sans poser de masse.

### Contradictions avec le comportement actuel

- **Ne pas peser juste après une ouverture.** Le guide est explicite : les gâches sont des bobines,
  leur commutation induit des pics sur les lignes de mesure, et il ne faut rien décider dans la
  seconde qui suit un `open`. Or `handleOpenedLocker()` publie `{"balance":N}` **toutes les 2 s
  pendant 6 s juste après l'ouverture**. Ce comportement est à revoir.
  ✅ **Traité le 2026-08-13** : toute demande de pesée passe par `requestBalance()`, qui la diffère
  si la dernière ouverture de gâche sur la **même carte** date de moins de 1500 ms. La demande est
  reportée, jamais abandonnée — c'est elle qui sert à constater la reprise d'un plateau. Le compte à
  rebours part de la **commande** et non de l'évènement d'ouverture, qui arrive déjà perturbé. Le
  garde-fou couvre du même coup la surdité de ~0,8 s de la carte pendant une ouverture, pendant
  laquelle une commande serait perdue sans notification. Réservé aux meubles nextpool.
- **Ne jamais décider sur une lecture isolée.** Les aberrations arrivent par rafales de plusieurs
  secondes ; deux ou trois lectures concordantes ne suffisent pas. Le code décide sur une seule
  mesure. **Repris par la proposition « Contrôle des boules par bande de tolérance »** en fin de
  document, qui en fait une condition de fonctionnement et non plus un raffinement.
- **Espacer les ouvertures d'environ une seconde** : une carte reste sourde ~0,8 s pendant une
  ouverture et ne traite qu'une commande à la fois.
- **Ni QoS 1 ni rétention** : une commande émise pendant une coupure est perdue sans notification.
  Chaque action doit être confirmée par son événement, jamais supposée appliquée.
- **Taille maximale ~1500 octets**, au-delà le message est ignoré.

### Question tranchée : l'écran et le lecteur RFID

✅ **Répondu par le terrain, les 2026-08-13 et 14.** C'est la **première lecture** qui est la bonne :
l'écran et le lecteur RFID forment un dispositif **séparé**, avec son propre topic, et le
`deviceTopic` subsiste à côté de la paire `/action` `/event` du meuble. Sur `SYS_BLOIS_02`, le
serveur s'abonne bien à `nextpool-blois/devices/f42dc99dba78/event`, une partie a été ouverte par
carte bancaire via Stripe Terminal, et le boîtier affiche des écrans. Le parcours client n'a donc
pas à être repensé autour des deux boutons.

**Mais l'affichage ne fonctionne pas comme sur les meubles existants** : le boîtier ne reçoit pas
l'image, il la **télécharge**. On lui transmet une commande `show_image` portant une URL, en HTTP —
jamais HTTPS — et le fichier doit être un **BMP 8 bits**. Traité le 2026-08-14 : tous les écrans du
parcours sont générés puis servis par URL pour un meuble nextpool. Reste inconnu : le format de
`show_msg`, qui permettrait d'envoyer un texte court au lieu d'une image.

Formulation d'origine de la question, conservée pour mémoire :

Le guide ne documente **aucune commande d'affichage** (`affiche_img_nom`, `affiche_img_env`), aucun
événement d'écran tactile (`touche_recu`) et aucun événement RFID (`code_rfid`). Or tout le parcours
client actuel repose dessus : conditions d'utilisation, récapitulatif, messages d'erreur, détection
de carte de fidélité.

Deux lectures possibles, à trancher avec l'équipe matériel :

1. l'écran et le lecteur RFID restent un dispositif séparé, avec son propre topic, hors du périmètre
   de ce guide — le `deviceTopic` actuel subsiste alors à côté de la paire `/action` `/event` ;
2. ce meuble n'a pas d'écran, et le parcours client doit être repensé autour des deux boutons —
   ce qui rendrait `SessionStartMode.SCREEN_TOUCH` inapplicable et laisserait le parcours sans canal
   de sortie vers le client.

**Aucune conception sérieuse n'est possible sans cette réponse.** C'est la première question à poser.

### Comment garder la compatibilité

Le point d'extension existe déjà : `systems.controller_software_version` sert aujourd'hui à choisir
entre deux formes de commande d'ouverture. Il est trop étroit — la différence porte désormais sur le
modèle de topics, le sens des publications, la forme de toutes les charges utiles et la résolution
des messages entrants.

Proposition : un **adaptateur de protocole** par meuble, `systems.protocol` valant `legacy` ou
`nextpool10`, avec deux implémentations d'une même interface :

```
encodeOpen(locker)            -> charge utile
encodeLeds(lockerStates)      -> charge utile
encodePoll()                  -> charge utile d'interrogation initiale
decode(topic, payload)        -> événement normalisé
  { type: 'contacts' | 'balances' | 'openResult' | 'button' | 'boot' | 'heartbeat' | 'offline',
    lockerStates, bank, ... }
publishTopic(system, controller) / subscribeTopics(system)
```

`StripeService` ne manipulerait plus que des événements normalisés, et toute la connaissance des
trames vivrait dans les adaptateurs. Les meubles existants gardent l'adaptateur `legacy`, à
iso-comportement.

Ce découpage rejoint celui déjà prévu pour le multi-broker : l'extraction du `MqttService` et
l'adaptateur de protocole isolent tous deux le transport et l'encodage de la logique métier. **Les
deux chantiers doivent être menés ensemble** — d'autant que ce meuble est précisément celui raccordé
au broker sécurisé `mqtt1.playzwell.com:8883`, ce qui rend les deux sujets indissociables en
pratique.

### Découpage proposé

| Étape | Contenu |
|---|---|
| 0 | ✅ **tranché les 2026-08-13/14** — écran et RFID sont un dispositif séparé, avec son propre topic ; l'affichage passe par une URL et un BMP 8 bits |
| 1 | ✅ **fait le 2026-08-12** — Traiter le champ `valide` sur les balances. Indépendant du reste, et à faire **avant** tout raccordement du nouveau meuble : `valide` est un champ du nouveau firmware, le risque décrit plus haut ne se matérialise qu'avec lui |
| 2 | ✅ **fait le 2026-08-14** — Extraction du `MqttService` (voir la proposition multi-broker) |
| 3 | Interface d'adaptateur + implémentation `legacy` à iso-comportement, vérifiée par comparaison des trames émises |
| 4 | ✅ **fait** (étapes A et B) — topics `/action` et `/event`, charges utiles indexées par casier. La fusion par `bank` s'est révélée inutile : les mises à jour partielles par code de casier suffisent |
| 5 | `hb` et `offline` exploités pour alimenter `SystemStatus` |
| 6 | Revoir les mesures de poids : ✅ **fait le 2026-08-13** pour la pesée dans la seconde suivant une ouverture ; **reste la mesure jusqu'à stabilité**, c'est-à-dire ne plus conclure sur une lecture isolée |

### Points de détail relevés

- **Confirmé sur trames réelles (`SYS_BLOIS_02`, 2026-08-13)** : chaque carte ne publie que la moitié
  des casiers (1–5 pour `bank` 0, 6–10 pour `bank` 1), en trames séparées. Les mises à jour
  partielles indexées par code de casier suffisent : `bank` n'a jamais eu besoin d'être manipulé, ce
  qui valide le choix d'un **seul `Controller` portant les dix casiers**.
- **`grammes` n'est pas un poids** : sur ce meuble il est strictement égal à `valeur`, la mesure
  brute (`{"valide":true,"valeur":1370665,"grammes":1370665}`), contrairement à l'exemple du guide
  (`"grammes":420.5`). Le firmware ne convertit pas. Ne rien fonder sur ce champ.

- Le code publie aujourd'hui **sur les topics auxquels il s'abonne**. Le nouveau firmware ne lit
  jamais `/event` : la séparation des sens interdit toute boucle de réaction. À respecter.
- L'identifiant client MQTT est tiré au sort à chaque démarrage
  (`mqtt_${Math.random().toString(16).slice(3)}`). C'est unique, donc acceptable, mais avec un client
  par broker il faudra **un identifiant distinct par connexion**, pas un seul partagé.
- Les codes couleur diffèrent des conventions actuelles du code (`4`, `2`, `7` pour plein/ouvert/
  fermé). **Confirmé en clientèle le 2026-08-14** : le rouge et le vert sont échangés entre les deux
  firmwares. Traité par une table de codes par protocole (`LED_COLOR_CODES`), déduite de
  l'observation et non d'une documentation. Le guide propose une convention explicite où **la porte ouverte prime sur le contenu**
  (blanc), avec jaune pour « bille(s) manquante(s) » et magenta pour « plateau absent ». À
  réconcilier — c'est un choix d'exploitation, pas technique.
- Les couleurs de LED **ne survivent pas à un redémarrage** de la carte : il faut les réappliquer
  après chaque `boot`. ✅ **fait le 2026-08-13** — chaque `boot` réapplique les LEDs de tous les
  contrôleurs du meuble.
- Le modèle de contenu du guide (`P_plateau`, `P_total`, `m_min`, hystérésis) est plus fin que les
  quatre repères actuels (`raw_empty`, `raw_minus_one`, `raw_full`, `raw_plus_one`). Les deux peuvent
  coexister, mais le guide distingue en plus « plateau absent » et « mesure indisponible », deux états
  que le code ne connaît pas.

---

## Configuration MQTT par meuble : support de plusieurs brokers

**Statut :** **étapes 0 et 1 réalisées** les 2026-08-13 et 2026-08-14 (identifiants lus,
`MqttService` extrait). Reste le pool par broker et sa configuration. — **Ouvert le :** 2026-08-12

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

`this.mqttClient` était utilisé à 43 endroits dans `stripe.service.ts`. Ce chiffre est tombé à 16
après la canalisation des publications par `publishToDevice()` / `publishToController()`, puis à
**zéro** : le client vit désormais dans `MqttService` (2026-08-14). Les variables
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

**Extraction préalable d'un `MqttService`.** ✅ **Faite le 2026-08-14** — voir `CHANGELOG.md`. La
possession du client, les abonnements et les publications sont sorties de `StripeService`, à
iso-comportement, vérifié par un test qui fige les trames émises. Le transport n'importe aucun
module métier : `MqttModule` ne dépend que de `ConfigModule`, et les messages entrants remontent par
un flux rxjs auquel `StripeService` s'abonne. Reste à y brancher le pool par broker.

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
| 0 | ✅ **fait le 2026-08-13** — Lire `MQTT_BROKER_USERNAME` / `MQTT_BROKER_PASSWORD` et les passer à `connect()` | Trois lignes, indépendant. Permet de valider la connexion mqtts au nouveau broker **avant** d'engager la refonte |
| 1 | ✅ **fait le 2026-08-14** — Extraction du `MqttService`, à iso-fonctionnalité | Vérifiée par un test qui fige les trames émises |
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

---

## Autorisations : rôles manquants et absence de cloisonnement par compte

**Statut :** analysé, non réalisé — **Ouvert le :** 2026-08-14
**Déclencheur :** la fuite de `GET /users/:id` corrigée le 2026-08-14 a mis en évidence que la route
n'était protégée par aucun rôle, et que le problème dépasse largement ce contrôleur.

### Le constat

`RolesGuard` **laisse passer quand aucun rôle n'est déclaré** :

```ts
const roles = this.reflector.getAllAndOverride(Roles, [context.getHandler(), context.getClass()]);
if (!roles) return true;
```

Combiné à `JwtAuthGuard`, cela signifie : *route sans `@Roles` = accessible à tout utilisateur
authentifié*, quel que soit son rôle et **quel que soit son compte client**. Oublier le décorateur
n'échoue pas, cela ouvre.

État relevé le 2026-08-14, contrôleur par contrôleur :

| Contrôleur | Couverture | Routes sans rôle |
|---|---|---|
| `account` | **aucune** | les 5 : liste, création, lecture, modification, **suppression** |
| `log` | **aucune** | les 5 |
| `user` | 1 route sur 5 | création, lecture, modification, **suppression** |
| `stripe` | 10 sur 13 | `GET /stripe/transactions` (les deux autres sont `@Public()`) |
| `card`, `controller`, `payment`, `system` | rôle au niveau de la classe | — |
| `game-session`, `locker`, `payment-method`, `report` | rôle sur chaque route | — |
| `auth` | `@Public()` | route de connexion, normal |

### Deux problèmes distincts, à ne pas confondre

**1. Les rôles manquants.** Un SUPERVISOR peut aujourd'hui supprimer un compte client ou un
utilisateur par un appel direct. C'est le plus visible, et le plus simple à corriger.

**2. L'absence de cloisonnement par compte.** Même correctement décorées, ces routes resteraient
transverses : `GET /users/:id`, `PATCH /users/:id` et `DELETE /users/:id` résolvent par identifiant
sans jamais comparer au compte de l'appelant. Un ACCOUNT_ADMIN du client A peut donc agir sur les
utilisateurs du client B. C'est le problème de fond, et le plus coûteux à traiter : il touche chaque
route qui prend un identifiant en paramètre.

Le motif à généraliser existe déjà — `SystemController.findAll()` filtre sur
`req.user.accountId` — mais il n'est appliqué qu'aux listes, jamais aux accès unitaires.

### Ce qui protège aujourd'hui, et pourquoi cela ne suffit pas

Le menu de la console (`AppMenu.tsx`) ne montre les écrans concernés qu'au SUPER_ADMIN. C'est une
protection d'affichage : elle n'empêche aucun appel direct à l'API avec un jeton valide. Tout
utilisateur légitime possède un tel jeton.

### Proposition

1. **Établir la matrice** rôle × route, à valider avec l'exploitation avant toute écriture de code :
   c'est une décision métier, pas technique. Qui, de l'ACCOUNT_ADMIN, du SYSTEM_ADMIN et du
   SUPERVISOR, doit pouvoir lire les utilisateurs, en créer, en supprimer ? Les journaux (`log`)
   sont-ils réservés au SUPER_ADMIN ?
2. **Décorer** chaque contrôleur au niveau de la classe, en surchargeant par route là où c'est plus
   restrictif — le motif déjà en place sur `system` et `card`.
3. **Cloisonner par compte** les accès unitaires : une fonction de garde commune qui compare
   l'`accountId` de la ressource à celui du jeton, sauf pour le SUPER_ADMIN. À introduire route par
   route, en commençant par `user` et `account`.
4. **Inverser le défaut de `RolesGuard`** : refuser quand aucun rôle n'est déclaré. À faire **en
   dernier**, une fois la matrice appliquée partout — c'est ce qui empêchera le prochain oubli
   d'ouvrir une route. Tant que des routes restent nues, cette inversion casse l'application.

### Solution écartée : n'inverser que le défaut du garde

Passer `RolesGuard` en refus par défaut sans établir la matrice d'abord couperait d'un coup une
vingtaine de routes, dont certaines utilisées par la console. Le remède serait pire que le mal, et
l'urgence conduirait à re-décorer à la hâte — donc trop largement.

### Risques

- **Cela change les autorisations en production.** Un rôle appliqué trop strictement casse un écran
  utilisé quotidiennement ; trop largement, il ne corrige rien. D'où la matrice d'abord.
- Aucun inventaire n'existe des rôles réellement attribués en base : à établir avant de trancher
  (`SELECT role, COUNT(*) FROM users GROUP BY role;`).
- Le cloisonnement par compte peut révéler des usages existants qui traversent les comptes — par
  exemple un support interne opérant sous un compte client. À vérifier avant de fermer.

### Points de détail relevés au passage

- `GET /api/test-device-image` (`app.controller.ts`) et `GET /api/stripe/terminal-test` sont
  `@Public()`, donc accessibles avec la seule clé d'API, et **publient sur un topic MQTT codé en
  dur** (`nextvd/PZ1DEV001`). Routes de test à retirer ou à protéger.
- `log` n'expose aucun rôle alors que la table est prévue pour tracer les actions d'exploitation :
  la protéger avant de commencer à s'en servir (voir *Idées* dans `TODO.md`).

---

## Contrôle des boules par bande de tolérance, au lieu de quatre repères

**Statut :** conçu, non réalisé — **Ouvert le :** 2026-08-15
**Origine :** proposition de l'exploitant pendant la campagne de calibrage, validée sur les données
réelles du parc (`lockers_export_2026-08-15`, 15 casiers calibrés sur 3 meubles).

### Ce que fait le code aujourd'hui, et pourquoi c'est fragile

`closestVariable()` compare la mesure aux quatre repères d'un casier — `raw_empty`,
`raw_minus_one`, `raw_full`, `raw_plus_one` — et retient **le plus proche**. C'est un classificateur
au plus proche voisin, **sans option de rejet** : il répond toujours l'un des quatre états. Un
plateau lesté d'un objet inconnu, une cellule déréglée, une valeur absurde : tout est ramené de
force au repère le plus proche et déclaré légitime.

S'y ajoute un défaut de données. Sur les 15 casiers calibrés du parc, l'écart vers le haut
(`raw_plus_one − raw_full`) et l'écart vers le bas (`raw_full − raw_minus_one`) devraient être
voisins, puisqu'il s'agit de la même boule. Ils ne le sont pas :

| Meuble / casier | −1 boule | +1 boule |
|---|---|---|
| ctrl 3, casier 1 | 44 200 | **135 204** |
| ctrl 3, casier 2 | 55 200 | **19 800** |
| ctrl 4, casier 8 | 46 000 | **22 000** |

Ces valeurs n'ont pas été mesurées, elles ont été saisies au jugé — et le classificateur s'en sert.
Un casier dont `raw_plus_one` n'est qu'à 19 800 au-dessus du plein classera « boule en trop » une
mesure parfaitement normale. **Deux des quatre repères sont du bruit déguisé en calibrage.**

### La proposition

Un plateau conforme pèse `raw_full`, à une tolérance près. Tout ce qui sort de la bande est une
anomalie — boule manquante, plateau vide ou absent, objet substitué plus lourd :

```
|médiane(mesures) − raw_full| ≤ TOLERANCE   ->  plateau conforme
sinon                                        ->  anomalie
```

Deux valeurs suffisent : `raw_full` **par casier**, et une `TOLERANCE` **globale**. `raw_minus_one`
et `raw_plus_one` disparaissent.

On passe d'une **classification** à une **validation** : le système peut enfin répondre « je ne
reconnais pas cette valeur ». C'est le gain principal ; l'économie de deux mesures par casier n'est
qu'un bénéfice secondaire.

### Ce que disent les données du parc

Chute réelle provoquée par le retrait d'une boule, sur les 15 casiers calibrés :

| Grandeur | min | médiane | max |
|---|---|---|---|
| `raw_full − raw_minus_one` | **38 800** | 50 000 | 67 300 |
| `(raw_full − raw_empty) / 16` | 48 019 | 55 000 | 66 500 |

Les deux méthodes se recoupent, ce qui confirme au passage les **16 boules** par plateau.

**Avec `TOLERANCE = 4000`, le rapport à la plus petite chute observée est de 9,7 pour 1.** Retirer
même la boule la plus légère déplace la mesure de près de dix fois la bande.

Une tolérance **globale** est justifiée : les gains des cellules varient d'un facteur 1,7 au plus
(38 800 à 67 300 points par boule), quand la marge de détection est de 10 pour 1.

### La condition de faisabilité, et la contrainte qu'elle impose

```
bruit  <  TOLERANCE  <  plus petite chute réelle
```

Le terme de droite est acquis (38 800 contre 4 000). Le terme de gauche est le point délicat. Au
repos, plateau immobile, le casier 8 de `SYS_BLOIS_02` a donné 1 573 963, 1 574 115, 1 574 126 —
puis **1 578 018**, soit 4 055 points d'écart sans que rien n'ait bougé. Trois lectures sur quatre
tiennent dans 163 points ; la quatrième dépasse à elle seule la bande.

**Conséquence : décider sur la médiane de plusieurs lectures n'est plus un raffinement, c'est une
condition de fonctionnement.** Sur une lecture isolée, une aberration de ce type accuserait un
client de fraude. La médiane rejette l'aberration isolée et rend les 4 000 points confortables des
deux côtés. Cela rejoint — et absorbe — le point « ne jamais décider sur une lecture isolée » resté
ouvert dans la proposition NextPool.

Les rafales de mesures existent déjà : `handleOpenedLocker()` interroge la balance 3 fois, et
`handleClosedLocker()` 3 fois également. Il s'agit de les conserver et d'en prendre la médiane, non
d'en ajouter.

### Ce que la méthode ne peut pas faire

« Hors bande ⇒ anomalie » est vrai. **« Dans la bande ⇒ honnête » est faux** : un objet de masse
équivalente à une boule passe inaperçu. C'est inhérent à la pesée, pas au schéma retenu, et cela
doit être dit à l'exploitation plutôt que laissé croire.

### Un diagnostic gratuit

`(raw_full − médiane) / m_moyen`, arrondi, donne le **nombre de boules manquantes** — avec
`m_moyen = (raw_full − raw_empty) / 16`, déjà calculable. Message d'exploitation autrement plus
utile qu'« anomalie », pour les mêmes constantes.

C'est la seule raison de conserver `raw_empty` : il ne sert plus à décider, seulement à convertir un
écart en nombre de boules, et à distinguer « plateau absent » d'un simple manque.

### Migration : aucune nouvelle campagne de mesure

`raw_full` est déjà `P_plein`, et il est renseigné sur les 15 casiers calibrés. `raw_empty` aussi,
sauf deux. Les colonnes `raw_minus_one` et `raw_plus_one` deviennent inutilisées : les laisser en
base le temps de valider, puis les supprimer.

Rien à remesurer sur le terrain, et les casiers non calibrés le restent — ils sont déjà signalés
comme tels par `applyBalanceMeasure()`.

### Impacts sur le code

- `closestVariable()` (`utils.ts`) n'a plus d'appelant : à supprimer.
- `applyBalanceMeasure()` porte la nouvelle règle et produit **trois verdicts** : conforme, anomalie,
  mesure indisponible (cellule muette ou casier non calibré). Ce troisième verdict est exactement
  l'état de casier manquant décrit dans `TODO.md` : les deux sujets se traitent ensemble.
- Un tampon des dernières mesures par casier, en mémoire, pour la médiane.
- `LockerForm` : deux champs de calibrage au lieu de quatre.
- `TOLERANCE` : constante du code dans un premier temps. Si un meuble se révèle plus bruyant que les
  autres, la porter en colonne sur `systems` plutôt que de l'élargir pour tout le parc.
- Le nombre de boules (16) est une constante d'exploitation : à sortir du code si un établissement
  joue avec un autre jeu.

### Solutions écartées

**Garder les quatre repères en ajoutant un seuil de rejet.** Reviendrait à conserver deux valeurs
dont les données montrent qu'elles sont fausses, et à régler un seuil supplémentaire par-dessus un
classificateur qu'on remplacerait de toute façon.

**Exprimer la tolérance en grammes.** Les mesures sont des points de convertisseur, propres à chaque
cellule ; il faudrait un facteur de conversion par casier, soit une valeur de plus à calibrer — ce
que la proposition cherche justement à éviter.

### Reste à trancher

- **La dérive.** Les cellules fluent avec la température et le temps. Une bande figée finira par
  produire de fausses anomalies sur un plateau complet. Prévoir un re-tarage périodique sur un état
  réputé bon — typiquement après une fin de partie normale — ou l'hystérésis proposée par le guide.
- **Que faire d'une anomalie ?** Refuser la clôture de la partie, alerter le personnel, ou seulement
  journaliser ? C'est une décision d'exploitation, à prendre avant l'implémentation : elle change ce
  que voit le client.
