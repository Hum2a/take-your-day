# Take Your Day

> **Live:** https://take-your-day.humza.website (custom domain — attached to the Pages project, DNS/certificate still activating as of 2026-12-10) · also at https://take-your-day.pages.dev · API: https://take-your-day-api.humzab.workers.dev (`/api/health` reports database `neon`)


A Persona 5-*inspired* habit tracker — your real life, run like a Persona day.
Three time slots a day, five social stats, Confidants with Arcana and ranks,
and Mementos requests. All UI is original (red/black, slanted panels,
starbursts); **no Atlus assets, audio, or ripped images are used anywhere**.

Full design: `../persona-habit-tracker-plan.md` (in the parent workspace).

## Rules for agents

Agents working in this repo follow the Cursor rules in [`.cursor/rules/`](.cursor/rules/). [`docs/PRODUCT.md`](docs/PRODUCT.md) summarises the product as this repo describes it. The full plan is still the file named above; it is not checked in.

## What the MVP does

- **Today** — Morning / Afternoon / Evening slots. Add a task, put it in a slot, complete it, watch stat XP move.
- **Mementos** — the task/request board. Add a task with a stat tag, an optional Confidant, difficulty (Normal +1 XP / Hard +2 XP), and an optional slot.
- **Stats** — Knowledge, Guts, Charm, Kindness, Proficiency. 10 XP per rank, Rank 1–5, with a rank-up celebration screen when you hit a new rank.
- **Confidants** — add a real person (name, Arcana, colour, note). Completing a task tagged with them earns bond points: 3 points = one rank up, Rank 1–10.
- **Calendar** — month view. Days with completed tasks get a dot; days where every slotted task was cleared get a starburst. Tap a day to see what you did. Missed days just stay empty — no punishment.
- **Data** — saved in `localStorage`, works fully offline, plus a JSON export button. No accounts in the MVP. When `VITE_API_URL` points at a reachable API, the same state is also stored server-side.

## What v1 adds (on top of the MVP)

- **Weather + deadlines (Calendar)** — each day gets a weather tag (sunny / cloudy / rainy, user-picked, defaults sunny). Rainy days block outdoor tasks (the button says "Rained off" and explains why) and give indoor tasks +1 XP. Big deadlines appear on the calendar like Palace deadlines (◆ marker) with a countdown ("in 5 days").
- **Tomorrow planner (Today)** — plan tomorrow's 3 slots tonight from open requests.
- **Free actions (Today)** — quick tasks that never consume a time slot, listed separately.
- **Stat gates (Confidants)** — a Confidant rank-up can require a stat rank first (e.g. Rank 4 needs Charm 3). The requirement is shown on the card from day one; if it is unmet, bond points are held at the threshold (never lost) and the app says so.
- **Rank-up celebrations (Stats)** — hitting a new stat rank shows what that rank unlocks.
- **Confidant abilities + Arcana affinity (Confidants)** — every Arcana maps to a stat (Strength → Guts, Lovers → Charm, …). Tasks training that stat earn a +1 affinity bond bonus. Real abilities unlock by rank: Rank 3 Training Partner (+1 XP on Arcana-stat tasks), Rank 6 Deep Bond (+1 bond point), Rank 9 Kindred (+1 Arcana-stat XP on any task with them). Rank-ups prompt for a short memory, saved on the card.
- **Calling Card targets (Mementos)** — a big goal gets a target, a date, a reward stat and steps. Clearing every step gives a Palace-clear screen, +3 XP in the reward stat, and a "STOLEN ♥" stamp.
- **Mementos depths (Mementos)** — recurring tasks (daily/weekly) repeat instead of staying done; they roll over automatically. Every 5 recurring completions in a week clears a floor for +2 Proficiency XP.
- **Velvet Room (new tab)** — original Igor-style tips, and habit fusion: combine two open requests into one daily fused routine.
- **Downtime (Stats)** — books, films and places, each tagged with the stat they train; finishing one gives +1 XP.

## What is deliberately NOT built yet

Accounts, second themes, battles/combat. Login is still a later step. Single-user sync to Neon is wired when `DATABASE_URL` is set on the Worker.

