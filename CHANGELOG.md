# Changelog

Modifications notables du projet Pooltime (`backend/` + `web/`).
Format inspiré de [Keep a Changelog](https://keepachangelog.com/fr/). Dates au format AAAA-MM-JJ.

Convention : une section par date, puis par périmètre (Backend / Web / Documentation).
Rubriques utilisées : **Ajouté**, **Modifié**, **Corrigé**, **Base de données**, **Non vérifié**.
La rubrique *Non vérifié* liste ce qui n'a pas pu être testé au moment de la modification — à ne pas
supprimer tant que la vérification n'a pas été faite.

---

## 2026-12-08

### Backend et Web — conformité caisse (phase 0) : les rapports donnent le montant payé par les clients

**Corrigé** — les totaux additionnaient le net de commission Stripe (`backend/src/report/report.service.ts`)

- Le « montant total » du rapport du jour, le « total de la période », le « total annuel », le détail par
  moyen de paiement et le compteur « Revenues du jour » du tableau de bord additionnaient `amount_net`,
  c'est-à-dire le montant payé moins la commission Stripe. Le chiffre d'affaires affiché était donc
  inférieur à ce que les clients avaient payé.
- Chaque rapport renvoie désormais trois montants, toujours ensemble : `totalBrut` (payé par les clients,
  TTC), `stripeFees` (commission), `totalNet` (après commission). Les frais sont calculés comme
  `payé − net` : l'égalité brut − frais = net tient ligne par ligne, paiements en caisse compris.
- Champs ajoutés : `totalDayGross`, `totalDayFees`, `totalDayNet` (rapport du jour) ; `periodGross`,
  `periodFees`, `periodNet` (par jour) ; `yearGross`, `yearFees`, `yearNet` (par mois).
- Champs existants **dont la valeur change** : `totalDayIncome`, `periodIncome`, `yearTotal` et
  `total_amount` valent maintenant le montant payé. Un ancien écran les affiche donc en brut.
- Tableau de bord : « Revenues du jour » devient « Chiffre d'affaires du jour » (montant payé).

**Modifié** — Web : récapitulatifs et détails (`web/src/components/ReportAmounts.tsx`, nouveau)

- Rapport du jour (`reports/zcaisse`, `reports/sales/day`) : la ligne « Montant Total » est remplacée par
  trois lignes — chiffre d'affaires TTC (payé par les clients), frais Stripe, revenu net de frais — suivies
  d'une phrase d'explication, imprimée avec le rapport.
- Détail par moyen de paiement : trois colonnes au lieu d'un « Total ».
- Rapports par jour et par mois : pied de tableau à trois totaux ; les colonnes « Total brut » et « Total
  net » sont renommées comme le récapitulatif.
- Historique : la colonne « Paiements (net) » affiche d'abord le montant payé, puis les frais et le net
  quand il y a des frais.

**Non vérifié**

- Rien n'a été vu à l'écran : serveur et console non démarrés. Vérifié par compilation (`tsc`) des deux
  projets et par un test des totaux (`report-totals.spec.ts`).
- Aucune TVA n'est affichée : Pooltime n'enregistre aucun taux. À décider avec l'exploitant.
- Les rapports par jour et par mois ne filtrent pas les paiements « non encaissables » (tickets
  prépayés), contrairement au rapport du jour : comportement antérieur, non modifié.

## 2026-12-06

### Backend — conformité caisse (phase 0) : rôles manquants et injection SQL des rapports

**Corrigé** — injection SQL (`backend/src/report/report.service.ts`)

- `date`, `start_date` et `end_date`, lus dans l'URL, étaient recopiés tels quels dans le texte des
  requêtes de `zcaisseByDate` et `incomeByDate`. Toutes les valeurs passent désormais en paramètres
  liés (`?`), y compris le compte et l'année.
- Une date qui n'est pas au format `AAAA-MM-JJ`, ou qui n'existe pas (31 février), est refusée avant
  d'interroger la base. Année hors 2000–2100 refusée.

**Corrigé** — routes sans rôle (treize routes n'exigeaient qu'une connexion)

- `accounts` : `POST`, `PATCH`, `DELETE` réservées au super administrateur. `GET` et `GET :id` :
  le super administrateur voit tout, les administrateurs de compte et de meuble seulement leur compte.
- `users` : `POST`, `PATCH :id`, `DELETE :id` réservées au super administrateur et à l'administrateur
  de compte. Ce dernier n'agit que sur les utilisateurs de son compte, ne peut ni créer ni modifier
  un super administrateur, ni déplacer un utilisateur vers un autre compte. `GET :id` : sa propre
  fiche, ou les mêmes règles.
- `log` : lecture et création réservées au super administrateur ; `PATCH` et `DELETE` retirées.
- Avant : un superviseur pouvait supprimer le compte d'un client ou se donner le rôle de super
  administrateur.

**Vérifié** (base locale, compte de 627 paiements sur 54 jours)

- Les six rapports donnent des résultats identiques avant et après.
- La date `2026-01-01' OR '1'='1` renvoyait 1 129 sessions avec l'ancien code ; elle est refusée.

**Non vérifié**

- Serveur non démarré : les rôles n'ont pas été essayés avec de vrais comptes (superviseur,
  administrateur de compte). À faire avant la mise en production.
- Non corrigé, à traiter : `jwt-auth.guard.ts` accepte une clé d'API de secours écrite dans le code
  quand `APP_API_KEY` n'est pas définie ; le webhook Stripe accepte toute requête (signature
  reportée, faute d'accès aux comptes Stripe des clients).

### Backend — conformité caisse (phase 0) : routes de modification et de suppression retirées

Un encaissement enregistré ne doit pouvoir être ni modifié ni supprimé par l'API.

**Modifié**

- `PATCH /game-sessions/:id` et `DELETE /game-sessions/:id` retirées
  (`backend/src/game-session/game-session.controller.ts`) : elles permettaient de modifier tous les
  champs d'une session encaissée, ou de la supprimer.
- `GET /stripe/transactions` retirée (`backend/src/stripe/stripe.controller.ts`) : elle réécrivait le
  montant des sessions et des paiements déjà enregistrés, sans contrôle de rôle.
- Aucun écran n'appelait ces routes. La page web « Transactions stripe » utilise
  `/stripe/payment-intents` et n'est pas concernée.

**Non vérifié**

- Tests et démarrage du serveur non lancés : compilation TypeScript seule (`tsconfig.build.json`).

### Web — `/history` n'échoue plus en silence

Signalement : table vide sur `/history` alors que la base contient des sessions, sans aucune erreur
côté navigateur, backend ou frontend. La cause n'est **pas établie** (voir *Non vérifié*) ; cette
modification rend la panne visible, elle ne la résout pas.

**Corrigé** (`web/src/app/(main)/history/page.tsx`)

- L'erreur renvoyée par `fetchData` était ignorée : un délai dépassé ou une erreur réseau donnait
  une table vide. Elle s'affiche désormais dans un bandeau au-dessus de la table.
- Une réponse `{success:false, message}` en HTTP 200 (`game-session.controller.ts:26`) était passée
  telle quelle à la `DataTable`. Son message est affiché, et la table ne reçoit plus qu'un tableau.
- Le statut `processing` était absent de `statusMap` : le rendu de la page plantait dès qu'une
  session passait par cet état. Statut ajouté, et un statut inconnu s'affiche tel quel au lieu de
  faire planter la page.

**Ajouté**

- `emptyMessage` sur la table : « Aucune partie pour ce compte », ou « Historique indisponible »
  quand le chargement a échoué.

**Non vérifié**

- Aucun essai dans un navigateur : seuls `tsc --noEmit` et `next lint` ont été passés.
- Cause de la table vide en production pour le compte 3. Sur la base locale (dernière session le
  2025-03-02), `findByAccount(3)` renvoie 502 sessions en 89 ms : le code de la requête n'est pas en
  cause sur ces données. Deux hypothèses restent ouvertes — délai axios de 10 s dépassé faute de
  pagination, ou requête renvoyant réellement `[]` sur les données du serveur. Le bandeau d'erreur
  permettra de les départager une fois déployé.
