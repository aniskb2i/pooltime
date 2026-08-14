# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository layout

This directory is **not** a git repo. It contains two independent repos plus dead archives:

- `backend/` — NestJS 10 REST API + MQTT broker client + Stripe Terminal orchestrator (`pooltime-server`). Remote: `citrec/pooltime-backend`, working branch `dev`.
- `web/` — Next.js 14 App Router admin console (`pooltime-admin`), PrimeReact template. Remote: `citrec/pooltime-web`, working branch `dev`.
- `*.rar` at the root — dated snapshots of older states of the two projects. Ignore them; never treat them as source.

Run git commands from inside `backend/` or `web/`, not from the root.

Three working documents span both repos. `CHANGELOG.md` is at the root; the other two live in `docs/`:

- `CHANGELOG.md` — **append an entry for every change you make**, under the current date, with the rubrics used there (Ajouté / Modifié / Corrigé / Base de données / Non vérifié). Keep the *Non vérifié* rubric honest: it records what could not be tested at the time.
- `docs/TODO.md` — running backlog. Add findings as you hit them, with file and line. A finished task **stays in place**, ticked and dated, with a pointer to `CHANGELOG.md`: the file is where progress is read.
- `docs/AMELIORATIONS.md` — written designs for changes heavy enough to deserve one before implementation, including the options rejected and why.

`docs/` is otherwise git-ignored — it holds ~111 Mo of `.rar` archives and vendor PDFs. The ignore rule excludes `docs/*` and re-includes `docs/*.md`; keep that shape, since git will not descend into a directory excluded as `docs/`.

All three are in French, like the rest of the project's prose.

## Commands

Backend (`cd backend`):

```bash
npm run dev            # nest start --watch, listens on PORT (default 4242)
npm run build          # nest build, then PowerShell-copies package.json/.env/fonts.conf into dist/
npm run start:prod     # node dist/main
npm run lint           # eslint --fix over src, apps, libs, test
npm run format         # prettier over src and test
npm test               # jest, testRegex .*\.spec\.ts$ rooted at src/
npx jest src/locker/locker.service.spec.ts   # single test file
npm run test:e2e       # jest --config ./test/jest-e2e.json
```

Swagger UI is served at `/api` once running; every route is under the `api` global prefix.

Web (`cd web`):

```bash
npm run dev            # next dev on port 8084
npm run build          # next build -> dist/ (distDir is overridden from .next)
npm start              # next start on port 8084
npm run lint
```

The `*.spec.ts` files throughout `backend/src` are unmodified `nest g resource` scaffolding ("should be defined") with no mocked dependencies — they are not meaningful coverage. Don't assume a passing suite means the domain logic is tested.

## Architecture

### Domain model

Physical billiard-hall installations, four levels deep:

```
Account (tenant, owns its own stripe_secret_key)
  └── System (one establishment/site: terminalId, deviceTopic, pricing + session settings)
        └── Controller (one MQTT topic, JSON lockerMapping/scaleMapping/ledMapping)
              └── Locker (code, opened/full/status, raw_* load-cell calibration values)
                    └── GameSession (playing → processing → pending → completed/canceled)
```

A session is started by a customer at a physical device (bank card via Stripe Terminal, or RFID loyalty card), which reserves a random free locker, opens it via MQTT, and closes out by capturing a partial Stripe payment based on elapsed time.

Enums for every status live in `backend/src/types.ts` and are the source of truth (`SessionStatus`, `LockerStatus`, `CardStatus`, `UserRole`, `SessionStartMode`, `ButtonOrder`, `PaymentMethodType`, `ClosingMode`).

### `StripeService` is the real orchestrator

`backend/src/stripe/stripe.service.ts` (~1250 lines) is badly named: it owns the MQTT client, the hardware protocol, the device screen, the session state machine, and the cron jobs — not just Stripe. Anything touching device behaviour belongs there, and changes there affect physical hardware in the field.

It holds four pieces of in-memory state, all keyed by **system id** (the `RunningSession.controllerId` field name is a misnomer):

- `runningSessions` — the in-flight interaction per system (`type: credit|rfid`, `mode: start|end`, `step`).
- `systemLocks` — 3 s debounce so a double button press can't double-charge.
- `pendingLockers` — promise map letting `forceOpenLocker()` await the hardware's "opened" event (5 s timeout).
- `blinkingLockers`.

