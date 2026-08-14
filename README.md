# Pooltime

Système de gestion de billards en libre-service. Chaque établissement dispose d'un **meuble**
équipé d'un écran, d'un lecteur de carte bancaire et de casiers motorisés contenant les plateaux de
billard. Le client s'identifie, une caution est bloquée sur sa carte, un casier s'ouvre ; à la fin de
la partie, seul le temps réellement joué est débité.

Le dépôt regroupe les deux projets qui composent la solution :

| Répertoire | Rôle | Pile technique |
|---|---|---|
| `backend/` | API REST, pilotage du matériel par MQTT, paiements Stripe Terminal | NestJS 10, TypeORM, MySQL |
| `web/` | Console d'administration (exploitants et support) | Next.js 14 (App Router), PrimeReact |
| `docs/` | Archives de travail — **non versionné** | — |

---

## Fonctionnement

Deux parcours mènent à une partie :

**Carte bancaire.** Le client valide les conditions à l'écran, le lecteur Stripe Terminal enregistre
sa carte, et l'empreinte (*fingerprint*) de celle-ci devient l'identifiant de la session — aucun
compte client n'est créé. Une caution est pré-autorisée, un casier libre est tiré au hasard puis
ouvert. Au retour, la même carte identifie la session, le montant est calculé selon la durée et
capturé partiellement sur la caution.

**Carte RFID.** Une carte de fidélité rattachée au meuble ouvre le même parcours, sans paiement au
terminal : le règlement est enregistré ensuite depuis la console.

Le tarif est configuré par meuble : caution, tarif horaire, minimum facturable, durées minimale et
maximale. En deçà de la durée minimale le minimum s'applique, au-delà de la durée maximale la caution
est due en totalité.

## Modèle de données

```
Account (client, porte sa propre clé secrète Stripe)
  └── System (un meuble : terminal, topic MQTT, tarifs, réglages de session)
        └── Controller (une carte électronique, un topic MQTT, mappage des canaux)
              └── Locker (un casier : code, ouvert/fermé, plein/vide, calibrage des balances)
                    └── GameSession (playing → processing → pending → completed / canceled)
```

Toute la comptabilité remonte cette chaîne : un casier ou un contrôleur ne doit jamais être supprimé
ni rattaché à un autre meuble, sous peine de rendre l'historique inatteignable. Un meuble remplacé
est **désactivé**, jamais supprimé (voir `CHANGELOG.md`, entrée du 2026-08-12).

## Rôles

| Rôle | Portée |
|---|---|
| `SUPER_ADMIN` | Tous les comptes clients et tous les meubles |
| `ACCOUNT_ADMIN` | Les meubles de son compte client |
| `SYSTEM_ADMIN` | Un seul meuble |
| `SUPERVISOR` | Exploitation courante : casiers, cartes, parties en cours |

---

## Prérequis

- Node.js 18.17 ou plus (exigé par Next.js 14)
- MySQL — le schéma est généré par TypeORM, il n'y a pas de fichiers de migration
- Un broker MQTT accessible par le backend et par les dispositifs
- Un compte Stripe avec Terminal activé, par client (`accounts.stripe_secret_key`)

## Installation

```bash
cd backend && npm install && cp .env.example .env
cd ../web && npm install && cp .env.example .env
```

Renseignez ensuite les deux `.env` (voir plus bas). Ils ne sont pas versionnés ; `.env.example`
documente chaque variable et sert de référence.

## Démarrage en développement

```bash
# API — http://localhost:4242, Swagger sur /api
cd backend && npm run dev

# Console — http://localhost:8084
cd web && npm run dev
```

Le backend se connecte au broker MQTT au démarrage et **envoie l'écran d'accueil à tous les meubles
actifs**. Pointer un `.env` de développement sur le broker de production pilote donc du matériel réel
en clientèle : utilisez un broker distinct.

## Commandes