- **Après déploiement (2026-12-06) : la table s'affiche de nouveau** pour le compte 3. Aucune des
  corrections ci-dessus ne peut expliquer à elle seule le retour des données : elles n'agissent que
  sur l'affichage des erreurs et du statut. L'explication la plus probable est le `npm run build`
  et le redémarrage pm2 eux-mêmes (build précédent périmé ou incohérent), sans preuve. Cause
  d'origine toujours inconnue ; si la table se vide de nouveau, le bandeau dira pourquoi.

### Backend + Web — pagination de l'historique côté serveur

`/history` était lent : `GET /api/game-sessions` renvoyait tout l'historique du compte, avec casier,
carte et paiements, pour une table qui affiche 10 lignes, et la page le redemandait toutes les 5 s.
Les index ne sont pas en cause (toutes les jointures en utilisent un, SQL en 10 ms).

**Modifié — contrat de `GET /api/game-sessions`**

- Paramètres `page` (à partir de 0, défaut 0), `rows` (défaut 10, plafonné à 100) et
  `payment_intent` (recherche partielle sur l'identifiant de paiement Stripe).
- La réponse n'est plus un tableau mais `{ data: [...], total }`. **Rupture de contrat** : le
  backend et le front doivent être déployés ensemble. `/history` est le seul consommateur.
- `GameSessionService.findPage()` ajouté, trié par `created_at` puis `id` décroissants pour un
  ordre stable entre les pages. Un `ACCOUNT_ADMIN` dont le jeton ne porte pas de compte reçoit
  une erreur au lieu de l'historique de tous les comptes.
- `web/src/app/(main)/history/page.tsx` : table en mode `lazy`, choix de 10 / 25 / 50 lignes, filtre
  « Paiement Stripe » envoyé au serveur. Les paramètres sont dans l'URL parce que `useApi` prend
  l'URL comme clé de cache SWR. Le `console.log` de la liste des sessions est retiré.

**Vérifié** sur la base locale (compte 3, 502 sessions), service appelé directement : une page de
10 lignes en 15 ms et 12 Ko, contre 596 Ko auparavant ; parcours de toutes les pages sans perte ni
doublon, dans le bon ordre ; cloisonnement par compte, y compris avec le filtre.

**Non vérifié**

- Aucun essai de bout en bout : ni la route HTTP, ni la page dans un navigateur. Le backend n'a pas
  été démarré sur ce poste (il se connecte au broker MQTT). `tsc --noEmit` et `next lint` passent
  côté web ; côté backend, `tsc` ne signale que deux erreurs antérieures dans des fichiers de test
  (`app.controller.spec.ts`, `test/app.e2e-spec.ts`).
- Comportement du filtre de colonne PrimeReact en mode `lazy`.
- Gain réel sur le serveur, dont le volume n'a pas été mesuré.

---

## 2026-08-15

### Documentation — `TODO.md` et `AMELIORATIONS.md` déplacés dans `docs/`

Les deux documents de travail rejoignent `docs/`. `CHANGELOG.md` reste à la racine.

**La règle d'exclusion a dû être réécrite** : `docs/` était ignoré en entier — le répertoire porte
~111 Mo d'archives `.rar` et le guide PDF du fournisseur. Déplacer les deux fichiers tels quels les
aurait silencieusement sortis du versionnement. L'exclusion porte désormais sur le **contenu** et
réinclut les `.md` :

```
docs/*
!docs/*.md
```

Cette forme est obligatoire : git refuse de redescendre dans un répertoire exclu par `docs/`, et une
réinclusion `!docs/TODO.md` n'aurait alors eu aucun effet. Vérifié après déplacement — les deux
documents sont suivis, le PDF et les archives restent ignorés.

Renvois mis à jour dans `README.md` et `CLAUDE.md`. Les liens internes entre les deux documents sont
relatifs et restent valides, les fichiers ayant été déplacés ensemble.

### Supprimé — `web/data.sql`

Jeu de données d'essai hérité d'un schéma disparu (`id_stripe_cus`, `casier_id`), sans aucun
référencement dans le code. Sa première ligne portait un nom et une adresse électronique d'apparence
réelle, accompagnés d'identifiants Stripe à la forme authentique — client, intention de paiement,
moyen de paiement ; les 29 suivantes étaient fabriquées.

Le fichier reste lisible dans l'historique git. Sans conséquence ici, le dépôt distant étant privé —
un constat antérieur le croyait public, il était erroné.

---

## 2026-08-14

### Vérifié en production

Tout ce qui précède — livraisons des 12, 13 et 14 août — a été **déployé et éprouvé en clientèle le
2026-08-14**, sur le parc existant et sur le meuble NextPool `SYS_BLOIS_02`. Sont donc confirmés en
conditions réelles : l'extraction du `MqttService` (connexion, abonnements, réception), l'affichage
par URL et BMP 8 bits sur le boîtier NextPool, les couleurs de LED, le traitement des battements de
cœur et du cache des casiers, l'ouverture manuelle, l'édition du mappage des contrôleurs et les
compteurs de l'accueil.

**En particulier, la table de couleurs NextPool — déduite d'une observation et non d'une
documentation — est validée**, de même que les libellés des trois écrans construits pour le boîtier,
qui étaient une proposition.

Les rubriques *Non vérifié* conservées ci-dessous ne portent plus que sur ce qu'un fonctionnement
nominal ne peut pas démontrer, et qui reste donc à éprouver le jour où le cas se présente :

- les refus : `409` sur un casier réservé, sur un contrôleur portant des casiers, sur un topic déjà
  utilisé, et le `403` sur un changement de statut par un non-SUPER_ADMIN ;
- le réabonnement après changement du topic d'un contrôleur ;
- la connexion authentifiée au broker, le broker actuel étant toujours anonyme ;
- le report d'une pesée, qui ne se déclenche que sur collision avec une ouverture ;
- le retour à la normale d'une cellule de pesée en panne — le casier 5 de `SYS_BLOIS_02` est
  toujours muet.


### Backend — Un meuble retiré ne compte plus sur l'accueil

Sur le tableau de bord d'un compte, les casiers d'un meuble **retiré** étaient encore comptés dans la
carte « Casiers » et figuraient dans le graphique des parties par casier.

#### Corrigé
- `ReportService.getCounters()` : le décompte des casiers joint désormais `systems` et écarte
  `status = 'retired'`. La jointure est faite **dans les deux cas**, avec ou sans compte : le SUPER_ADMIN
  ne joignait pas `systems` du tout et comptait donc tous les casiers du parc, retirés compris.
- `GameSessionService.getSessionsByLockerStats()` : même filtre sur le graphique.
- Le statut est interpolé depuis l'énumération `SystemStatus.RETIRED`, pas écrit en clair, pour que
  les deux requêtes suivent une éventuelle évolution de l'énumération.

#### Volontairement inchangé
Les trois autres compteurs — parties du jour, parties en cours, revenus du jour — ne sont pas
filtrés. Ils portent sur l'activité du jour, qu'un meuble retiré ne produit plus : le filtre serait
sans effet aujourd'hui, mais **retrancherait des recettes réelles** si un meuble était retiré en
cours de journée après avoir encaissé.

#### Non vérifié
`tsc --noEmit` passe. Les deux requêtes n'ont pas été exécutées contre une base : à confirmer sur
l'écran d'accueil d'un compte possédant un meuble retiré.

### Backend + Web — LEDs par état, et mise hors service d'un casier

#### Ajouté
- **Deux couleurs de plus**, exprimées comme les autres par leur nom puis encodées par protocole :
  `bleu` (code 1) et `eteint` (code 0). Identiques sur les deux firmwares — cohérent avec l'échange
  des seuls bits du rouge et du vert.
- La couleur suit désormais l'état du casier **par ordre de priorité** :

  | État | Couleur |
  |---|---|
  | désactivé ou hors service | éteint |
  | ouvert et plein | rouge |
  | ouvert et vide | vert |
  | fermé et **réservé** | **bleu** |
  | fermé et plein | blanc |
  | fermé et vide | vert |

  Le retrait de l'exploitation prime sur tout le reste : une LED allumée invite le client à se
  servir d'un casier qui ne doit pas l'être.
- `PATCH /api/lockers/:id/state` (activation et mise hors service). Exposée sur `AppController` et
  non sur `/lockers` parce qu'elle doit **réémettre les LEDs juste après** — ce qui demande
  `StripeService`, que `LockerModule` ne peut pas injecter sans cycle. Même raison que
  `open-locker/:id`. Sans cela, la LED garderait sa couleur jusqu'au prochain évènement matériel,
  qui peut ne jamais venir sur un meuble au repos.
- **Web** — bouton de mise hors service sur chaque casier, réservé au SUPER_ADMIN. Un casier hors
  service s'affiche **sur fond gris**, son image en niveaux de gris, et **ses deux commandes sont
  inertes** : le cadenas et l'interrupteur d'activation. Le badge affiche « hors service ».

#### Le statut existait déjà
`LockerStatus.DAMAGED` était présent dans le modèle mais **aucune interface ne permettait de le
poser ou de le retirer**, et il ne changeait ni l'affichage ni les LEDs. Il n'y avait donc rien à
ajouter au schéma. À ne pas confondre avec « mesure indisponible » (cellule de pesée muette), qui
reste à modéliser séparément — voir `TODO.md`.

#### Corrigé
- Deux garde-fous côté serveur : le changement de statut est refusé (403) à qui n'est pas
  SUPER_ADMIN — la console ne le montre qu'à lui, mais rien n'empêchait un appel direct — et le
  retrait d'un casier **réservé** est refusé (409), sous peine de couper un client de son plateau.
- Le libellé de la confirmation d'activation était inversé : il proposait « activer » sur un casier
  déjà activé.

#### Vérifié
Un test parcourt les **sept états** et vérifie le code émis pour chacun, ordre de priorité compris.
9 tests verts sur les trames, `npm run build` passe côté web.

#### Non vérifié
Aucun essai sur matériel : ni les nouvelles couleurs, ni le refus 409 sur un casier réservé.

### Backend — NextPool : rouge et vert échangés sur les LEDs de casier

Signalé en clientèle : un casier attendu vert s'allume rouge, et inversement, sur le meuble nextpool.

#### La cause n'est pas dans notre code
`lockerColorCode()` était partagé par les deux protocoles : le **même nombre** partait vers les deux
firmwares, seule la forme du conteneur différant — tableau inversé précédé d'un 0 pour le parc
existant, objet indexé par code de casier pour nextpool. L'inversion vient donc de la table de
couleurs du firmware, pas de l'émission. C'était d'ailleurs annoncé dans `AMELIORATIONS.md` : « les
codes couleur diffèrent des conventions actuelles du code, à réconcilier ».

#### Corrigé
- Les couleurs sont désormais exprimées par leur **nom** (`vert`, `rouge`, `blanc`) et encodées par
  une table `LED_COLOR_CODES` propre à chaque protocole. L'intention se lit enfin dans le code, et
  le codage se corrige en un seul endroit.
- Table nextpool : rouge = 2, vert = 4 — l'inverse du parc existant. Le blanc (7) et l'éteint (0)
  sont identiques, ce qui est cohérent avec une lecture des deux premiers bits du masque dans
  l'ordre inverse : parmi les couleurs que le serveur émet, seules ces deux-là diffèrent.

#### Vérifié
Le test des trames a montré que **seule la trame nextpool change** : celle du parc existant est
restée identique, octet pour octet. Un test supplémentaire compare les deux encodages d'une même
couleur. 8 tests verts.

#### Non vérifié
**La table nextpool est déduite de l'observation, non d'une documentation.** Elle traite les deux
couleurs signalées ; si le firmware publie un jour sa table, c'est `LED_COLOR_CODES` et rien d'autre
qu'il faut corriger. À confirmer en clientèle sur les trois états : casier vide (vert), ouvert et
plein (rouge), fermé et plein (blanc).

Non traité : les LEDs du **dispositif** (`blink()`, `deviceLight()`) empruntent un tout autre format,
un triplet `[r, v, b]` en 0/255 envoyé au boîtier et non au contrôleur. Si le boîtier inverse lui
aussi deux composantes, cela se verra sur les clignotements rouge et vert de fin de partie — à
regarder séparément.

### Backend — Fuite de la clé Stripe et du mot de passe par les routes utilisateur

`GET /api/users/:id` renvoyait le **compte client entier**, `stripe_secret_key` comprise :
`UserService.findOne()` charge `relations: ['account']` sans restriction et le contrôleur renvoyait
l'entité telle quelle. Constaté lors de la relecture du 2026-08-14 de l'item « vérifier qu'aucune
autre route ne laisse ressortir `stripeSecretKey` ».

Second défaut trouvé au même endroit : la colonne `password` n'a pas de `select: false`, donc le
**mot de passe haché sortait sur toutes les routes** utilisateur — liste comprise.

#### Corrigé
- `UserController.toResponse()` retire le mot de passe et réduit le compte à `id` et `companyName`.
  Appliqué à la création, à la liste et au détail. Masquage **à la sortie du contrôleur**, comme
  `SystemController` et `AccountController` : les appelants internes gardent l'entité complète, dont
  la création d'un utilisateur a besoin pour rattacher le compte.

#### Vérifié
`user.controller.spec.ts` : 4 tests couvrant l'absence du mot de passe et de la clé, la conservation
des champs utiles, le masquage de chaque ligne de la liste, et le cas de l'utilisateur introuvable.
Il remplace l'échafaudage qui ne vérifiait que `toBeDefined()`. La console n'était pas concernée :
l'écran `/users` n'affiche que `id`, `username`, prénom et nom.

#### Reste ouvert
`UserController` ne porte **aucun `@Roles`** sur `GET /:id`, `PATCH /:id` et `DELETE /:id` : tout
utilisateur authentifié peut lire, modifier et supprimer n'importe quel utilisateur, y compris ceux
d'un autre compte client. Même défaut que `AccountController`, même arbitrage à rendre.

### Web — Mappage des canaux d'un contrôleur, enfin éditable

Dernier maillon du point *bloquant pour tout meuble neuf*: la route existait depuis ce matin, il
manquait l'interface. `ControllerMappingForm` était un prototype — `handleSubmit` faisait un
`console.log`, la page `/controllers` n'était dans aucun menu, et les mappages étaient produits sous
forme de tableaux alors que le serveur les stocke indexés par canal.

#### Ajouté
- `ControllerMappingEditor` : éditeur d'un mappage canal → numéro de casier, dans la forme réellement
  stockée (`{"1":1,"2":2}`). Nombre de canaux ajustable, canal laissé vide enregistré à `null` pour
  déclarer un canal présent mais non raccordé. Tri numérique des canaux — un tri de chaînes placerait
  le canal 10 avant le canal 2.
- `ControllerForm` gère désormais la **modification** en plus de la création, avec les trois mappages
  (casiers, balances, LEDs). Il passe par `/systems/:id/controllers[/:controllerId]`, seul chemin qui
  synchronise le cache mémoire du serveur.
- Bouton de modification sur chaque contrôleur de l'écran `/lockers`.

#### Supprimé
- `ControllerMappingForm.tsx` et la page `/controllers`, remplacés.

#### Non vérifié
`npm run build` passe. Aucun enregistrement réel : ni la relecture d'un mappage existant, ni le
réabonnement après changement de topic n'ont été essayés sur un serveur.

### Backend — Extraction d'un `MqttService`

Le transport MQTT sort de `StripeService`, à iso-comportement. Réalise l'étape 1 du chantier
multi-broker et l'étape 2 du chantier NextPool ; entame le premier point de dette technique
de `TODO.md`.

#### La dépendance ne va que dans un sens
Ni `forwardRef` ni `EventEmitter2` : le cycle n'existe que si le transport rappelle le métier, il
suffit de ne pas créer cette arête. `MqttModule` n'importe que `ConfigModule`. Le sortant est une
injection ordinaire ; l'entrant remonte par un `Subject` rxjs auquel `StripeService` s'abonne.

`forwardRef` a été écarté parce qu'il diffère le cycle au lieu de le supprimer : les deux modules
resteraient mutuellement dépendants, `MqttService` inutilisable seul — donc pool par broker
impossible — et une référence résolue tardivement peut encore être un proxy partiellement
initialisé à la construction, dans un service dont les dépendances servent justement dans
`onModuleInit` et dans des rappels. `EventEmitter2` réalisait la même inversion, mais `@OnEvent`
transforme une promesse rejetée en rejet non capturé : la trace
`MQTT Message handling error for topic ...` du handler entrant, qui est `async`, aurait disparu.

#### Ajouté
- `MqttModule` / `MqttService` : connexion, reconnexion, identifiants, `publish()`, `subscribe()`,
  `unsubscribe()`, `isConnected()`, et trois flux — `messages$`, `connected$`, `errors$`.
  Aucun décodage de charge utile, aucune résolution de topic : le premier appartient au protocole du
  meuble, la seconde à `SystemService`.
- `connected$` est un **`ReplaySubject(1)`**. La connexion n'était ouverte qu'après
  `ensureSystemsLoaded()`, et le rappel `connect` s'abonne aussitôt aux topics des meubles : un
  transport plus rapide que le chargement aurait laissé le parc abonné à rien, **sans erreur
  visible**. Le rejeu neutralise l'ordre d'arrivée, et `connect()` reste déclenché par le métier une
  fois les meubles chargés.
- `src/stripe/stripe.service.spec.ts` : **fige les trames émises** — ouverture de casier (deux
  protocoles, plus la forme `controllerSoftwareVersion: 1`), LEDs (tableau inversé contre objet
  indexé), interrogation initiale, écran d'accueil stocké. 7 tests. Il remplace l'échafaudage
  `nest g resource` qui ne vérifiait que `toBeDefined()`.
- `moduleNameMapper` dans la configuration Jest : sans lui, aucun test ne pouvait importer par
  l'alias `src/...`, ce qui explique que les specs existantes soient toutes triviales.

#### Vérifié
Les 7 tests passent **avant et après** l'extraction, **sans qu'aucune assertion ne change** — seule
la doublure injectée passe du client brut au service de transport. C'est la seule preuve disponible
que les trames n'ont pas bougé, faute d'environnement raccordé à un broker. `tsc --noEmit` passe.

Les 24 autres suites échouent comme avant, pour une raison étrangère à ce travail :
`Nest can't resolve dependencies`, l'échafaudage n'ayant aucune dépendance simulée.

#### Non vérifié
Rien n'a été exécuté contre un broker. En particulier, la reconnexion — `connected$` réémet à chaque
`connect`, comme le faisait le rappel d'origine — et l'ordre d'amorçage réel n'ont pas été observés.

#### Reste à faire
Pool de clients par broker, `resolveBroker()`, isolation des pannes : étape 2 du chantier
multi-broker, désormais localisée dans un seul fichier.

---

## 2026-08-13

### Backend — Trois items techniques du backlog

#### Corrigé
- **Audit des paramètres de route déclarés `number`.** Aucun `ValidationPipe` global n'étant
  configuré, un `@Param()` ou un `@Query()` arrive **toujours** en chaîne de caractères, quel que
  soit le type annoncé — c'est ce qui avait produit le défaut `pendingLockers` (`"42"` ≠ `42` dans
  une `Map`). Cinq déclarations mentaient sur le type : `open-locker/:id`, `cards?system_id`,
  `game-sessions/current?system_id`, `reports/income/monthly?year` et
  `stripe/payment-intents?limit`. Elles sont désormais déclarées `string` et converties au point
  d'usage, comme partout ailleurs dans le projet. Aucune ne produisait de bogue visible : les
  comparaisons laches et les pilotes SQL absorbaient la différence — sauf pour `limit`, transmis tel
  quel à l'API Stripe.
