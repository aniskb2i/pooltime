# Changelog

Modifications notables du projet Pooltime (`backend/` + `web/`).
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/). Dates au format AAAA-MM-JJ.

Convention : une section par date, puis par périmètre (Backend / Web / Documentation).
Rubriques utilisées : **Ajouté**, **Modifié**, **Corrigé**, **Base de données**, **Non vérifié**.
La rubrique *Non vérifié* liste ce qui n'a pas pu être testé au moment de la modification — à ne pas
supprimer tant que la vérification n'a pas été faite.

---

## 2026-08-12

### Documentation — conception du support multi-broker MQTT

#### Ajouté
- `AMELIORATIONS.md` : nouveau fichier réunissant les conceptions détaillées des évolutions lourdes,
  avant réalisation. `TODO.md` reste la liste de tâches, `AMELIORATIONS.md` explique le pourquoi et
  le comment, solutions écartées comprises.
- Première entrée : **support de plusieurs brokers MQTT**, déclenchée par le raccordement d'un meuble
  à un broker sécurisé (mqtts, avec identifiants) différent de `MQTT_BROKER_URL`. Retenu : une table
  `brokers` avec `systems.broker_id` et `accounts.broker_id`, résolution meuble → compte →
  environnement. La solution tout en variables d'environnement a été envisagée puis écartée : elle
  imposait un redémarrage de l'application — donc un impact sur tout le parc — pour déplacer un seul
  meuble, et une faute de frappe dans une liste de codes aurait rendu un meuble sourd en silence.
  Rien n'est réalisé à ce stade ; le préalable identifié est la mise en place d'un broker de test.

### Configuration — exclusion des .env et modèles versionnés

#### Ajouté
- `backend/.env.example` et `web/.env.example` : chaque variable est documentée (rôle, format,
  correspondance entre les deux projets), sans aucune valeur réelle. Vérifié : les modèles ne
  contiennent ni clé, ni identifiant de base, ni adresse de broker.
- Les modèles signalent les variables présentes dans les `.env` existants mais **jamais lues par le
  code** : `MQTT_TOPIC_PREFIX`, `MQTT_TOPIC_SUFFIX`, `STRIPE_API_BETA_VERSION`, `STRIPE_SECRET_KEY`
  côté backend, `PORT` côté web (les scripts npm imposent `-p 8084`).

#### Modifié
- `backend/.gitignore` et `web/.gitignore` : les lignes `.env` étaient **commentées**, ce qui avait
  fait entrer des identifiants réels dans l'historique des anciens dépôts. Elles sont décommentées.
  L'exclusion était déjà effective via le `.gitignore` racine ; elle est maintenant explicite dans
  chaque sous-projet.
- `README.md` : l'installation part de `cp .env.example .env`.

#### Sans effet sur les expositions déjà présentes
Cette entrée ne traite que les fichiers `.env`. Restent dans le code versionné, et donc dans le
commit `fee2e2b` : la clé `APP_API_KEY` codée en dur dans `backend/src/auth/jwt-auth.guard.ts` et
`web/src/auth.config.ts`, l'adresse du broker MQTT non authentifié dans
`backend/MQTT_DIAGNOSTIC_GUIDE.md`, et le jeu de données `web/data.sql`. Voir `TODO.md`.

### Backend + Web — Gestion des meubles par le SUPER_ADMIN, étape 2/2

Complète l'étape 1 : la désactivation et le retrait deviennent pilotables depuis la console, et la
création d'un meuble par l'API est rendue fonctionnelle.

#### Ajouté
- **Backend** — `POST /api/systems` réservé au SUPER_ADMIN, avec contrôle des champs obligatoires,
  résolution du compte client à partir de `accountId`, et refus (409) si le code, le terminal Stripe
  ou le topic sont déjà utilisés par un autre meuble : un topic ou un terminal partagé rendrait la
  résolution des messages MQTT et des webhooks Stripe non déterministe. Le meuble créé est abonné
  immédiatement à son topic, sans attendre un redémarrage.
