# TODO — Pooltime

Backlog commun aux deux dépôts (`backend/` et `web/`). Alimenté au fil de l'eau.

Convention : `- [ ]` à faire, `- [x]` fait (déplacer alors la ligne vers `CHANGELOG.md` avec la date).
Préfixes de périmètre : **[BACK]**, **[WEB]**, **[BDD]**, **[INFRA]**.
Quand une tâche vient d'un constat de code, indiquer le fichier et la ligne.

Dernière mise à jour : 2026-08-12

---

## En cours

### Étape 2 — Gestion des meubles (System) par le SUPER_ADMIN

L'étape 1 (désactivation / retrait) est livrée, voir `CHANGELOG.md` du 2026-08-12.

À corriger avant de pouvoir créer un meuble depuis l'interface — **la création par l'API ne fonctionne
pas aujourd'hui** :

- [ ] **[BACK]** `CreateSystemDto` n'expose ni `terminalId` ni `deviceTopic`, alors que les colonnes
      correspondantes sont NOT NULL : tout `POST /api/systems` échoue (ou insère des valeurs vides
      selon le mode SQL). Exposer aussi `sessionStartMode`, `buttonsOrder`,
      `controllerSoftwareVersion`, `accountId`. — `backend/src/system/dto/create-system.dto.ts`
- [ ] **[BACK]** `SystemService.create()` empile le meuble en cache sans ses relations
      (`controllers`, `lockers`, `account`). Les recherches par topic font ensuite
      `system.controllers.some(...)` sur `undefined` et plantent, et `findByAccount()` déréférence
      `system.account.id`. — `backend/src/system/system.service.ts:63`
- [ ] **[BACK]** `UpdateSystemDto` déclare un champ `name?` qui n'existe pas sur l'entité
      (`establishmentName`) : provoque une `EntityPropertyNotFoundError` s'il est envoyé. Le champ
      `logo` du DTO ne correspond pas non plus à `establishmentLogo` de l'entité.
      — `backend/src/system/dto/update-system.dto.ts`

Fonctionnalités :

- [ ] **[BACK]** CRUD complet des meubles réservé à SUPER_ADMIN (création, édition, liste).
- [ ] **[WEB]** Écran d'administration des meubles : liste (via `GET /api/systems?includeDisabled=true`),
      création, édition, et actions désactiver / retirer / réactiver branchées sur
      `PATCH /api/systems/:id/deactivate|activate`. Gérer le retour **409 `ACTIVE_SESSIONS`** en
      affichant les parties bloquantes et en proposant l'option « forcer ».
- [ ] **[WEB]** Entrée de menu correspondante dans `web/src/layout/AppMenu.tsx`, `roles: ['SUPER_ADMIN']`.
- [ ] **[BACK+WEB]** Reprise des cartes RFID et des utilisateurs vers un autre meuble au moment du
      retrait (`cards.system_id`, `users.system_id`). Sans risque pour l'historique : les parties
      référencent `card_id` directement.

---

## À vérifier

- [ ] **[BACK]** Confirmer au premier démarrage que le cycle d'injection `SystemModule` ↔
      `StripeModule` (`forwardRef`) se résout bien. Le build passe, mais Nest ne résout le graphe
      qu'au lancement.
- [ ] **[BDD]** Appliquer l'`ALTER TABLE systems` du `CHANGELOG.md` (2026-08-12) en production si
      `DATABASE_SYNCHRONIZE=false` sur le serveur.
- [ ] **[INFRA]** Le dépôt racine n'a **aucun remote** et **aucun commit** : tant que ce n'est pas
      fait, le monorepo n'existe que sur cette machine. Créer le dépôt distant et pousser.
- [ ] **[INFRA]** Sauvegarder `backend/.env` et `web/.env` hors git (gestionnaire de secrets ou
      copie chiffrée) : ils ne sont plus versionnés depuis le passage en monorepo.
- [ ] **[INFRA]** Faire tourner les secrets présents dans l'historique des anciens dépôts GitHub
      (`DATABASE_URL`, `JWT_SECRET_KEY`, `APP_API_KEY`) : les retirer du `.gitignore` aujourd'hui ne
      les efface pas des commits déjà poussés.
