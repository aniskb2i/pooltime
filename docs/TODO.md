# TODO — Pooltime

Backlog commun aux deux dépôts (`backend/` et `web/`). Alimenté au fil de l'eau.

Convention : `- [ ]` à faire, `- [x]` fait — la ligne **reste en place**, datée et renvoyant au
`CHANGELOG.md`, pour que l'avancement se lise ici. Elle n'est retirée que lorsque la section entière
n'a plus d'intérêt.
Préfixes de périmètre : **[BACK]**, **[WEB]**, **[BDD]**, **[INFRA]**.
Quand une tâche vient d'un constat de code, indiquer le fichier et la ligne.

Dernière mise à jour : 2026-08-14

---

## En cours

### Suites de la gestion des meubles

Les étapes 1 (désactivation / retrait) et 2 (CRUD SUPER_ADMIN + écran d'administration) sont livrées,
voir `CHANGELOG.md` du 2026-08-12.

### Configuration d'un contrôleur — débloquée

- [x] **2026-08-14** — Le mappage des canaux (casiers, balances, LEDs) s'édite depuis `/lockers`,
      contrôleur par contrôleur. Le prototype `ControllerMappingForm` et la page `/controllers`,
      qui n'enregistraient rien, sont supprimés. **Rappel** : un `lockerMapping` vide fait toujours
      ignorer les trames `etat_contacts` au format tableau — sans effet sur les meubles `nextpool`,
      dont les trames sont indexées par numéro de casier.
- [x] **2026-08-14** — `PATCH` et `DELETE /systems/:id/controllers/:controllerId` synchronisent le
      cache mémoire, refusent un topic déjà pris et la suppression d'un contrôleur portant des
      casiers, et **réabonnent le serveur quand le topic change**. Les anciennes routes
      `/controllers/:id`, qui écrivaient en base sans toucher au cache, sont supprimées.

### Points ouverts

- [ ] **[BACK+WEB]** Reprise des cartes RFID et des utilisateurs vers un autre meuble au moment du
      retrait (`cards.system_id`, `users.system_id`). Sans risque pour l'historique : les parties
      référencent `card_id` directement.
- [ ] **[WEB]** Éprouver les **cas de refus** de l'écran `/systems` : mise hors service avec parties
      en cours (409), forçage. Le parcours nominal — création, édition, remise en exploitation — est
      validé en production le 2026-08-14 ; les refus ne se sont pas encore présentés.
- [x] **2026-08-13** — Audit des paramètres de route déclarés `number` alors qu'ils arrivent en
      chaîne : cinq corrigés (`open-locker/:id`, `cards?system_id`, `game-sessions/current?system_id`,
      `reports/income/monthly?year`, `stripe/payment-intents?limit`). C'est la classe de défaut qui
      avait produit le bogue `pendingLockers`.
- [x] **2026-08-13** — Les couleurs de LED sont réappliquées après chaque `boot` : elles ne
      survivent pas au redémarrage d'une carte.
- [x] **2026-08-14** — `getLockerBalanceState()`, code mort qui publiait sur un topic brut sans
      résolution de protocole, supprimé. Doublon `reports/sales/month/page copy.tsx` supprimé.
- [x] **2026-08-14** — Outillage TypeScript : `useUnknownInCatchVariables` rendu explicite (72
      erreurs `Property 'message' does not exist on type 'unknown'` sous `strict`), `baseUrl`
      remplacé par `paths` (déprécié en TS 7), et `moduleNameMapper` ajouté à Jest — sans lui aucun
      test ne pouvait importer par l'alias `src/...`.
- [ ] **[BACK]** Décider s'il faut un `ValidationPipe` global. Il n'y en a aucun : tout `@Param()`
      et tout `@Body()` arrive **non converti**. L'audit des paramètres mal déclarés est **fait**
      (2026-08-13, cinq corrigés), et les `Map` alimentées depuis une route sont saines ; reste le
      choix de fond, qui transformerait les corps de requête sur toutes les routes alors que
      `SystemService.update()` filtre déjà à la main et que les DTO n'ont aucun décorateur de
      validation. — `backend/src/main.ts` (pas de `app.useGlobalPipes`)
- [ ] **[INFRA]** `SYS_BLOIS_02`, casier 5 : la cellule de pesée publie `{"valide":false}` en
      permanence (constaté le 2026-08-13, cartes par ailleurs saines, `rssi` -54/-60). Intervention
      matérielle. Les neuf autres casiers mesurent normalement.
- [x] **2026-08-14** — Fuite corrigée : `GET /api/users/:id` renvoyait le compte client entier,
      `stripe_secret_key` comprise, et **toutes** les routes utilisateur renvoyaient le mot de passe
      haché. `UserController.toResponse()` masque les deux, sur le modèle de `SystemController`.
      Couvert par `user.controller.spec.ts`. Routes relues et saines : réponse de connexion
      (construite champ par champ), `SystemController`, `AccountController`.
- [ ] **[BACK]** **Autorisations** : `RolesGuard` laisse passer quand aucun rôle n'est déclaré, et
      15 routes n'en déclarent aucun — dont les 5 d'`AccountController`, les 5 de `LogController` et
      4 des 5 de `UserController`, suppression comprise. S'y ajoute l'absence de cloisonnement par
      compte sur les accès unitaires. **Conception écrite dans `AMELIORATIONS.md`** (2026-08-14) :
      matrice rôle × route à valider avec l'exploitation avant tout code.

---

### Support du meuble NextPool 2en1

Conception détaillée dans [`AMELIORATIONS.md`](AMELIORATIONS.md#support-du-meuble-nextpool-2en1-firmware-nextpool_meuble_10),
à partir de `docs/NextPool_Guide_MQTT.pdf`. Même meuble que celui raccordé au broker sécurisé : les
deux chantiers sont indissociables.

- [x] **2026-08-14** — Question de l'écran et du lecteur RFID **tranchée par le terrain** : ce sont
      bien un dispositif séparé, avec son propre `deviceTopic`, à côté de la paire `/action`
      `/event` du meuble. Le parcours client n'a donc pas à être repensé autour des deux boutons.
      L'affichage, en revanche, ne fonctionne pas comme sur les meubles existants : le boîtier
      télécharge un BMP 8 bits à une URL HTTP qu'on lui transmet.
- [x] **Étape A livrée** — discriminant `systems.protocol`, dérivation des topics `/action` et
      `/event`, résolution entrante tolérante au suffixe, branche `json.event` assouplie.
      Voir `CHANGELOG.md` du 2026-08-12.
- [x] **Étape B livrée** — charges utiles indexées par code de casier (contacts, balances, LEDs),
      champ `valide` traité, garde-fou de pesée après ouverture, affichage par URL et BMP 8 bits.
      Voir `CHANGELOG.md` du 2026-08-13.
- [x] **2026-08-14** — Statut « hors service » : `LockerStatus.DAMAGED` existait déjà mais n'était
      ni posable ni visible. Il se gère maintenant depuis `/lockers` (SUPER_ADMIN), éteint la LED,
      grise la carte et inerte ses commandes. **Distinct** du point ci-dessous : il dit que le
      casier est hors d'usage, pas que sa pesée est indisponible.
- [ ] **[BACK+BDD]** Remplacer les quatre repères de calibrage par une **bande de tolérance** autour
      de `raw_full` (± 4000 points), décidée sur la médiane de plusieurs lectures. Conception écrite
      dans `AMELIORATIONS.md` (2026-08-15), validée sur les données du parc : rapport de 9,7 pour 1
      entre la plus petite chute réelle par boule et la tolérance. Absorbe l'item « ne jamais décider
      sur une lecture isolée » et fournit le troisième état de casier ci-dessous.
- [ ] **[BACK]** Introduire un troisième état de casier. Le modèle n'a que `full: true/false` : une
      cellule muette (`valide: false`) reste indiscernable d'un casier vide. `applyBalanceMeasure()`
      conserve désormais l'état connu au lieu de conclure à tort, mais **rien ne signale la panne à
      l'exploitant** : le casier garde indéfiniment son dernier état et reste attribuable. Prévoir
      l'état et sa remontée sur l'écran `/lockers`. Deux formes possibles à trancher : une valeur
      supplémentaire dans `LockerStatus` (qui porte déjà `damaged`, mais dit l'état du casier, pas
      celui de la mesure), ou une colonne distincte — la seconde évite de confondre « casier hors
      service » et « pesée indisponible ».
      — `backend/src/stripe/stripe.service.ts` (`applyBalanceMeasure`)
- [ ] **[BACK]** Exploiter `hb` et `offline` pour alimenter `SystemStatus`, aujourd'hui jamais
      renseigné. Le contenu des battements est déjà traité et journalisé depuis le 2026-08-13, mais
      **aucune surveillance** n'en découle : une carte muette ne déclenche rien. Cadence réelle
      constatée : ~15 s par carte, et non 30 s.
- [ ] **[BACK]** Format de `show_msg` inconnu : la commande n'existe ni dans le code, ni dans les
      documents versionnés. Nécessaire pour envoyer des messages courts à l'appui des boutons plutôt
      qu'un BMP par écran. À obtenir de l'équipe matériel.
- [x] **2026-08-14** — `DEVICE_IMAGES_BASE_URL` renseignée en production : les écrans s'affichent
      sur le boîtier nextpool, vérifié en clientèle. **Le `.env` local reste vide** : sur un poste de
      développement, l'accueil ne s'affichera pas tant qu'elle ne l'est pas.
- [x] **2026-08-14** — Libellés des trois écrans construits pour nextpool (« Veuillez patienter »,
      « Présentez votre carte bancaire sur le lecteur. », « Casier n° N ») validés en clientèle. Ils
      remplacent `loading.jpg`, `payment.jpg` et `c{code}.jpg`, dont le contenu ne vivait que dans la
      mémoire des dispositifs existants.

### Support de plusieurs brokers MQTT

Conception détaillée dans [`AMELIORATIONS.md`](AMELIORATIONS.md#configuration-mqtt-par-meuble--support-de-plusieurs-brokers).
Déclencheur : un meuble a été raccordé à un broker sécurisé différent de `MQTT_BROKER_URL`, et le
client concerné doit y être migré.

- [ ] **[INFRA]** Monter un mosquitto de test. **Préalable à tout le reste** : sans lui, le premier
      essai de la refonte MQTT se ferait sur du matériel en clientèle.
- [x] **Étape 0 livrée** — `MQTT_BROKER_USERNAME` / `MQTT_BROKER_PASSWORD` lus et transmis à
      `connect()`, documentés dans `.env.example`. Voir `CHANGELOG.md` du 2026-08-13. **Reste à
      éprouver** : aucune connexion authentifiée n'a encore été établie, le broker actuel étant
      anonyme et les deux variables commentées dans le `.env` local.
- [x] **Étape 1 livrée** — `MqttService` extrait à iso-comportement, transport pur, flèche à sens
      unique via un `Subject` rxjs, ni `forwardRef` ni `EventEmitter2`. Vérifié par un test qui fige
      les trames émises. Voir `CHANGELOG.md` du 2026-08-14.
- [ ] **[BACK+BDD]** Étape 2 — table `brokers`, `systems.broker_id`, `accounts.broker_id`,
      `resolveBroker()`, un client par broker, isolation des pannes.
- [ ] **[WEB]** Étape 3 — CRUD des brokers (SUPER_ADMIN) et sélection dans `SystemForm`.
- [ ] **[INFRA]** Vérifier que le nouveau broker refuse les connexions anonymes et applique des ACL
      par dispositif : mqtts chiffre le transport mais n'authentifie pas les clients.

## À vérifier

- [ ] **[BDD]** Appliquer l'`ALTER TABLE systems` du `CHANGELOG.md` (2026-08-12) en production si
      `DATABASE_SYNCHRONIZE=false` sur le serveur. Sans objet en local, où le flag est à `true` et où
      la colonne `protocol` est déjà en service.
- [ ] **[INFRA]** Sauvegarder `backend/.env` et `web/.env` hors git (gestionnaire de secrets ou
      copie chiffrée) : ils ne sont plus versionnés depuis le passage en monorepo.
- [ ] **[INFRA]** Faire tourner les secrets présents dans l'historique des anciens dépôts GitHub
      (`DATABASE_URL`, `JWT_SECRET_KEY`, `APP_API_KEY`) : les retirer du `.gitignore` aujourd'hui ne
      les efface pas des commits déjà poussés.

### Hygiène du dépôt

**Le dépôt distant est privé** (confirmé par le propriétaire le 2026-08-14 ; une vérification
antérieure le croyait public, elle était erronée). La réécriture d'historique n'est donc **pas**
nécessaire, et ces points cessent d'être bloquants pour un push.

Ils restent à traiter pour deux raisons qui ne dépendent pas de la visibilité du dépôt : le premier
est une exposition **réseau**, pas une fuite de code ; les deux autres relèvent de l'hygiène, toute
personne ayant accès au dépôt disposant des secrets en clair.

- [ ] **[INFRA]** **Prioritaire, et sans rapport avec le dépôt** : le broker `34.155.2.61:1883`
      accepte les **connexions anonymes** sur une adresse publique. Un balayage de port suffit à le
      trouver ; les trames étant simples (`{"gache": <code casier>}`), cela permet d'**ouvrir à
      distance les casiers en clientèle**. Mettre `allow_anonymous false` et des ACL par dispositif,
      ou à défaut restreindre le port 1883 par liste d'adresses. `backend/MQTT_DIAGNOSTIC_GUIDE.md`
      cite l'adresse trois fois (lignes 110, 113, 188) : à retirer une fois le broker fermé.
- [ ] **[INFRA]** `web/src/auth.config.ts:18` contient **la clé d'API de production elle-même**, pas
      un exemple : sa valeur de repli est identique, caractère pour caractère, à l'`APP_API_KEY` des
      deux `.env`. Celle du backend (`jwt-auth.guard.ts:23`) s'arrête un caractère plus tôt, d'où
      l'échec d'authentification silencieux si une variable manque. Supprimer les deux replis.
- [x] **2026-08-15** — `web/data.sql` supprimé : jeu de test hérité d'un ancien schéma
      (`id_stripe_cus`, `casier_id`), dont la première ligne portait un nom et une adresse
      d'apparence réelle avec des identifiants Stripe authentiques. Aucun code ne le référençait.
      Il reste lisible dans l'historique — sans conséquence, le dépôt étant privé.
- [ ] **[INFRA]** Décider du sort de `citrec/pooltime-backend` et `citrec/pooltime-web`, désormais
      figés : archiver sur GitHub ou ajouter un README renvoyant vers le monorepo.

---

## Sécurité

- [ ] **[BACK]** `AccountController` ne porte **aucun décorateur `@Roles`**, ni sur la classe ni sur
      ses méthodes. `RolesGuard` renvoyant `true` quand aucun rôle n'est déclaré, tout utilisateur
      authentifié (SUPERVISOR compris) peut lister, créer, modifier et **supprimer** des comptes
      clients. Le menu ne montre l'écran qu'au SUPER_ADMIN, mais rien n'empêche l'appel direct.
      Correction évidente : `@Roles(['SUPER_ADMIN'])` sur la classe — à valider d'abord, car cela
      change les autorisations en production. Fait partie de la conception d'ensemble sur les
      autorisations, voir `AMELIORATIONS.md`. — `backend/src/account/account.controller.ts:9`
- [ ] **[BACK]** `findOneByRfidCode()` cherche une carte par son code **sans filtrer par système** :
      une carte enregistrée sur un meuble — y compris celui d'un autre compte client — est acceptée
      par n'importe quel dispositif. — `backend/src/card/card.service.ts:31`
- [x] Les deux `.env` sont sortis du versionnement, remplacés par des `.env.example` (commit
      `695b91e`). **Faire tourner les valeurs reste à faire** : elles figurent dans l'historique des
      anciens dépôts, voir la ligne correspondante plus haut.
- [ ] **[BACK+WEB]** Les valeurs de repli de `APP_API_KEY` codées en dur divergent d'un caractère
      entre `web/src/auth.config.ts:18` (`...T5VG`) et
      `backend/src/auth/jwt-auth.guard.ts:23` (`...T5V`) : une variable d'environnement manquante
      produit un échec d'authentification difficile à diagnostiquer. Supprimer les deux replis.
- [ ] **[BACK]** `ReportService` interpole `accountId` directement dans le SQL. La valeur vient du JWT
      vérifié, donc pas d'injection aujourd'hui, mais le motif ne doit pas être étendu à des valeurs
      venant du client. — `backend/src/report/report.service.ts`

---

## Dette technique

- [ ] **[BACK]** `StripeService` porte encore le protocole matériel, l'écran du dispositif, la
      machine à états des sessions et les crons. Le client MQTT en est sorti le 2026-08-14
      (`MqttService`) ; reste à séparer l'écran et le protocole de la machine à états des sessions.
      Le nom du service reste trompeur.
- [ ] **[BACK]** L'état d'exploitation vit en mémoire dans `StripeService` (`runningSessions`,
      `systemLocks`, `pendingLockers`, `blinkingLockers`) : le backend est mono-instance, tout
      redémarrage en cours de session perd le contexte. À documenter ou à externaliser avant tout
      passage en haute disponibilité.
- [ ] **[BACK]** Aucune migration : le schéma dépend de `DATABASE_SYNCHRONIZE`. Mettre en place les
      migrations TypeORM et passer le flag à `false` en production.
- [ ] **[BACK]** Les fichiers `*.spec.ts` sont le squelette généré par `nest g resource` (« should be
      defined », sans dépendances simulées) : 24 suites sur 27 échouent sur
      `Nest can't resolve dependencies`. Seul `stripe.service.spec.ts` teste quelque chose depuis le
      2026-08-14 (trames émises). Soit simuler les dépendances, soit supprimer l'échafaudage. Deux erreurs de compilation
      préexistantes sous `tsc --noEmit` (hors build de production) :
      `app.controller.spec.ts` référence `getHello()` qui n'existe pas, et `test/app.e2e-spec.ts` a un
      problème de typage `supertest`.
- [ ] **[WEB]** `src/api.ts` et `src/useApi.ts` sont deux enveloppes axios quasi identiques.
      Converger sur `useApi`.
- [ ] **[BACK]** `nestjs-i18n` est installé et `src/i18n/fr/` est vide : soit finaliser, soit retirer
      la dépendance.
- [ ] **[BACK]** Fautes de frappe dans l'API publique, à renommer si l'occasion se présente :
      `hanldePaymentIntentFailedError`, `istAvailableLocker`, `retriveFingerprint`.
- [x] *(2026-12-06, voir `CHANGELOG.md`)* **[WEB]** `/history` échoue en silence (`web/src/app/(main)/history/page.tsx:13`) : `error`
      renvoyé par `fetchData` est ignoré, et une réponse `{success:false, message}` (HTTP 200,
      `game-session.controller.ts:26`) est passée telle quelle à la `DataTable`. Dans les deux cas
      la table s'affiche vide, sans message. Aucun `emptyMessage` non plus pour distinguer
      « aucune partie pour ce compte » d'une panne. Constaté le 2026-12-06 en diagnostiquant une
      table vide qui venait en fait d'un compte sans session.
- [x] *(2026-12-06, voir `CHANGELOG.md`)* **[WEB]** `statusBody` (`history/page.tsx:49`) ne connait pas le statut `processing` :
      `statusMap[...]` vaut `undefined` et le rendu de la page plante dès qu'une session est dans
      cet état.
- [x] *(2026-12-06, voir `CHANGELOG.md`)* **[BACK][WEB]** `/game-sessions` renvoie toutes les sessions du compte avec leurs paiements,
      sans pagination (`game-session.service.ts:22-28`), et `/history` le redemande toutes les 5 s
      avec un délai axios de 10 s (`web/src/useApi.ts:7`). Suspecté d'être la cause d'une table
      vide en production (compte 3, 2026-12-06) — **non confirmé** : mesurer le temps de réponse
      sur le serveur avant de paginer côté serveur.
      Mesuré le 2026-12-06 sur la base locale (compte 3, 502 sessions) : SQL 10 ms, toutes les
      jointures passent par un index (`EXPLAIN`), ORM complet 74 ms, réponse de 596 Ko soit
      ~1,2 Ko par session. Les index ne sont donc pas en cause : le coût est le volume renvoyé,
      qui croît avec l'historique. Seul écart au plan : tri `created_at DESC` en filesort.
- [ ] **[BACK]** `GameSessionService.findAll()` n'a plus d'appelant depuis la pagination de
      `/game-sessions` (`game-session.service.ts:22`). À supprimer.
- [ ] **[BACK]** `findByAccount()` reste non paginé et sert encore `stripe.controller.ts:27` :
      même croissance avec l'historique, à examiner.
- [ ] **[WEB]** `useApi` relit la session NextAuth avant chaque requête (`web/src/useApi.ts:12`),
      soit un aller-retour de plus par appel, multiplié par les pages qui interrogent toutes les
      500 ms ou 1 s.
- [ ] **[WEB]** La session NextAuth complète, jeton d'accès compris, est écrite dans les logs du
      serveur web (lignes `session { user: { ... accessToken } }` vues dans pm2). À retirer.

---

## Idées / à trancher

- [ ] **[BACK]** Piloter la LED du dispositif à la désactivation (rouge fixe ?). Nécessite de
      connaitre la sémantique de `ledrvb` avec une durée nulle côté firmware.
- [ ] **[BACK]** Journaliser les changements d'état des meubles (qui a désactivé / retiré, quand,
      pourquoi) plutôt que de se contenter des logs console. La table `logs` existe déjà.
- [ ] **[WEB]** Afficher les meubles retirés dans l'historique et les rapports avec une mention
      explicite, pour que les chiffres passés restent lisibles après remplacement d'un meuble.