- **Web** — Écran `/systems` (SUPER_ADMIN) : liste via `GET /api/systems?includeDisabled=true` avec
  état, compte client, nombre de casiers et date de retrait ; création, édition, mise hors service,
  retrait définitif et remise en exploitation.
- **Web** — `SystemForm` : formulaire en trois onglets (Identification, Dispositif, Tarification).
  En modification, le code, le terminal, le topic et le compte client sont verrouillés — les changer
  sur un meuble en service casserait la résolution MQTT et détacherait l'historique.
- **Web** — `SystemDeactivateDialog` : choix entre hors service réversible et retrait définitif,
  affichage des parties bloquantes renvoyées par le **409 `ACTIVE_SESSIONS`**, et forçage explicite
  avec avertissement sur les cautions Stripe non capturées.
- **Web** — Entrée de menu « Meubles » réservée au SUPER_ADMIN.

#### Modifié
- `POST /api/systems` est désormais réservé au **SUPER_ADMIN**. La classe `SystemController` déclare
  `SUPER_ADMIN`, `ACCOUNT_ADMIN`, `SYSTEM_ADMIN` et `SUPERVISOR` : la création de meuble était donc
  ouverte à ces quatre rôles. Changement d'autorisation à connaitre si un compte non
  super-administrateur s'en servait.
- `SystemModule` importe `AccountModule` pour résoudre le compte client à la création.

#### Corrigé
- `CreateSystemDto` n'exposait ni `terminalId` ni `deviceTopic`, alors que les colonnes sont NOT NULL :
  **toute création de meuble par l'API échouait**. Le DTO couvre désormais l'identification, le
  rattachement au compte client, le comportement du dispositif et la tarification. Le champ `logo`,
  qui ne correspondait à aucune colonne, devient `establishmentLogo`.
- `SystemService.create()` empilait le meuble dans le cache sans ses relations : les recherches par
  topic faisaient ensuite `system.controllers.some(...)` sur `undefined`, et `findByAccount()`
  déréférençait `system.account`. Le meuble est maintenant rechargé avec les mêmes relations que
  `loadSystems()`.
- `UpdateSystemDto` déclarait un champ `name` inexistant sur l'entité, qui aurait provoqué une
  `EntityPropertyNotFoundError`. Supprimé, ainsi que les redéclarations redondantes de `PartialType`.
- `SystemService.update()` filtre désormais les champs sur les colonnes réellement déclarées par
  l'entité, et journalise ceux qu'il ignore. Aucun `ValidationPipe` global n'étant configuré, le
  corps de requête arrive tel quel : un champ étranger faisait échouer toute la mise à jour.
- Le type `System` du frontend décrivait un champ `name` inexistant et ignorait `code`,
  `terminalId`, `deviceTopic`, `enabled`, `status` et `account`.

#### Sécurité
- `GET /api/systems` renvoyait l'entité `Account` complète, **clé secrète Stripe comprise**
  (`stripeSecretKey`), à tout utilisateur authentifié, y compris un SUPERVISOR. La réponse ne
  contient plus que l'identifiant et la raison sociale du compte. La copie est faite sans muter le
  cache de `SystemService`, qui renvoie ses objets par référence.
- `GET /api/accounts` et `GET /api/accounts/:id` renvoyaient également `stripeSecretKey`. Le champ
  est désormais retiré des réponses. Le retrait est fait dans le contrôleur et non par un
  `@Column({ select: false })` sur l'entité, qui aurait cassé la lecture interne de
  `StripeService.getStripeInstance()` et donc tous les paiements.
- **Non corrigé, décision à prendre** : `AccountController` ne porte aucun décorateur `@Roles`, ni
  sur la classe ni sur ses méthodes. `RolesGuard` laissant passer lorsqu'aucun rôle n'est déclaré,
  tout utilisateur authentifié peut lister, créer, modifier et supprimer des comptes clients.
  Ajouter la restriction change les autorisations en production : voir `TODO.md`.