- **Les couleurs de LED sont réappliquées après un `boot`.** Elles ne survivent pas au redémarrage
  d'une carte : sans cela les casiers restaient éteints jusqu'au prochain changement d'état, qui
  peut ne jamais venir sur un meuble au repos.

#### Ajouté
- `MQTT_BROKER_USERNAME` et `MQTT_BROKER_PASSWORD` sont lus et transmis à `connect()` — étape 0 du
  chantier multi-broker. Facultatifs : absents, la connexion reste anonyme, comportement inchangé.
  Documentés dans `.env.example`, **séparés de l'URL à dessein** : ce code journalise beaucoup, et
  une URL de la forme `mqtts://user:motdepasse@hote` finirait tôt ou tard dans les logs. Une
  connexion authentifiée est annoncée au démarrage, sans le mot de passe.

#### Non fait, volontairement
Le `ValidationPipe` global n'a **pas** été ajouté. Il transformerait les corps de requête en
instances de DTO sur toutes les routes, alors que `SystemService.update()` filtre déjà à la main les
colonnes connues et que les DTO ne portent aucun décorateur de validation. L'audit ci-dessus traite
le risque réel sans ce changement global ; l'introduire mérite sa propre décision.

#### Non vérifié
`tsc --noEmit` passe. Aucun appel réel aux routes modifiées, et la connexion authentifiée n'a pas
été éprouvée : le `.env` local garde les deux identifiants commentés, le broker actuel étant anonyme.