Consequence: the backend is **stateful and single-instance**. Do not introduce horizontal scaling, and be careful with anything that restarts the process mid-session.

### MQTT protocol

Connects to `MQTT_BROKER_URL` at boot and subscribes to every system's `deviceTopic` plus each controller's `controllerTopic`. There is no schema — messages are discriminated by which key is present in the JSON payload. Inbound (device → server): `event` (`esp_call`, `esp_cancel`, `weights`, `opened`, `closed`), `boot`, `etat_contacts` / `rep/gache`, `etat_balances`, `rep/balance`, `touche_recu` (touchscreen coords), `code_rfid`. Outbound (server → device): `{gache: <lockerCode>}` to open (or `{action:"open", value}` when `system.controllerSoftwareVersion === 1`), `{ledrvb: [...]}` for LEDs/blink, `{balance: <code>}` / `{toutes_les_balances: ""}` to poll load cells, `{affiche_img_nom: "x.jpg"}` for a stored screen image, `{affiche_img_env: ""}` followed by a raw JPEG buffer for a generated screen.

`MQTT_DIAGNOSTIC_GUIDE.md` documents the "Système non trouvé pour le topic" class of failure — always a DB/topic mismatch, not a code bug.

Locker/LED arrays from the hardware are **reversed relative to locker codes** — `updateLockersState`, `updateBalances`, and `updateControllerLeds` all reverse and `unshift(0)`. Newer firmware instead uses `controller.lockerMapping` (channel → locker code) in `updateLockersContacts`. Keep both paths working; deployed sites run different firmware.

### `SystemService` in-memory cache — the main correctness trap

`SystemService` loads the entire `System → Controller → Locker` tree into a private array once at boot and serves `findAll`/`findOneBy*` synchronously from it. MQTT handlers depend on this being current.

**Any write to a locker or system must go through `LockerService.update()` / `SystemService.update()`**, which patch the cache alongside the DB row. Writing via a raw repository leaves the cache stale and the hardware desynchronised. Note `SystemService.update()` only mirrors a hand-written subset of fields into the cache — extend that list when adding a settings column.

### Auth and multi-tenancy

`JwtAuthGuard` and `RolesGuard` are registered globally as `APP_GUARD` in `AppModule`, so **every route is protected by default**. `@Public()` does not mean unauthenticated — it means "authenticate with the `x-api-key` header (`APP_API_KEY`) instead of a JWT". The only true exception is `/api/stripe/webhook`, hardcoded in `JwtAuthGuard`.

`@Roles([...])` takes `UserRole` string values and can sit on a controller class or a handler. The JWT payload carries `role`, `accountId`, and `systemId`; controllers scope queries off `req.user.accountId` (see `SystemController.findAll`).

Stripe is **per-tenant**: `stripeService.getStripeInstance(accountId)` builds a client from that Account's `stripe_secret_key`. Never construct a Stripe client from a global env key.

### Payment flow (card path)

1. Touch/button → `createSetupIntentWithoutCustomer` → Terminal reads card.
2. Webhook `terminal.reader.action_succeeded` → `retriveFingerprint` — the card **fingerprint** is the session identity (no Stripe customers are created).
3. Known fingerprint with a pending session → show recap and end it; unknown → `startNewGameSession` → terms of service screen.
4. Confirm → `processPrepayment` creates a manual-capture PaymentIntent for `reservedAmountValue` (a deposit), with a 60 s watchdog that cancels a stalled read.
5. Webhook `charge.succeeded` → `handleNewGameSession` creates the `GameSession`, marks the locker `RESERVED`, opens it. It **rejects a different card than the one identified** and cancels the intent.
6. End → `captureFinalPayment` computes the amount via `calculateAmount()` (min duration → `minAmountValue`, max duration → full deposit, else prorated `unitAmountValue`) and captures partially, gated by `system.enableCapture`.

RFID cards follow a parallel, payment-free path (`handleRfidCardDetected` / `handleRfidNewGameSession` / `finishRfidSession`).

Two crons live at the bottom of `StripeService`: every minute, finalise `PENDING` sessions whose locker is closed and full, and flag overrun sessions; at 05:00, re-enable `enableSessions` on every system.

### Reports