## What the later tier adds (on top of v1)

- **Part-time jobs (Today)** — add a job (title, workplace, yen per shift, stat it trains), then work a shift in a time slot. A shift is a normal task, so slots, weather and XP all work as usual — and completing it pays fake yen into your balance, shown on Today and Stats. Yen is a score for now; it buys nothing yet.
- **Seasons & events (Calendar)** — each month shows its season with a flavour line (spring = new routines, autumn = focus weeks). Planned event days (a festival, a trip — good days, not deadlines) get an ✦ marker and a countdown.
- **Confidant dimming (Confidants)** — a Confidant not seen for 14 days dims and shows "It's been a while — reach out?" No rank lost, no punishment. Cards also show when you last saw them.
- **Compendium (Velvet Room)** — every routine you have ever made, with how many times you finished it. Summon one again and it comes back as a fresh open request.
- **Hideout (new tab)** — the whole crew at a glance: who needs a reach-out, who is one task from ranking up, who was seen lately, and where to start. Read-only, no chat or social features.
- **All-Out Attack (Today)** — clear all three slots in a day and you get a big end-of-day results screen with what you did, the XP earned and any yen. A celebration, not a mechanic, shown once per day.
- **Local spots (Mementos + add-task form)** — gym, library, café, park, home (plus your own spots). Tag a task with a spot, then tap a spot chip to filter the board to things you can do there.
- **New Game+ (Stats)** — start a new season, explicitly and only when you choose: +5 XP head start to every stat that needs it (never a loss, capped at 15 XP), season counter goes up, nothing is reset.

## Run it locally

```bash
npm ci
npm run dev        # Vite dev server — open the URL it prints
npm run dev:api    # Hono API via wrangler dev (in-memory stub unless .dev.vars sets DATABASE_URL)
npm run test       # Vitest: XP/rank maths, API stub + Neon (mocked), PWA shell
npm run typecheck  # tsc for the app and server/tsconfig.json
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
```

Node 22+ is enough (`node -v`). Node 24 works too.

The frontend talks to the API only when `VITE_API_URL` is set (`.env`, see `.env.example`). It checks `GET /api/health` and shows **Synced** when that responds ok, **Local mode — not synced** when the API is configured but unreachable, and **Local mode** when `VITE_API_URL` is unset. Leave that logic as it is.

`npm run dev:api` reads Worker bindings from gitignored `.dev.vars`, not from `.env`:

```bash
# .dev.vars
DATABASE_URL=postgresql://<user>:<password>@<host>/<database>?sslmode=require
```

Without that line the API stays on the in-memory stub and health reports `database: "local-memory-stub"`.

Database changes are SQL files applied by `npm run db:migrate`. See **Migrations** below.

## Phone / PWA — portrait first

- Layout is a phone column: **max-width 430px, centred** on desktop, full-bleed on a phone. Big (44px+) touch targets, safe-area insets for notches.
- `public/manifest.webmanifest` — name "Take Your Day", `display: standalone`, `orientation: portrait`, red/black theme colour, original starburst icons (`public/icons/icon.svg`, `icon-192.png`, `icon-512.png`).
- `public/sw.js` — service worker caching the app shell for offline use. It is registered only in production builds. Requests whose path starts with `/api/` are not intercepted and are not written into the cache, including cross-origin calls to the Worker.
- **Install on Android:** open the deployed site in Chrome → ⋮ menu → "Add to Home screen" / "Install app". It opens full-screen, portrait, like a native app.
- **Not verified on a real phone here** — the portrait CSS and manifest were checked by inspection and by serving the production build, not by installing on a device. Install it and check the layout before trusting it.

## Backend