### Backend — Modification et suppression d'un contrôleur, synchronisées avec le cache

`PATCH /controllers/:id` et `DELETE /controllers/:id` écrivaient en base **sans toucher au cache
mémoire de `SystemService`** : un mappage modifié n'était pris en compte qu'au redémarrage, et un
contrôleur supprimé continuait de répondre aux messages MQTT. Aucun appelant côté console, mais le
piège restait ouvert.

#### Ajouté
- `PATCH /api/systems/:id/controllers/:controllerId` et `DELETE /api/systems/:id/controllers/:controllerId`
  (SUPER_ADMIN). Exposés sur `SystemController` pour la même raison que la création : seul ce module
  dispose à la fois de `ControllerService` et de `SystemService`, sans cycle de modules.
  - la modification refuse (409) un topic déjà utilisé, comme la création ;
  - **un changement de topic désabonne l'ancien et abonne le nouveau** — sans quoi le serveur
    resterait à l'écoute d'un topic que le matériel n'utilise plus ;
  - la suppression refuse (409) si des casiers sont rattachés, l'historique des parties remontant
    par `game_sessions → lockers → controllers` ;
  - la suppression purge le cache et désabonne le topic.
- `SystemService.findControllerById()`, `updateController()` et `removeController()`. Mise à jour
  **sur place**, comme `updateLocker()` : les handlers MQTT détiennent des références directes.
- `StripeService.unsubscribeController()`, symétrique de `subscribeController()`.

#### Supprimé
- `PATCH /controllers/:id` et `DELETE /controllers/:id`, remplacés par les routes ci-dessus. Les
  routes de lecture restent. Aucun appel côté web — vérifié.
- `getLockerBalanceState()` : code mort confirmé — aucun appelant — qui publiait sur un topic brut,
  sans résolution de protocole ni garde-fou de pesée. Le laisser revenait à garder un piège.
- `web/src/app/(main)/reports/sales/month/page copy.tsx`, doublon ignoré par le routeur.
- Import inutilisé de `SystemService` dans `ControllerService`.

#### Non vérifié
`tsc --noEmit` passe des deux côtés. Aucun appel réel aux deux nouvelles routes : ni les codes de
retour, ni le réabonnement après changement de topic n'ont été éprouvés.

### Backend — `baseUrl` remplacé par `paths`