`ReportService` uses raw `entityManager.query()` with interpolated SQL, deliberately, for multi-join aggregates. It applies a business-day shift (`DATE_SUB(..., INTERVAL 5 HOUR)` / `6 HOUR`) so that after-midnight play counts against the previous day — keep that offset consistent when adding queries. `accountId` is string-interpolated into these queries; it comes from the verified JWT, but do not extend that pattern to user-supplied values.

### Device screens

`ImageService` renders 320×240 JPEGs with `node-canvas` and publishes them over MQTT. `canvas` 2.10+ needs explicit Fontconfig, wired up at the top of `main.ts` from `fonts.conf`; see `FONTCONFIG_README.md`. Uploaded assets go to `files/` and are served statically at `/files`. Both `ImageService` and `main.ts` resolve paths differently for `NODE_ENV=development` vs production (`dist/`) — preserve the `__dirname + (isDev ? '/..' : '')` idiom in new file paths, and remember `npm run build` copies `.env` and `fonts.conf` into `dist/` via PowerShell (Windows-only build step).

### Frontend

Next.js App Router with two route groups: `(full-page)` (sign-in, 404) and `(main)` (authenticated shell). Auth is NextAuth v5 beta with a Credentials provider that POSTs to the backend `/api/auth` with the `x-api-key` header and stores the backend JWT as `session.user.accessToken`; `middleware.ts` re-exports `auth` so the `authorized` callback in `auth.config.ts` guards all pages.

Data access is `useApi()` (`src/useApi.ts`) — axios + SWR, injecting the bearer token per request and calling `signOut()` on any 401. `src/api.ts` is a near-duplicate axios wrapper used by a few non-SWR call sites; prefer `useApi`. Several pages poll with short `refreshInterval` (e.g. lockers at 500 ms) because locker state changes from hardware, not from the UI.

UI is PrimeReact on a purchased admin template: `src/layout/` (sidebar, topbar, `layoutcontext`/`menucontext`) and `src/styles/` are template code — modify sparingly. Navigation and per-item `roles` are declared in `src/layout/AppMenu.tsx`; adding a page means adding an entry there. `public/demo/` and `src/styles/demo/` are unused template fixtures. Import via the `@/*` alias.

## Conventions

- Backend modules follow `nest g resource` layout exactly: `<name>.module.ts`, `.controller.ts`, `.service.ts`, `dto/create-*.dto.ts`, `dto/update-*.dto.ts`, `entities/*.entity.ts`. Generate new ones the same way.
- Entities map camelCase properties to snake_case columns via explicit `@Column({name: ...})`, with `created_at`/`updated_at` timestamps at precision 2. Table names are plural (`systems`, `lockers`, `game_sessions`).
- Backend imports use absolute `src/...` paths (`baseUrl: "./"`); backend `tsconfig` has `strictNullChecks` and `noImplicitAny` **off**, while the web app is `strict: true`.
- Schema changes are driven by TypeORM `synchronize` (`DATABASE_SYNCHRONIZE` env flag) — there are no migration files. Treat that flag as dangerous against production data.
- Controllers commonly catch, `console.log` a French message, and return `{success:false, message}` or `{error:true, message}` rather than throwing. Match the surrounding style in a given controller rather than imposing one.
- **All user-facing strings, device messages, log output, and commit messages are in French.** `nestjs-i18n` is installed but `src/i18n/fr` is empty — do not assume translation infrastructure works.

## Environment

`backend/.env` (copied into `dist/` at build): `NODE_ENV`, `PORT`, `APP_API_KEY`, `JWT_SECRET_KEY`, `JWT_EXPIRATION`, `DATABASE_URL` (MySQL), `DATABASE_SYNCHRONIZE`, `MQTT_BROKER_URL`, `MQTT_TOPIC_PREFIX`, `MQTT_TOPIC_SUFFIX`, `STRIPE_API_VERSION`, `STRIPE_API_BETA_VERSION`.

`web/.env`: `APP_API_KEY` (must match the backend), `AUTH_SECRET`, `NEXTAUTH_URL`, `NEXT_PUBLIC_ROOT_URL` (backend origin), `PORT`.

Both `.env` files are committed with real values and both `APP_API_KEY` checks have a hardcoded fallback literal in code (`auth.config.ts`, `jwt-auth.guard.ts`) — and those two fallbacks differ by one character, so a missing env var fails auth in a confusing way.
