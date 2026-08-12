# TODO — Pooltime

Backlog commun aux deux dépôts (`backend/` et `web/`). Alimenté au fil de l'eau.

Convention : `- [ ]` à faire, `- [x]` fait (déplacer alors la ligne vers `CHANGELOG.md` avec la date).
Préfixes de périmètre : **[BACK]**, **[WEB]**, **[BDD]**, **[INFRA]**.
Quand une tâche vient d'un constat de code, indiquer le fichier et la ligne.

Dernière mise à jour : 2026-08-12

---

## En cours

### Suites de la gestion des meubles

Les étapes 1 (désactivation / retrait) et 2 (CRUD SUPER_ADMIN + écran d'administration) sont livrées,
voir `CHANGELOG.md` du 2026-08-12.

- [ ] **[BACK]** Un contrôleur ajouté à un meuble après la création de celui-ci n'est pas abonné à son
      topic MQTT : il faut redémarrer l'application. Prévoir un réabonnement à la création d'un
      contrôleur, ou une route de resynchronisation.
- [ ] **[BACK+WEB]** Reprise des cartes RFID et des utilisateurs vers un autre meuble au moment du
      retrait (`cards.system_id`, `users.system_id`). Sans risque pour l'historique : les parties
      référencent `card_id` directement.
- [ ] **[WEB]** Vérifier l'écran `/systems` en conditions réelles : création d'un meuble, édition,
      mise hors service avec parties en cours (retour 409), forçage, remise en exploitation.
      Rien n'a été exécuté, seules les compilations passent.
- [ ] **[BACK]** Vérifier qu'aucune autre route ne laisse ressortir `stripeSecretKey`.
      `SystemController` et `AccountController` sont traités ; `GameSessionService.findOne()` limite
      déjà la relation `account` à son `id`. Restent les routes non relues.

---

### Support de plusieurs brokers MQTT

Conception détaillée dans [`AMELIORATIONS.md`](AMELIORATIONS.md#configuration-mqtt-par-meuble--support-de-plusieurs-brokers).
Déclencheur : un meuble a été raccordé à un broker sécurisé différent de `MQTT_BROKER_URL`, et le
client concerné doit y être migré.

- [ ] **[INFRA]** Monter un mosquitto de test. **Préalable à tout le reste** : sans lui, le premier
      essai de la refonte MQTT se ferait sur du matériel en clientèle.
- [ ] **[BACK]** Étape 0 — lire `MQTT_BROKER_USERNAME` / `MQTT_BROKER_PASSWORD` et les transmettre à
      `connect()`. Trois lignes, indépendantes du reste, permettent de valider la connexion mqtts.
- [ ] **[BACK]** Étape 1 — extraire un `MqttService` de `StripeService`, à iso-fonctionnalité.
- [ ] **[BACK+BDD]** Étape 2 — table `brokers`, `systems.broker_id`, `accounts.broker_id`,
      `resolveBroker()`, un client par broker, isolation des pannes.
- [ ] **[WEB]** Étape 3 — CRUD des brokers (SUPER_ADMIN) et sélection dans `SystemForm`.
- [ ] **[INFRA]** Vérifier que le nouveau broker refuse les connexions anonymes et applique des ACL
      par dispositif : mqtts chiffre le transport mais n'authentifie pas les clients.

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

### Bloquant avant toute publication du monorepo

Le dépôt distant `github.com/aniskb2i/pooltime` est **public** (vérifié : l'API GitHub le renvoie en
HTTP 200 sans authentification). Trois éléments sont dans le code versionné, donc déjà dans le commit
`fee2e2b` : les corriger maintenant ne suffit pas, il faut réécrire l'historique — encore facile
puisque rien n'est poussé.

- [ ] **[INFRA]** `backend/MQTT_DIAGNOSTIC_GUIDE.md` cite trois fois l'adresse du broker MQTT
      (`34.155.2.61:1883`) et la commande pour s'abonner à tous ses topics. Or `MQTT_BROKER_URL` ne
      porte aucune authentification et le code se connecte sans identifiants. Combiné aux trames
      publiées dans le code (`{"gache": <code casier>}`), cela permettrait d'**ouvrir à distance les
      casiers en clientèle**. Mettre une authentification sur le broker, et retirer l'adresse du guide.
- [ ] **[INFRA]** Supprimer les deux valeurs de repli de `APP_API_KEY` codées en dur
      (`backend/src/auth/jwt-auth.guard.ts:23`, `web/src/auth.config.ts:18`) et faire tourner la clé.
- [ ] **[INFRA]** `web/data.sql` : jeu de test hérité d'un ancien schéma, contenant une adresse email
      d'apparence réelle. À supprimer, il ne correspond plus aux entités actuelles.
- [ ] **[INFRA]** Décider du sort de `citrec/pooltime-backend` et `citrec/pooltime-web`, désormais
      figés : archiver sur GitHub ou ajouter un README renvoyant vers le monorepo.

---

## Sécurité

- [ ] **[BACK]** `AccountController` ne porte **aucun décorateur `@Roles`**, ni sur la classe ni sur
      ses méthodes. `RolesGuard` renvoyant `true` quand aucun rôle n'est déclaré, tout utilisateur
      authentifié (SUPERVISOR compris) peut lister, créer, modifier et **supprimer** des comptes
      clients. Le menu ne montre l'écran qu'au SUPER_ADMIN, mais rien n'empêche l'appel direct.
      Correction évidente : `@Roles(['SUPER_ADMIN'])` sur la classe — à valider d'abord, car cela
      change les autorisations en production. — `backend/src/account/account.controller.ts:9`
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