| Piece | Status |
|---|---|
| Hono API (`server/src/index.ts`) | `GET /api/health`, `GET /api/state`, `PUT /api/state`. Uses Drizzle against `user_state` when the Worker binding `DATABASE_URL` is set. Otherwise the in-memory stub. Same `AppState` JSON either way, including the v1 fields. |
| Drizzle schema (`server/src/db/schema.ts`) | `user_state` holds the whole AppState JSON for one fixed user id (`00000000-0000-0000-0000-000000000001`). `tasks`, `confidants`, `day_logs`, plus v1 tables `deadlines`, `targets`, `target_steps`, `downtime`, plus later-tier tables `jobs`, `events`, `locations`, are in the schema for later; the API does not write those tables yet. SQL: `0001_init.sql`, then `0002_v1.sql`, then `0003_later.sql`. |
| Neon (`server/src/db.ts`) | `getDb(url)` uses the Neon HTTP driver. The API passes `c.env.DATABASE_URL` and does not read `process.env`. |
| Health | Runs `select 1` when `DATABASE_URL` is set. `database: "neon"` only if that query succeeds. Otherwise `database: "local-memory-stub"`. A broken connection returns HTTP 503. |
| Cloudflare | Pages hosts `dist/` (`wrangler.toml`). The Worker serves the API (`wrangler.worker.toml`, `nodejs_compat`). Live URLs are TBD until the first Deploy workflow run. |
| Frontend sync (`src/lib/store.ts`) | `VITE_API_URL` plus `/api/health`, as described above. |

Auth is not built. The fixed user id is a placeholder until accounts exist.

CORS allows `https://take-your-day.pages.dev`, its subdomains, and localhost. An optional Worker var `CORS_ORIGIN` (comma-separated) adds further origins, such as a custom domain. Do not guess that domain in the toml.

## Migrations

SQL files live in `server/src/db/migrations/`. Name the next file with the next number and a short description, for example `0004_short_name.sql`. The runner applies `*.sql` in filename order. Don't edit a file after it has been applied.

`npm run db:migrate` creates `schema_migrations` (`filename` primary key, `applied_at`) if needed. Each new file runs in one transaction with the insert that records it. A file already recorded is skipped. The log says `applied <file>` or `skipped <file>`. The connection string is not printed.

`0001_init.sql` is already on the live database. It uses `CREATE TABLE IF NOT EXISTS`, so the first tracked run applies it again, records it, then continues with `0002_v1.sql` and `0003_later.sql`. Those files only add columns and tables with `IF NOT EXISTS`, so they are safe on a database that already has `0001`.

From GitHub: Actions → **Migrate** → **Run workflow**. That uses the `DATABASE_URL` repository secret. The workflow is dispatch-only, and a second run waits instead of overlapping.

Locally, with `DATABASE_URL` in the environment or in gitignored `.env`:

```bash
npm run db:migrate
```

## Deploy

Secrets never go in git and never go in `wrangler.toml` / `wrangler.worker.toml`. `account_id` is not in those files; Wrangler receives `CLOUDFLARE_ACCOUNT_ID` from the environment.

### Where values live

| Name | Where |
|---|---|
| `DATABASE_URL` | GitHub Actions secret **and** the Worker secret of the same name. Neon connection string. Also used by the Migrate workflow and by `npm run db:migrate`. |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret. Locally: `wrangler login`, or this token in the shell. Not in `.env.deploy`. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret. Locally: gitignored `.env.deploy` (copy from `.env.deploy.example`). |
| `VITE_API_URL` | GitHub Actions **variable**, not a secret. Locally: the environment or `.env.deploy`. Public Worker origin, no path and no trailing slash. Leave it empty until the first Worker deploy prints a `https://….workers.dev` URL. |

Minimum Cloudflare API token permissions: **Workers Scripts Edit**, **Cloudflare Pages Edit**, **Account read**.

### First deploy (GitHub)

The workflow is `.github/workflows/deploy.yml`. It is **workflow_dispatch only**. A push to `main`, including this merge, does not deploy.

1. Repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, and `DATABASE_URL` are set on `Hum2a/take-your-day`. Do not recreate them with a guessed value.
2. Leave the `VITE_API_URL` variable unset.
3. Actions → **Deploy** → **Run workflow** on `main`.
4. The job deploys the Worker, then runs `printf '%s' "$DATABASE_URL" | npx wrangler secret put DATABASE_URL -c wrangler.worker.toml` so the value is not echoed. If `VITE_API_URL` is empty, the frontend build uses the `workers.dev` URL printed by that Worker deploy. Pages is deployed with `wrangler pages deploy dist --project-name take-your-day --branch main` only (no preview branch).
5. The job curls `<origin>/api/health` and fails unless the body has `ok: true` and `database: "neon"`.
6. Copy the printed `workers.dev` origin into the `VITE_API_URL` repository variable (and into `.env.deploy` if you deploy from a machine). Live Pages and Worker URLs stay TBD until this run finishes. This README does not contain them.