`Option 'baseUrl' is deprecated and will stop functioning in TypeScript 7.0`. L'option portait les
imports absolus du backend (`src/...`), présents dans tout le projet.

#### Modifié
- `backend/tsconfig.json` : `"baseUrl": "./"` devient `"paths": { "src/*": ["./src/*"] }`. Depuis
  TypeScript 4.1, `paths` se résout relativement à l'emplacement du fichier et se suffit à lui-même.

Le remède proposé par l'éditeur — `"ignoreDeprecations": "6.0"` — a été **écarté après essai** : le
compilateur du projet (5.6.2) le rejette avec `error TS5103: Invalid value for
'--ignoreDeprecations'`. Il aurait échangé un avertissement d'éditeur contre une compilation cassée.

#### Vérifié
Le risque n'était pas le typage mais l'émission : `nest build` réécrit les alias `src/...` en chemins
relatifs, et rien ne garantissait que sa réécriture survive à la disparition de `baseUrl`. Contrôlé
sur une configuration jumelle compilant vers un répertoire séparé, sans toucher au `dist/` existant :
les `require()` émis restent identiques (`require("../account/account.service")`, etc.).
`tsconfig-paths/register`, utilisé par `test:debug`, résout toujours `src/...` sans `baseUrl` (v4.2).
Jest n'était pas concerné : aucun spec n'emprunte l'alias, et sa configuration n'a jamais dérivé de
`baseUrl`.

### Backend — `useUnknownInCatchVariables` rendu explicite

Des erreurs `Property 'message' does not exist on type 'unknown'` apparaissaient sur les `catch
(error)`, alors que `tsc -p tsconfig.json` ne signalait rien. Cause : ce réglage suit `strict` par
défaut, et le `tsconfig.json` du backend n'énonce que `strictNullChecks` et `noImplicitAny`. Tout
environnement activant `strict` — un éditeur, un autre outil — faisait donc remonter **72 erreurs**
dans le projet, dont 16 dans `stripe.service.ts`.

#### Modifié
- `backend/tsconfig.json` : `"useUnknownInCatchVariables": false` ajouté explicitement. Le
  comportement est désormais figé quel que soit l'environnement — vérifié : même en forçant
  `--strict`, plus aucune de ces erreurs.

Le correctif entérine le style du projet, où les `catch (error)` lisent directement `error.message`.
L'autre voie serait de restreindre le type à chaque capture
(`error instanceof Error ? error.message : String(error)`), soit 72 emplacements et une écriture qui
tranche avec le reste du code : à faire seulement si `strict` devient une cible assumée.

### Backend — NextPool : écran d'accueil muet en mode boutons physiques

Sur un meuble à boutons, l'écran restait inchangé au démarrage de l'application comme au boot du
boîtier. La commande partait pourtant bien : `[SYS_BLOIS_02] Resetting screen for device
nextpool-blois/devices/f42dc99dba78...`, sur `<deviceTopic>/action`.

#### Cause
`affiche_img_nom` ne transporte **aucune image** : il appelle un fichier **déjà stocké dans la
mémoire du dispositif**. Les meubles existants embarquent `welcome2.jpg` / `welcome3.jpg` ; le
boîtier nextpool n'a aucune de ces images, la commande ne pouvait donc rien afficher. Rien n'était
cassé côté topic, protocole ou publication — c'est le contenu qui n'existait pas à l'autre bout.

#### Le boîtier nextpool n'affiche pas comme les autres
Il ne **reçoit** pas l'image : il va la **chercher**. On lui transmet une URL, qu'il télécharge en
HTTP — jamais en HTTPS — et qui doit servir un **BMP 8 bits** :

```json
{ "show_image": "", "url": "http://…/files/screens/accueil-3.bmp" }
```

C'est l'inverse du chemin des meubles existants, qui reçoivent le JPEG en clair après un
`{"affiche_img_env":""}`. Le champ `name` du protocole est facultatif pour une URL : il n'est pas
transmis.

#### Corrigé
- L'écran d'accueil d'un meuble nextpool à boutons est **construit par le serveur**, écrit sous
  `files/screens/`, et seule son URL transite par MQTT. Il affiche les deux cas d'usage :
  « Nouvelle partie » et « Retour des boules », ordonnés selon `buttonsOrder` comme les autres
  écrans à boutons.

#### Ajouté
- `ImageService.generateChoicesBmp()` : titre, consigne, et deux libellés **dessinés** — il n'existe
  aucun visuel « nouvelle partie » ni « retour des boules » dans `files/`, et du texte se modifie
  sans refabriquer d'image. La police se réduit si un libellé déborde des 320 px.
- `ImageService.encodeBmp8()` : encodeur BMP 8 bits écrit à la main — ni `canvas` ni `sharp` ne
  savent produire ce format. Palette fixe (cube 6×6×6 plus un dégradé de gris) et table de
  correspondance 32×32×32 construite une fois par image, pour éviter une recherche de couleur la
  plus proche sur chacun des 76 800 pixels.
- `ImageService.saveDeviceImage()` : écrit l'écran sous `files/screens/` et renvoie son chemin
  public. Le fichier est écrasé à chaque rafraîchissement — c'est le dernier écran envoyé, pas un
  historique.
- `StripeService.displayImageByUrl()`, et la variable d'environnement **`DEVICE_IMAGES_BASE_URL`**
  (documentée dans `.env.example`) qui porte la base HTTP. L'URL publiée est horodatée (`?v=`) sans
  quoi le boîtier resservirait l'image de son cache. Absence de variable, ou base en HTTPS : le
  journal le dit explicitement.

#### Périmètre
- **Réservé aux meubles nextpool.** Les meubles existants continuent d'appeler leurs images
  stockées, qu'ils possèdent : comportement inchangé.
- **Aucun changement de gestion de session.** À l'accueil, les deux boutons déclenchent la même
  suite — lecture de la carte, puis nouvelle partie ou fin de partie selon que l'empreinte est
  reconnue. Les deux libellés annoncent ces deux cas, ils n'affectent pas un bouton à chacun.

#### Tout le parcours est passé au nouveau mécanisme
`displayScreen()` devient le **point de passage unique** de tout écran généré : il choisit la voie
selon le protocole du meuble. Plus aucun écran ne publie `affiche_img_env` ni un tampon d'image
directement — cette commande ne subsiste que dans la branche legacy de l'aiguillage.

Les huit écrans composés y passent : conditions d'utilisation, partie en cours, confirmation
d'ouverture, récapitulatif, paiement effectué, fin de partie RFID, avertissement, hors service.

Les écrans **stockés** (`affiche_img_nom`), qui ne transportent aucune image mais désignent un
fichier de la mémoire du dispositif, ont reçu un équivalent construit pour nextpool :
- `loading.jpg` → « Veuillez patienter / Opération en cours… » ;
- `payment.jpg` → « Paiement / Présentez votre carte bancaire sur le lecteur. » ;
- `c{code}.jpg` → « Votre casier / Casier n° N », composé au lieu d'une image par numéro ;
- l'accueil, y compris **en mode écran tactile** : le boîtier n'a aucune image stockée quel que soit
  le mode, et les deux zones de l'écran construit coïncident avec les seuils de touche déjà gérés.

Un écran stocké sans équivalent construit est **journalisé** plutôt qu'ignoré en silence.

**Les libellés de ces trois écrans sont une proposition** : ils n'existaient nulle part, seul le nom
de fichier était connu. À relire.

#### Vérifié
BMP généré hors application, en-tête contrôlé champ par champ (signature, offset, 8 bits/pixel,
palette de 256, taille des pixels = 320×240), puis **redécodé indépendamment** et relu à l'image :
la quantification ne se voit pas. Quatre écrans du parcours — accueil, casier, paiement, conditions
d'utilisation — rendus et relus de la même façon, y compris avec leurs visuels de boutons et leurs
pictogrammes. `tsc --noEmit` passe.