- [ ] **[INFRA]** Décider du sort de `citrec/pooltime-backend` et `citrec/pooltime-web`, désormais
      figés : archiver sur GitHub ou ajouter un README renvoyant vers le monorepo.

---

## Sécurité

- [ ] **[BACK]** `findOneByRfidCode()` cherche une carte par son code **sans filtrer par système** :
      une carte enregistrée sur un meuble — y compris celui d'un autre compte client — est acceptée
      par n'importe quel dispositif. — `backend/src/card/card.service.ts:31`
- [ ] **[INFRA]** Les deux `.env` sont commités avec des valeurs réelles (`DATABASE_URL`,
      `APP_API_KEY`, `JWT_SECRET_KEY`). À sortir du versionnement et à faire tourner.
- [ ] **[BACK+WEB]** Les valeurs de repli de `APP_API_KEY` codées en dur divergent d'un caractère
      entre `web/src/auth.config.ts:18` (`...T5VG`) et
      `backend/src/auth/jwt-auth.guard.ts:23` (`...T5V`) : une variable d'environnement manquante
      produit un échec d'authentification difficile à diagnostiquer. Supprimer les deux replis.
- [ ] **[BACK]** `ReportService` interpole `accountId` directement dans le SQL. La valeur vient du JWT
      vérifié, donc pas d'injection aujourd'hui, mais le motif ne doit pas être étendu à des valeurs
      venant du client. — `backend/src/report/report.service.ts`

---

## Dette technique

- [ ] **[BACK]** `StripeService` (~1300 lignes) porte le client MQTT, le protocole matériel, l'écran
      du dispositif, la machine à états des sessions et les crons. Nom trompeur et responsabilités
      mélangées : extraire au minimum un `DeviceService` (MQTT + écran) d'un `SessionService`.
- [ ] **[BACK]** L'état d'exploitation vit en mémoire dans `StripeService` (`runningSessions`,
      `systemLocks`, `pendingLockers`, `blinkingLockers`) : le backend est mono-instance, tout
      redémarrage en cours de session perd le contexte. À documenter ou à externaliser avant tout
      passage en haute disponibilité.
- [ ] **[BACK]** Aucune migration : le schéma dépend de `DATABASE_SYNCHRONIZE`. Mettre en place les
      migrations TypeORM et passer le flag à `false` en production.
- [ ] **[BACK]** Les fichiers `*.spec.ts` sont le squelette généré par `nest g resource` (« should be
      defined », sans dépendances simulées) : aucune couverture réelle. Deux erreurs de compilation
      préexistantes sous `tsc --noEmit` (hors build de production) :
      `app.controller.spec.ts` référence `getHello()` qui n'existe pas, et `test/app.e2e-spec.ts` a un
      problème de typage `supertest`.
- [ ] **[WEB]** `src/api.ts` et `src/useApi.ts` sont deux enveloppes axios quasi identiques.
      Converger sur `useApi`.
- [ ] **[BACK]** `nestjs-i18n` est installé et `src/i18n/fr/` est vide : soit finaliser, soit retirer
      la dépendance.
- [ ] **[BACK]** Fautes de frappe dans l'API publique, à renommer si l'occasion se présente :
      `hanldePaymentIntentFailedError`, `istAvailableLocker`, `retriveFingerprint`.

---

## Idées / à trancher

- [ ] **[BACK]** Piloter la LED du dispositif à la désactivation (rouge fixe ?). Nécessite de
      connaitre la sémantique de `ledrvb` avec une durée nulle côté firmware.
- [ ] **[BACK]** Journaliser les changements d'état des meubles (qui a désactivé / retiré, quand,
      pourquoi) plutôt que de se contenter des logs console. La table `logs` existe déjà.
- [ ] **[WEB]** Afficher les meubles retirés dans l'historique et les rapports avec une mention
      explicite, pour que les chiffres passés restent lisibles après remplacement d'un meuble.