### Redeploy

Run the same **Deploy** workflow again. With `VITE_API_URL` set, the build uses that variable. With it still empty, the build uses the URL wrangler prints on that run.

From a machine, after `.env.deploy` exists and Wrangler is authenticated:

```bash
printf '%s' "$DATABASE_URL" | npx wrangler secret put DATABASE_URL -c wrangler.worker.toml
npm run deploy:api    # wrangler deploy -c wrangler.worker.toml
npm run deploy:web    # build with VITE_API_URL, then pages deploy --branch main
npm run deploy        # API, then web
```

`deploy:web` requires `VITE_API_URL` in the environment or in `.env.deploy`. A non-empty shell value wins over the file. Do not commit `.env`, `.env.deploy`, or `.dev.vars`.

## Env files (placeholders only)

`.env.example` → `.env` (gitignored):

- `VITE_API_URL` — Worker origin for local Vite, or empty for local-only mode.
- `DATABASE_URL` — Neon connection string for `npm run db:migrate` and `npm run db:push`.

`.env.deploy.example` → `.env.deploy` (gitignored):

- `CLOUDFLARE_ACCOUNT_ID`
- `VITE_API_URL`

## File layout

```
take-your-day/
  docs/PRODUCT.md             # product summary derived from this repo
  .cursor/rules/              # Cursor rules for agents
  index.html                  # viewport, manifest, theme-color, PWA meta
  public/
    manifest.webmanifest      # PWA manifest (portrait, standalone)
    sw.js                     # offline app-shell service worker (does not cache /api/)
    icons/                    # original starburst icons (svg, 192, 512)
  src/
    App.tsx                   # all screens (Today, Mementos, Stats, Confidants, Calendar, Velvet) + overlays
    index.css                 # portrait theme (430px column, red/black)
    main.tsx                  # React root + SW registration (prod only)
    lib/
      types.ts                # data model (Task, Confidant, DayLog, Target, Deadline, Downtime, AppState)
      logic.ts                # XP/rank + Confidant-points + weather/gates/abilities/recurring maths (pure)
      logic.test.ts           # Vitest tests for that maths
      store.ts                # localStorage + optional API sync
  server/
    src/index.ts              # Hono API (Neon when DATABASE_URL is bound, else stub)
    src/db.ts                 # getDb() — Neon HTTP driver
    src/db/schema.ts          # Drizzle schema (MVP + v1 + later-tier tables)
    src/db/migrations/0001_init.sql
    src/db/migrations/0002_v1.sql
    src/db/migrations/0003_later.sql  # later-tier fields/tables — apply after 0002
  scripts/                    # deploy-api, deploy-web, db-migrate
  .github/workflows/deploy.yml
  .github/workflows/migrate.yml
  wrangler.toml               # Pages. No account_id.
  wrangler.worker.toml        # Worker. No account_id, no DATABASE_URL.
  drizzle.config.ts           # needs DATABASE_URL to run
  .env.example
  .env.deploy.example
  AGENTS.md                   # deploy handoff for the next agent
```

## Known limits (honest list)

- The Windows/desktop layout is the phone column centred on a dark background — intentional, not a bug.
- Undoing a completed task removes the completion but does not claw back XP (deliberate — see the comment in `App.tsx`).
- Without a `DATABASE_URL` binding, server-side state is in memory and dies with the isolate. localStorage still works. With the binding, the row in `user_state` is the server copy. There is still one fixed user and no auth.
- The normalized tables (`tasks`, `confidants`, `day_logs`, and the v1 tables) are not filled by the API yet. v1 data rides inside the `user_state` JSON.
- API routes are unit-tested with a mocked database. There is no browser e2e and no test that talks to a real Neon host.
- Not installed or played on a real phone in this environment.
- Live Cloudflare URLs are not known until the first Deploy workflow run.