#### Non vérifié
Aucun envoi réel au boîtier, et `DEVICE_IMAGES_BASE_URL` reste vide dans le `.env` local : tant
qu'elle n'est pas renseignée avec une adresse joignable depuis le meuble, l'accueil ne s'affichera
pas et le journal l'indiquera.

### Backend — NextPool : plus de pesée dans les instants qui suivent une ouverture

Le guide l'interdit pour deux raisons distinctes : la gâche est une bobine, sa commutation induit des
pics sur les lignes de mesure et rien ne doit être décidé dans la seconde qui suit ; et la carte
reste **sourde ~0,8 s** pendant une ouverture, si bien qu'une commande émise pendant ce laps est
perdue sans aucune notification — ni QoS 1, ni rétention.

#### Ajouté
- `requestBalance()` : point de passage unique de toute demande de pesée. Elle est **différée** du
  reliquat si la dernière ouverture de gâche sur la **même carte** date de moins de 1500 ms.
  Reportée, jamais abandonnée : c'est cette mesure qui sert à constater qu'un plateau a été repris.
  Le report est journalisé, avec sa durée.
- Le compte à rebours part de la **commande d'ouverture**, pas de l'évènement qui la confirme —
  celui-ci arrive une seconde plus tard, déjà perturbé, et daterait le repos trop tard.

#### Modifié
- Les quatre points d'interrogation des balances — les deux rafales qui suivent une ouverture et une
  fermeture, et les deux `{"toutes_les_balances":""}` d'initialisation — passent désormais par
  `requestBalance()`.

#### Périmètre
- **Réservé aux meubles nextpool.** Les meubles existants conservent exactement leur cadence,
  éprouvée en clientèle : `requestBalance()` publie immédiatement pour eux.
- Dans le déroulé nominal, le garde-fou ne se déclenche pas : la première pesée qui suit une
  ouverture a lieu 2 s après l'évènement, soit environ 3 s après la commande. Il protège les
  collisions — la rafale de pesées d'un casier qui se referme pendant qu'un autre s'ouvre sur la
  même carte, ou une interrogation d'initialisation tombant au mauvais moment.
- **Reste non traité** : le guide demande aussi de ne jamais conclure sur une lecture isolée, les
  aberrations arrivant par rafales de plusieurs secondes. `applyBalanceMeasure()` décide toujours sur
  une seule mesure. C'est la seconde moitié de l'étape 6 d'`AMELIORATIONS.md`.

#### Non vérifié
`tsc --noEmit` passe. Aucun essai sur matériel : le report n'a pas été observé en conditions réelles,
et par construction il ne se produit que sur collision.

### Backend — Battement de cœur NextPool : journalisation et cache des casiers

Le battement de cœur porte l'état complet d'une carte — contacts **et** poids des cinq casiers
qu'elle pilote — toutes les ~15 s. Il est désormais journalisé à chaque réception, et son contenu
est appliqué au cache mémoire, celui que sert `GET /systems` et qu'affiche l'écran des casiers.

#### Corrigé
- **`SystemService.updateLocker()` écrasait `rawEmpty` par `undefined` à chaque mise à jour d'état.**
  La ligne fautive était `rawEmpty: lockerData.rawEmpty || lockerData.rawEmpty` — l'ancienne valeur
  n'apparaissait nulle part dans l'alternative, contrairement aux trois autres repères. Dès la
  première pesée, le cache perdait donc son repère « vide » ; `closestVariable()` comparait ensuite
  la mesure à `undefined`, dont toutes les différences valent `NaN`, si bien que **`raw_empty` ne
  pouvait plus jamais l'emporter** : un casier vidé restait indéfiniment « plein ». La base, elle,
  gardait la bonne valeur — d'où un écart entre la base et ce que montrait l'écran.
- `blinkColorCode` était recopié sans condition et donc effacé par toute mise à jour ne le portant
  pas. Ce champ n'existe qu'en mémoire, aucune colonne ne le sauve.
- **Le cache était reconstruit par recopie** (`this.systems = this.systems.map(...)`), ce qui créait
  de nouveaux objets meuble, contrôleur et casier à chaque écriture. Toute référence déjà détenue
  devenait obsolète sans que rien ne le signale — dont le `controller` que le handler MQTT traverse
  d'un casier à l'autre au sein d'une même trame. La mise à jour se fait maintenant **sur place**,
  comme `SystemService.update()` le fait déjà pour un meuble et pour la même raison.
- Seuls les champs réellement fournis sont recopiés, et la liste des champs est explicite : le DTO
  peut porter `controllerId` ou `controller`, qui n'ont rien à faire dans le cache.

#### Modifié
- **Chaque battement de cœur produit deux lignes** : la trame reçue (firmware, carte, `online`,
  `rssi`, uptime) puis l'état du cache après traitement, casier par casier — porte, plein/vide, et
  la mesure reçue. Une divergence entre les deux se lit sur place, sans interroger la base.
  Journalisation volontairement systématique : environ quatre lignes par minute et par meuble
  nextpool, le temps de valider le comportement en clientèle.
- La résolution du contrôleur est faite **une seule fois** pour toute trame d'état — battement de
  cœur, contacts, balances ou retour d'ouverture — au lieu d'une fois par bloc.

#### Vérifié
`SystemService.updateLocker()` exécuté hors application sur un cache reconstitué : `full` est bien
mis à jour, `rawEmpty`, `rawFull`, `blinkColorCode` et `status` sont conservés, et les références
détenues avant l'appel voient la nouvelle valeur. `tsc --noEmit` passe.

#### Non vérifié
Rien n'a tourné contre le matériel. À observer sur `SYS_BLOIS_02` : deux lignes par battement, les
dix casiers présents (aucun `absent-du-cache`), et une valeur mesurée cohérente avec l'état
plein/vide retenu.

### Backend — Ouverture manuelle : la confirmation matérielle n'était jamais reconnue

Depuis l'écran `/lockers`, un double-clic sur le cadenas ouvre bien le casier, mais le bouton reste
en chargement puis échoue. Ce n'est pas le décodage MQTT : la confirmation arrive et est traitée,
c'est la requête HTTP qui ne la voit pas.

#### Corrigé
- **`pendingLockers` était renseignée avec une clé texte et interrogée avec une clé numérique.**
  `POST /api/open-locker/:id` reçoit `id` en **chaîne de caractères** — aucun `ValidationPipe` global
  n'est configuré, donc aucune conversion — tandis que les handlers MQTT manipulent l'identifiant
  numérique du casier. Une `Map` comparant ses clés par identité stricte, `"42"` et `42` y sont deux
  entrées distinctes : `handleOpenedLocker()` ne retrouvait jamais la promesse en attente. Toute
  ouverture manuelle attendait donc ses 5 s puis renvoyait `408`, **casier ouvert compris**.
  L'identifiant est désormais normalisé à l'entrée de `forceOpenLocker()`.
  Défaut **antérieur au support NextPool** : la Map est commune aux deux protocoles, l'ouverture
  manuelle échouait de la même façon sur les meubles existants.
- Une seconde demande sur un casier déjà en attente **résolvait la promesse de la première** et
  rendait la main aussitôt, annonçant une ouverture que le matériel n'avait pas confirmée. Elle
  attend désormais la même confirmation.

#### Ajouté
- Journalisation du délai dépassé, nommant le casier : le cas se distingue enfin d'une commande
  jamais partie.
- Journalisation de l'aller-retour complet **en millisecondes** à la confirmation d'une ouverture
  manuelle (commande publiée → gâche → relecture du contact → évènement reçu). Les horodatages à la
  seconde ne permettaient pas de distinguer la part du réseau de celle du matériel.

#### Non vérifié
`tsc --noEmit` passe. À confirmer sur `SYS_BLOIS_02` : la réponse doit désormais arriver en moins
d'une seconde, juste après la ligne `Casier n° N ouvert`, au lieu des 5 s suivies d'un échec.

### Backend — NextPool : les poids ne se mettaient jamais à jour