#### Limites assumées
- Le rattachement d'un meuble à un compte client n'est pas modifiable après création : le déplacer
  emporterait tout son historique de parties et de paiements.
- Les contrôleurs ajoutés à un meuble après sa création ne sont pas abonnés automatiquement à leurs
  topics MQTT ; un redémarrage de l'application reste nécessaire.

#### Non vérifié
- Aucune exécution : ni le backend ni la console n'ont été démarrés (voir étape 1 — le `.env` pointe
  sur le broker MQTT réel). `npx nest build`, `npx tsc --noEmit` et `npx next build` passent, mais le
  comportement des formulaires, les appels réels et le rendu n'ont pas été testés.

### Backend — Désactivation et retrait d'un meuble (System), étape 1/2

Objectif : remplacer un meuble chez un client sans perdre l'historique ni casser la cohérence de la
base. L'historique n'étant atteignable que par la chaîne `game_sessions → lockers → controllers →
systems`, aucune suppression ni ré-affectation n'est possible : le meuble sortant est neutralisé
logiquement et reste en base.

Deux niveaux de neutralisation :
- `systems.enabled = false` → hors service réversible (maintenance) ;
- `systems.status = 'retired'` + `systems.retired_at` → retrait définitif, le meuble disparait de
  l'exploitation mais continue d'alimenter l'historique et les rapports.

#### Ajouté
- `SystemStatus.RETIRED` (`'retired'`) dans `src/types.ts`.
- Colonne `systems.retired_at` (`retiredAt`, nullable) sur l'entité `System`.
- `SystemService` : `isOperational()`, `findAllOperational()`, `findOneByAnyTopic()`, `deactivate()`,
  `activate()`.
- `DeactivateSystemDto` (`retire`, `force`).
- `PATCH /api/systems/:id/deactivate` (SUPER_ADMIN). Renvoie **409 `ACTIVE_SESSIONS`** avec la liste
  des parties non clôturées tant que `force` n'est pas passé ; `retire: true` déclenche le retrait
  définitif.
- `PATCH /api/systems/:id/activate` (SUPER_ADMIN) — annule une désactivation, y compris un retrait
  effectué par erreur.
- Paramètre `GET /api/systems?includeDisabled=true` pour voir aussi les meubles hors exploitation.
- `StripeService` : `displayOutOfServiceScreen()`, `applySystemDeactivation()` (écran « Hors service »
  puis désabonnement des topics), `applySystemActivation()` (réabonnement, écran d'accueil,
  resynchronisation des casiers).
- `UpdateSystemDto` : champs `enabled`, `status`, `retiredAt`.

#### Modifié
- `GET /api/systems` exclut désormais les meubles hors exploitation par défaut (les écrans Casiers,
  Parties et Configurations ne les proposent plus).
- Abonnement MQTT au démarrage limité aux meubles opérationnels, avec log des meubles ignorés.
- Garde-fous ajoutés sur les points d'entrée runtime : réception de tout message MQTT (filtre unique
  en tête de handler via `findOneByAnyTopic`), `handleActionEvent`, `startNewGameSession` (point de
  passage unique carte bancaire et RFID), `handleNewGameSession`, `resetScreen`,
  `displayPaymentSuccedMessage`, `hanldePaymentIntentFailedError` (affichage seul), et
  `POST /api/open-locker/:id` (409).
- Cron `checkSessionsEnabled` (05:00) restreint aux meubles opérationnels : un meuble retiré ne voit
  plus `enableSessions` remis à `true` chaque matin.
- `DELETE /api/systems/:id` refuse désormais (409 `HAS_HISTORY`) si le meuble porte des contrôleurs,
  et renvoie vers `deactivate`. Réservé à SUPER_ADMIN.
- `SystemModule` ↔ `StripeModule` câblés en `forwardRef` des deux côtés (même schéma que le couple
  `PaymentModule` ↔ `StripeModule` déjà en service) ; doublon `SystemModule` supprimé dans
  `StripeModule`.