**backend/**

| Commande | Effet |
|---|---|
| `npm run dev` | Démarrage avec rechargement à chaud |
| `npm run build` | Compilation vers `dist/`, puis copie de `package.json`, `.env` et `fonts.conf` — **étape PowerShell, donc Windows uniquement** |
| `npm run start:prod` | `node dist/main` |
| `npm run lint` / `npm run format` | ESLint (avec correction) / Prettier |
| `npm test` | Jest. Les fichiers `*.spec.ts` sont le squelette généré par Nest : la couverture réelle est nulle |
| `npx jest src/locker/locker.service.spec.ts` | Un seul fichier de test |

**web/**

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur de développement, port 8084 |
| `npm run build` | Compilation vers `dist/` (et non `.next`) |
| `npm start` | Serveur de production, port 8084 |
| `npm run lint` | ESLint (configuration Next.js) |

## Variables d'environnement

**backend/.env**

| Variable | Rôle |
|---|---|
| `NODE_ENV` | `development` ou `production` — conditionne la résolution des chemins de fichiers |
| `PORT` | Port d'écoute (4242 par défaut) |
| `APP_API_KEY` | Clé partagée avec la console, exigée sur les routes publiques via l'en-tête `x-api-key` |
| `JWT_SECRET_KEY`, `JWT_EXPIRATION` | Signature et durée de validité des jetons |
| `DATABASE_URL` | Chaîne de connexion MySQL |
| `DATABASE_SYNCHRONIZE` | `true` = TypeORM aligne le schéma au démarrage. **À laisser à `false` en production** |
| `MQTT_BROKER_URL` | Broker MQTT |
| `MQTT_TOPIC_PREFIX`, `MQTT_TOPIC_SUFFIX` | Préfixe et suffixe des topics |
| `STRIPE_API_VERSION`, `STRIPE_API_BETA_VERSION` | Version d'API Stripe utilisée |

**web/.env**

| Variable | Rôle |
|---|---|
| `NEXT_PUBLIC_ROOT_URL` | Adresse du backend |
| `APP_API_KEY` | Doit être identique à celle du backend |
| `AUTH_SECRET`, `NEXTAUTH_URL` | Configuration NextAuth |
| `PORT` | Présent dans le fichier, mais sans effet : les scripts `dev` et `start` imposent `-p 8084` |

Les clés Stripe ne sont pas des variables d'environnement : chaque client porte la sienne dans
`accounts.stripe_secret_key`.

---

## Points d'attention

- **Le backend est mono-instance.** L'état d'exploitation (interactions en cours, verrous
  anti-rebond, attentes d'ouverture de casier) vit en mémoire. Aucune montée en charge horizontale
  n'est possible en l'état, et un redémarrage en pleine session perd le contexte.
- **Les topics MQTT sont la clé de voûte.** Un dispositif qui publie sur un topic absent de la base
  est ignoré : voir `backend/MQTT_DIAGNOSTIC_GUIDE.md`.
- **Génération d'images.** Les écrans des dispositifs sont produits avec `canvas`, qui exige une
  configuration Fontconfig explicite : voir `backend/FONTCONFIG_README.md`.
- **Aucune migration.** Le schéma dépend de `DATABASE_SYNCHRONIZE` ; toute évolution de colonne doit
  être appliquée à la main en production.
- **Interface et journaux en français**, y compris les messages affichés sur les dispositifs.

## Documentation

| Fichier | Contenu |
|---|---|
| `CHANGELOG.md` | Historique des modifications, à compléter à chaque évolution |
| `docs/TODO.md` | Backlog commun aux deux projets |
| `docs/AMELIORATIONS.md` | Conceptions détaillées des évolutions lourdes, avant réalisation |
| `CLAUDE.md` | Repères d'architecture destinés aux assistants de code |
| `backend/MQTT_DIAGNOSTIC_GUIDE.md` | Diagnostic des topics et des dispositifs |
| `backend/FONTCONFIG_README.md` | Configuration Fontconfig pour `canvas` |

`backend/README.md` et `web/README.md` ne contiennent qu'un court renvoi vers ce document : c'est ici
que se trouve la référence.

## Historique du dépôt

Les deux projets ont été versionnés séparément jusqu'au 2026-08-12 dans `citrec/pooltime-backend` et
`citrec/pooltime-web`, avant d'être réunis ici. Ces deux dépôts sont désormais figés ; leur historique
est résumé dans `CHANGELOG.md`, section *Historique antérieur*.

---

Projet privé. Tous droits réservés.