Constat sur `SYS_BLOIS_02` : hors redémarrage, le serveur ne réagissait à aucune trame d'état, et les
poids restaient figés. Les trames réelles du meuble l'expliquent — le battement de cœur, émis par
chaque carte toutes les ~15 s, porte **à la fois** `etat_contacts` et `etat_balances` :

```json
{"hb":"NEXTPOOL_MEUBLE_13","online":true,"uptime_s":44401,"rssi":-54,
 "etat_contacts":{"1":0,…,"5":0},
 "etat_balances":{"1":{"valide":true,"valeur":1370665,"grammes":1370665},…,"5":{"valide":false}},
 "bank":0}
```

#### Corrigé
- **Les trames d'état étaient chaînées en `else if`** : `etat_contacts` étant présent, la branche
  `etat_balances` n'était jamais atteinte. Les poids n'étaient donc lus qu'au démarrage, par la
  réponse à `{"toutes_les_balances":""}` — seule trame à ne porter que des balances. Ces blocs sont
  désormais indépendants, comme l'est déjà `rep/balance`. Même cause pour le retour d'ouverture
  `{"rep/gache":10,…,"etat_contacts":{…}}`, dont les contacts étaient lus mais qui ne laissait
  aucune trace.
- **Une ouverture confirmée par le matériel ne journalisait rien** : `handleOpenedLocker()` ne
  traçait que ses échecs, à l'inverse de `handleClosedLocker()`. L'ouverture paraissait ignorée
  alors qu'elle était traitée.

#### Ajouté
- Les trames `hb` sont reconnues : une ligne à la première reçue **par carte** (`bank`), puis
  silence. Elle confirme la liaison — identité du firmware, carte, topic — sans inonder le journal.
- **Détection d'un casier non calibré** : si aucun des quatre repères (`raw_empty`, `raw_full`,
  `raw_minus_one`, `raw_plus_one`) n'est renseigné, `closestVariable()` compare à des valeurs nulles
  et renvoie le premier nom venu — le casier est déclaré non plein en permanence, donc jamais
  attribuable, sans que rien ne le signale. C'est désormais une anomalie journalisée, et l'état connu
  est conservé.

#### Modifié
- **Les trames d'état sont répétitives : rien n'est écrit ni journalisé sans changement réel.**
  `applyBalanceMeasure()` comparait l'état calculé à rien et réécrivait les dix casiers à chaque
  battement de cœur, en journalisant une ligne par casier — soit ~1 700 écritures et autant de
  lignes par heure et par meuble. Les LEDs ne sont republiées que si un état a bougé.
- Les anomalies de pesée (mesure invalide, casier inconnu, casier non calibré) ne sont signalées
  **qu'à leur apparition**, puis au retour à la normale. Sans cela, un casier à cellule morte —
  `{"5":{"valide":false}}` sur ce meuble — produirait un avertissement toutes les 15 s.

#### Vérifié sur matériel
Déployé sur `SYS_BLOIS_02` le 2026-08-13 à 10:08. Le journal confirme :
- les balances sont lues (anomalie du casier 5 remontée par la réponse à `{"toutes_les_balances":""}`,
  5 s après le démarrage) ;
- les deux cartes sont vues, à ~16 s d'intervalle, sur un topic unique ;
- **aucun avertissement de calibrage ni de casier inconnu** : les dix casiers existent en base et les
  neuf cellules saines ont leurs repères `raw_*` — c'était le risque principal restant ;
- journal silencieux ensuite, meuble au repos.

#### Non vérifié
`tsc --noEmit` passe (hors les deux erreurs préexistantes des specs). **Aucune transition d'état
« plein » n'a encore été observée** : le calcul `valeur → full` n'est donc pas confirmé de bout en
bout. Une ouverture suivie d'un retrait ou d'une remise de plateau doit produire `Casier n° N ouvert`
puis une ligne `valeur … ===> raw_…, plein: X -> Y`. Restent également non éprouvées l'acceptation de
la forme objet des LEDs par les cartes, et le sens du contact (1 = ouvert) sur une fermeture réelle.

---

## 2026-08-12

### Backend — Meuble NextPool, étape B : formes de charges utiles