#### Corrigé
- `SystemService.update()` ne recopiait dans le cache mémoire qu'une liste de champs écrite à la main,
  dont `enabled` et `status` étaient absents : la désactivation n'aurait jamais pris effet à chaud. La
  fusion est maintenant générique (seuls les champs réellement fournis) et faite sur place, ce qui
  préserve les relations et met à jour toutes les références déjà détenues. La méthode retournait par
  ailleurs l'objet périmé d'avant mise à jour.
- `SystemService.remove()` ne purgeait pas le cache mémoire : un meuble supprimé en base continuait de
  répondre aux messages MQTT jusqu'au redémarrage.
- Les `setTimeout(() => resetScreen(system), 14000)` déjà programmés et les webhooks tardifs
  écrasaient l'écran « Hors service » par l'écran d'accueil. Verrouillé au point de passage commun
  (`resetScreen`).
- `displayPaymentSuccedMessage()` ne vérifiait pas que le terminal correspondait à un système connu
  (plantage sur `system.deviceTopic` si introuvable).

#### Base de données
`DATABASE_SYNCHRONIZE=true` applique le changement au démarrage. Si le flag est à `false` en
production :

```sql
ALTER TABLE systems
  MODIFY COLUMN status ENUM('new','functional','non_functional','retired') NOT NULL DEFAULT 'new',
  ADD COLUMN retired_at DATETIME NULL AFTER status;
```

#### Non vérifié
- Résolution du cycle d'injection `SystemModule` ↔ `StripeModule` au démarrage : `npx nest build`
  passe, mais Nest ne résout le graphe de dépendances qu'au lancement. L'application n'a
  volontairement pas été démarrée — le `.env` pointe sur le broker MQTT réel et `onModuleInit` publie
  `resetScreen` / `initSystemState` sur les topics de chaque meuble opérationnel, ce qui piloterait le
  matériel en clientèle. **À confirmer au premier lancement.**

#### Limites assumées
- Le cron `checkCurrentSessions` continue de tourner sur les meubles hors exploitation : voulu, il
  finalise les parties `PENDING` restantes dans l'historique.
- La LED du dispositif n'est pas modifiée à la désactivation (sémantique de `ledrvb` avec une durée
  nulle inconnue) ; seul l'écran change.
- Si un encaissement Stripe arrive après une désactivation forcée, aucune partie n'est créée : un log
  `ERROR` trace le `PaymentIntent` à rembourser manuellement.
- Tant que l'écran d'administration de l'étape 2 n'existe pas, la réactivation d'un meuble ne passe
  que par l'API (Swagger sur `/api`).