Une fois le meuble joignable (étape A) et son contrôleur correctement résolu, les trames arrivaient
jusqu'aux traitements mais y étaient refusées : `état des contacts reçu au format objet, non encore
supporté`. Le protocole nextpool indexe ses charges utiles **par code de casier global** au lieu
d'utiliser des tableaux positionnels inversés.

Les deux formes sont distinguées **par la trame elle-même** (tableau ou objet), pas par
`system.protocol` : le firmware est la seule source de vérité sur ce qu'il émet, et un meuble mal
étiqueté en base continue d'être compris. Seule la sortie LEDs, qu'aucune trame reçue ne renseigne,
se décide sur le protocole du meuble.

#### Ajouté
- `applyContactState()` et `applyBalanceMeasure()` : point d'application unique d'un contact de porte
  et d'une mesure de cellule, partagé par les deux formes de trames et par `handleBalanceUpdate()`.
- `lockerColorCode()`, extrait de `updateControllerLeds()`.

#### Modifié
- `updateLockersContacts()` accepte l'objet `{"1":0,"2":1,…}` indexé par code de casier (**1 =
  ouvert**). Sur cette forme, `lockerMapping` n'intervient pas : le mappage canal → casier est fait
  à bord. Le chemin tableau (positionnel, inversé, via `lockerMapping`) est inchangé.
- `updateBalances()` accepte l'objet `{"6":{"valide":true,"valeur":123456},"7":{"valide":false}}`.
- `updateControllerLeds()` émet `{"ledrvb":{"3":4,…}}` pour un meuble `nextpool` — sans inversion ni
  `unshift(0)`. **Les codes couleur restent ceux du parc existant** (4 / 2 / 7) : la convention
  différente proposée par le guide nextpool est un choix d'exploitation, pas technique, et reste
  ouverte dans `AMELIORATIONS.md`.
- Les trois traitements enchaînent désormais leurs mises à jour en `for … of` **attendues**, au lieu
  d'un `forEach(async …)` dont les promesses n'étaient ni collectées ni attendues — le
  `await Promise.all(updates)` de `updateLockersContacts()` portait sur un tableau resté vide.

#### Corrigé
- **`valide` est enfin lu** (`rep/balance` et `etat_balances`). Une cellule muette ne publie pas un
  poids nul : elle marque `"valide": false` et **omet** `valeur`. `closestVariable(undefined, …)`
  comparait alors `NaN` partout et renvoyait `null`, donc `full = false` : une cellule en panne
  faisait silencieusement passer un casier pour vide. Une mesure invalide, ou non numérique,
  **conserve désormais l'état connu** et journalise un avertissement nommant le casier.
- `updateLockersContacts()` **levait une exception** quand le nombre de valeurs reçues ne
  correspondait pas à `lockerMapping` — y compris pour tout contrôleur dont le `lockerMapping` est
  vide, cas où le compte attendu vaut 0. La méthode étant appelée sans `await` depuis le handler
  MQTT, cette exception devenait un rejet de promesse non capturé, donc l'arrêt du processus en
  pleine partie. C'est désormais un avertissement et la trame est ignorée.
- `updateBalances()` et `handleBalanceUpdate()` déréférençaient `locker` sans vérifier qu'un casier
  portait bien ce code : une trame plus large que le meuble déclaré provoquait une `TypeError`.

#### Abandonné
- Le format de boutons nextpool `{"bouton":"confirmer"|"annuler","bank":N}` annoncé par le guide **ne
  sera pas livré par le firmware**, qui conserve `esp_call` / `esp_cancel`. La branche
  correspondante, écrite puis retirée le jour même, n'existe pas dans le code. `AMELIORATIONS.md` en
  garde la trace.

#### Non vérifié
`tsc --noEmit` passe (hors les deux erreurs préexistantes des specs d'échafaudage). **Aucun essai sur
matériel** : la forme exacte des trames provient du guide, pas d'une capture. À confronter sur
`SYS_BLOIS_02`, en particulier le sens du contact (1 = ouvert) et l'acceptation de la forme objet des
LEDs par les cartes.

Hors périmètre, toujours ouvert dans `AMELIORATIONS.md` : `hb` / `offline` (surveillance des cartes),
`{"status":""}` à l'initialisation — les commandes existantes `{"gache":""}` et
`{"toutes_les_balances":""}` obtiennent déjà des réponses —, la pesée dans la seconde suivant une
ouverture, et le clignotement à bord.

### Backend — NextPool : contrôleur introuvable sur les messages de balances

Sur le meuble `SYS_BLOIS_02`, chaque message `etat_balances` arrivant sur
`nextpool-blois/locker/event` produisait en boucle
`MQTT: Contrôleur non trouvé dans le système SYS_BLOIS_02 (etat_balances)` : les poids des casiers
n'étaient jamais pris en compte.

#### Corrigé
- Deux résolutions de contrôleur avaient été **oubliées par l'étape A** et comparaient encore le topic
  entrant à `controller.controllerTopic` par égalité stricte (`stripe.service.ts`, branches
  `etat_balances` et `rep/balance`). En mode nextpool le topic reçu porte le suffixe `/event` alors
  que la base stocke le topic nu : le meuble était bien trouvé par `findOneByControllerTopic()`, qui
  tolère les formes suffixées, puis le contrôleur était systématiquement manqué juste après. Les deux
  branches passent désormais par `SystemService.findControllerInSystemByTopic()`.
- Même égalité stricte corrigée dans `SystemService.findLockerByControllerTopicAndCode()` et
  `LockerService.findOneByCodeAndControllerTopic()` — sans appelant aujourd'hui, mais ces deux
  fonctions auraient échoué de la même façon sur un meuble nextpool. La seconde déréférençait au
  passage `system.controllers` sans vérifier que le meuble avait été trouvé.

#### Ajouté
- `SystemService.findControllerInSystemByTopic(system, topic)` : résolution du contrôleur d'un meuble
  déjà résolu, tolérante aux formes suffixées. `findControllerByTopic()` s'appuie dessus.

#### Non vérifié
`tsc --noEmit` passe (seules subsistent les erreurs préexistantes des specs d'échafaudage). Rien n'a
été confronté à un broker ni au matériel : à confirmer sur `SYS_BLOIS_02` par la disparition du
message et l'apparition des lignes `Etat balances:`.

### Backend + Web — Meuble NextPool, étape A : joignabilité

Première moitié du support du meuble NextPool (voir `AMELIORATIONS.md`). Objectif : que le meuble
soit joignable et que ses boutons fonctionnent. Les formes de charges utiles restent l'étape B.

#### Ajouté
- `SystemProtocol` (`legacy` | `nextpool`) et colonne `systems.protocol`, valeur par défaut
  `legacy` : le chemin des meubles existants n'est pas modifié.
- `SystemService` : `commandTopic()`, `eventTopic()`, `eventTopics()` et `findOneByControllerId()`.
  En mode `nextpool`, la valeur stockée dans `device_topic` et `controller_topic` devient une
  **base** : le serveur publie sur `<base>/action` et écoute `<base>/event`.
- `StripeService` : `publishToDevice()` et `publishToController()`, par lesquels passent désormais
  toutes les publications métier. Elles résolvent le topic de commande selon le protocole du meuble.
- **Web** — sélecteur de protocole dans l'onglet Dispositif de `SystemForm`, avec l'explication du
  rôle de base des topics.

#### Modifié
- Les quatre points d'abonnement et de désabonnement passent par les topics d'événement dérivés.
- La résolution entrante (`findOneByAnyTopic`, `findOneByDeviceTopic`, `findOneByControllerTopic`,
  `findControllerByTopic`) accepte désormais la base nue **et** ses deux formes suffixées. Les
  appelants qui passaient une valeur stockée continuent donc de résoudre.
- `displayImageOnDevice()`, `blink()` et `deviceLight()` prennent le meuble et non plus un topic
  brut : sans lui, elles ne pouvaient pas connaître le protocole. `publish()` reste une publication
  brute, réservée aux routes de test et documentée comme telle.
- **Branche `json.event` assouplie** : le meuble est résolu par n'importe lequel de ses topics, et le
  contrôleur n'est plus exigé que pour `weights`, `opened` et `closed`. Les boutons ne portant que
  sur le meuble entier, ils fonctionnent quel que soit le topic d'arrivée — contrôleur pour les
  meubles existants, dispositif pour le NextPool. **Aucun branchement sur le protocole n'est
  nécessaire pour les boutons.**
- `updateLockersContacts()` et `updateBalances()` détectent le format objet et le signalent
  explicitement au lieu de lever une `TypeError` sur `.slice()` / `.reverse()`. Leur prise en charge
  réelle est l'étape B.

#### Corrigé
- En mode boutons physiques, un appui sur l'écran tactile déclenchait une action réelle — et le
  verrou anti-rebond de 3 s faisait ensuite avaler l'appui légitime sur le bouton. `sessionStartMode`
  n'était jusqu'ici lu que pour choisir l'image à afficher, jamais pour filtrer les évènements
  entrants. La règle inverse (ignorer les boutons en mode écran tactile) n'a **pas** été appliquée :
  elle rendrait muet un meuble configuré en écran tactile mais piloté par ses boutons sur le terrain.

#### Base de données
```sql
ALTER TABLE systems ADD COLUMN protocol ENUM('legacy','nextpool') NOT NULL DEFAULT 'legacy';
```

#### Non vérifié
Aucune exécution : `nest build` et `tsc --noEmit` passent, mais rien n'a été confronté à un broker ni
à du matériel.

### Backend + Web — Création d'un contrôleur, déblocage d'un meuble neuf

Un meuble venait d'être créé et l'écran `/lockers` affichait un onglet vide, sans aucun moyen d'y
ajouter des casiers.

#### Corrigé
- **`POST /api/controllers` était entièrement commenté** (`controller.controller.ts:16-27`) : aucun
  contrôleur ne pouvait être créé par l'API, donc un meuble neuf restait inutilisable — les casiers
  étant rattachés à un contrôleur, pas au meuble. Le code commenté était de toute façon inopérant, il
  appelait `this.systemService` qui n'était pas injecté.
- L'onglet d'un meuble sans contrôleur était **vide, sans explication** : le bouton « Ajouter un
  casier » vit à l'intérieur de `<Lockers>`, rendu une fois par contrôleur, donc jamais affiché.
- `ControllerService.create()` renvoyait l'entité de `save()`, sans tableau `lockers`, que le cache
  et les handlers MQTT parcourent pourtant en synchrone. Le contrôleur est désormais rechargé avec
  ses relations.
- Le type `Controller` du frontend décrivait `systemTopic` et `deviceTopic` au lieu du champ réel
  `controllerTopic`, et ignorait les trois mappages.

#### Ajouté
- `POST /api/systems/:id/controllers` (SUPER_ADMIN) : crée un contrôleur rattaché au meuble, refuse
  (409) un topic déjà utilisé, l'ajoute au cache de `SystemService` et **l'abonne immédiatement** à
  son topic MQTT via `StripeService.subscribeController()`, avec la même séquence d'initialisation
  que `initSystemState()`. Sans cet abonnement, les casiers du nouveau contrôleur seraient restés
  muets jusqu'au prochain redémarrage.
- `SystemService.addController()`.
- **Web** — `ControllerForm` et, sur `/lockers`, un état vide explicite avec un bouton « Ajouter un
  contrôleur » pour le SUPER_ADMIN, plus le même bouton sous la liste des contrôleurs existants.
  Chaque bloc de casiers porte désormais le numéro et le topic de son contrôleur.

L'endpoint est exposé sur `/systems/:id/controllers` et non sur `/controllers` : le rattachement au
meuble est la donnée structurante, et cela évite un cycle de modules — `ControllerModule` reste sans
dépendance.

#### Reste bloquant
La configuration du `locker_mapping` n'a **aucune interface fonctionnelle** : voir `TODO.md`.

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