### Documentation
- Ajout de `CLAUDE.md` à la racine : architecture, commandes, conventions et pièges du dépôt
  (orchestration réelle dans `StripeService`, cache mémoire de `SystemService`, protocole MQTT,
  multi-tenance Stripe, gardes globales d'authentification).
- Ajout de `CHANGELOG.md` et `TODO.md`.
- Ajout de `README.md` à la racine : présentation du produit, parcours client, modèle de données,
  rôles, installation, commandes et variables d'environnement des deux projets, points d'attention.
- `backend/README.md` et `web/README.md`, jusque-là les fichiers générés par NestJS et
  `create-next-app` et jamais adaptés, remplacés par un court renvoi vers le README racine.

### Infrastructure — passage en monorepo
- Dépôt git initialisé à la racine (branche `main`), puis consolidation des deux projets en un seul
  dépôt. Archives `.rar` déplacées dans `docs/`.
- Avant toute suppression, l'historique des deux sous-projets a été mis à l'abri sur GitHub :
  le commit `8ce9862` (2026-01-10) qui n'était pas poussé et le commit `faaaf8c` de l'étape 1 ont été
  poussés vers `citrec/pooltime-backend` (`a15b5ba..faaaf8c` sur `dev`). `web/` était déjà à jour sur
  `citrec/pooltime-web`.
- `backend/.git` et `web/.git` supprimés : les deux projets sont désormais versionnés par le dépôt
  racine. Les deux dépôts GitHub existants deviennent de fait des archives figées à cette date.
  Sauvegarde des deux `.git` conservée dans le scratchpad de session
  (`backend-git-backup.tar.gz`, `web-git-backup.tar.gz`) — à recopier ailleurs si elle doit survivre.
- `.gitignore` racine : `docs/`, dépendances et sorties de build, secrets. Les `.gitignore` de
  `backend/` et `web/` sont conservés et continuent de s'appliquer à leur sous-arborescence.
- **Les fichiers `.env` ne sont plus versionnés.** Les `.gitignore` des deux sous-projets avaient la
  ligne `.env` commentée, ce qui avait fait entrer des identifiants réels (`DATABASE_URL`,
  `JWT_SECRET_KEY`, `APP_API_KEY`) dans l'historique des anciens dépôts. Le `.gitignore` racine les
  exclut : ils doivent être sauvegardés hors git.
- Périmètre versionné à la racine : 751 fichiers, 5,1 Mo.

---

## Historique antérieur

Reconstruit a posteriori depuis les journaux git de `backend/` et `web/`. Les messages de commit
d'origine étant très courts, les entrées ci-dessous s'y tiennent : message, date, empreinte et
ampleur du diff, sans interprétation. Le détail n'est donné que pour les commits dont les fichiers ont
été réellement inspectés.

Cet historique vivait dans `backend/.git` et `web/.git`, supprimés le 2026-08-12 lors du passage en
monorepo. Il reste consultable sur `citrec/pooltime-backend` (jusqu'à `faaaf8c`) et
`citrec/pooltime-web` (jusqu'à `95f42fe`), ainsi que dans les sauvegardes du scratchpad de session.
Les empreintes ci-dessous renvoient donc à ces dépôts d'origine, pas au dépôt racine actuel.

### 2026-01-10 — Backend
- `8ce9862` **fixed system loading + device display** (10 fichiers, +624/−60). Chargement des systèmes
  rendu idempotent dans `SystemService` (promesse de chargement partagée, `ensureSystemsLoaded()`),
  fiabilisation de l'affichage sur les dispositifs, et ajout de nombreux contrôles de nullité dans
  `StripeService` sur la résolution système/contrôleur par topic. Ajout de la configuration Fontconfig
  requise par `canvas` 2.10+ (`fonts.conf`, `src/main.ts`, `FONTCONFIG_README.md`) et du
  `MQTT_DIAGNOSTIC_GUIDE.md`.

### 2025-03-02 — Backend
- `a15b5ba` **Erreur lors de finalisation de session** (3 fichiers, +18/−15).

### 2025-02-07 — Backend
- `7b56ebc` **Calcul des rapports des CA par date et heure de paiement** (1 fichier, +42/−2).

### 2025-02-03 — Backend + Web
- `1276f75` (backend, 2 fichiers, +31/−5) et `95f42fe` (web, 1 fichier, +8/−3) **ajout réponse
  synchrone pour ouverture casier**.
- `dfb1af2` (backend, 3 fichiers, +4/−5) **autoriser le superviseur d'activer/désactiver un casier**.

### 2025-02-02 — Backend + Web
- `01be9ed` (backend, 4 fichiers, +67/−42) et `2ea3141` (web, 9 fichiers, +367/−54) **CA par jour et
  par mois + total**.

### 2025-01-29 — Backend
- `92229f9` **Correction du bug session non terminée (Pstrike)** (3 fichiers, +15/−14).

### 2025-01-27 — Backend + Web
- `c2b8ea0` (backend) **First commit** : import du code, 141 fichiers, +18 455 lignes.
- `728b638` (backend) **first commit** : `README.md` seul (73 lignes).
- `0cd3baa` (web) **Amélioration de l'interface Configuration** (3 fichiers, +192/−261).
- `4abfaec` (web) **Initial commit** : import du gabarit d'administration PrimeReact et du code,
  605 fichiers.

### 2024-09-17 — Web
- `69c2345` **Initial commit from Create Next App** (14 fichiers).
