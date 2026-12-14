<p align="center">
  <img src="public/icons/logo.svg" alt="Take Your Day mark" width="112" height="112" />
</p>

<h1 align="center">Take Your Day</h1>

<p align="center">
  <strong>Your real life, run like a Persona day.</strong><br />
  Portrait-first habit tracker — three slots, five social stats,<br />
  Confidants, Mementos, and a Velvet Room that actually helps.
</p>

<p align="center">
  <a href="https://take-your-day.humza.website"><img alt="Live" src="https://img.shields.io/badge/live-take--your--day.humza.website-e60012?style=for-the-badge&logo=cloudflare&logoColor=white" /></a>
</p>

<p align="center">
  <a href="https://github.com/Hum2a/take-your-day/blob/main/package.json"><img alt="Version" src="https://img.shields.io/badge/version-1.0.0-111111?style=flat-square&labelColor=e60012" /></a>
  <a href="https://react.dev/"><img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white&labelColor=20232a" /></a>
  <a href="https://vite.dev/"><img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white&labelColor=1b1b18" /></a>
  <a href="https://workers.cloudflare.com/"><img alt="Cloudflare Workers" src="https://img.shields.io/badge/Cloudflare-Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white&labelColor=111111" /></a>
  <a href="https://neon.tech/"><img alt="Neon Postgres" src="https://img.shields.io/badge/Neon-Postgres-00e699?style=flat-square&logo=postgresql&logoColor=white&labelColor=0a0a0a" /></a>
  <a href="https://hono.dev/"><img alt="Hono" src="https://img.shields.io/badge/Hono-API-e36002?style=flat-square&labelColor=111111" /></a>
  <img alt="PWA" src="https://img.shields.io/badge/PWA-portrait-black?style=flat-square&labelColor=e60012" />
  <img alt="Node" src="https://img.shields.io/badge/node-22%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=111111" />
</p>

<p align="center">
  <a href="https://take-your-day.humza.website">Live app</a>
  ·
  <a href="https://take-your-day-api.humzab.workers.dev">workers.dev</a>
  ·
  <a href="docs/PRODUCT.md">Product</a>
  ·
  <a href="docs/ASSETS.md">Assets</a>
  ·
  <a href="CHANGELOG.md">Changelog</a>
  ·
  <a href="AGENTS.md">Agent notes</a>
</p>

---

One Cloudflare Worker (`take-your-day-api`) serves the Vite SPA **and** the Hono API at
[https://take-your-day.humza.website](https://take-your-day.humza.website)
(same-origin `/api`). Deploy is **manual** (`workflow_dispatch` only) — a push or merge
to `main` never ships by itself.

## Features

| Area | What you get |
| --- | --- |
| **Day loop** | Morning / Afternoon / Evening (or life-stage framing), free actions, Fill my day, weather, Tomorrow planner, All-Out Attack |
| **Stats & XP** | Knowledge, Guts, Charm, Kindness, Proficiency — ranks, unlocks, weekly review, trophies |
| **Confidants** | Arcana, affinity, abilities, stat gates, memories, dimming |
| **Mementos** | Requests, recurring depths/floors, Calling Card targets + shareable PNG, local spots |
| **Velvet Room** | Habit fusion + Compendium |
| **Jobs / Work** | Part-time & full-time, presets, per-currency balances (never converted across currencies) |
| **Themes** | Persona 5 (default), Persona 3, Persona 4 — device-local |
| **Music + sound** | Original WebAudio groove & packs, or your own file (on-device only) |
| **Accounts** | Better Auth magic link (+ optional Google), Neon sync, honest local-only mode |
| **Reminders** | Opt-in email per task/deadline — off by default at both switches |
| **Seasonal** | Christmas & New Year flavour + midnight eggs (Midnight Channel / Dark Hour) |

### Scope by tier

<details>
<summary><strong>MVP</strong> — the day loop</summary>

- **Today** — three slots; add, slot, complete; watch XP move.
- **Mementos** — request board (stat tag, optional Confidant, Normal/Hard, optional slot).
- **Stats** — five social stats, 10 XP per rank, Rank 1–5, rank-up celebration.
- **Confidants** — real people (name, Arcana, colour, note); 3 bond points = one rank, Rank 1–10.
- **Calendar** — dots and starbursts; missed days stay empty (no punishment).
- **Data** — `localStorage` offline + JSON export; sign-in syncs `AppState` per account.

</details>

<details>
<summary><strong>v1</strong> — on top of MVP</summary>

Weather + deadlines, Tomorrow planner, free actions, stat gates, rank-up unlock copy,
Confidant abilities + Arcana affinity, Calling Card targets, Mementos depths,
Velvet Room (tips + habit fusion), Downtime.

</details>

<details>
<summary><strong>Later tier</strong> — on <code>main</code></summary>

Jobs/Work with presets & currencies, seasons & events, Confidant dimming, Compendium,
Hideout, All-Out Attack, local spots, New Game+, life stage + workdays, adult-admin
templates, Persona pickers, bespoke effects, Settings home, background music, Fill my day,
weekly review, trophies, Calling Card PNG export, sound packs, last-14-days chart,
undo for deletes, deadline countdown chips.

</details>

**Not built (on purpose):** battles/combat, a shop that spends yen, push notifications,
a second auth system, or chat/social on Hideout.

## Tech stack

| Layer | Choice |
| --- | --- |
| App | React 19 + Vite 8, plain CSS (`src/index.css`), Motion |
| API | Hono on Cloudflare Workers (`take-your-day-api`) |
| Data | Neon Postgres via Drizzle; whole `AppState` JSON in `user_state` |
| Auth | Better Auth (magic link / Resend, optional Google) |
| PWA | `public/sw.js` + `manifest.webmanifest` (portrait, standalone) |
| Optional art | `@hum2a/persona5-assets` pull at build/dev → gitignored `public/p5/` |

## Architecture

```mermaid
flowchart LR
  subgraph Client
    SPA["React PWA<br/>Vite → dist/"]
    LS["localStorage<br/>take-your-day:v1"]
  end

  subgraph Worker["Cloudflare Worker · take-your-day-api"]
    Assets["Static assets<br/>SPA fallback"]
    Hono["Hono /api/*"]
    Cron["Cron */15<br/>reminders"]
  end

  subgraph Data
    Neon[(Neon Postgres<br/>user_state + auth + reminders)]
    Resend[Resend email]
  end

  SPA -->|same-origin /api| Hono
  SPA --> LS
  Assets --> SPA
  Hono --> Neon
  Cron --> Neon
  Cron --> Resend
  Hono --> Resend
```

Build-time (optional, Humza only):

```mermaid
flowchart LR
  Key["P5_ASSETS_KEY<br/>(never committed)"] --> Pull["npm run assets"]
  Pull --> Cache["node_modules/.cache/p5-raw/<br/>(never served)"]
  Pull --> WebP["public/p5/opt/*.webp<br/>(gitignored)"]
  Pull --> Index["p5AssetIndex.generated.ts"]
  WebP --> Dist["dist/ → Worker"]
```

## Fan project / IP

Take Your Day is an **unofficial fan project**, not affiliated with or endorsed by
ATLUS, SEGA, or P-Studio. Persona is a trademark of those rights holders.

- Chrome, sounds, and music are **original**.
- App icon / favicon / OG use the Phantom Thieves logo at the owner's request.
- Optional **licensed** official Persona 5 stills may be pulled at build time for
  Humza's personal use only — they are **never** committed to this public repo.

See [`docs/ASSETS.md`](docs/ASSETS.md) and the package
[LICENSE](https://www.npmjs.com/package/@hum2a/persona5-assets).

## Assets

Licensed Persona 5 art is optional and licence-gated. Slot → UI mapping lives in
**[`docs/ASSETS.md`](docs/ASSETS.md)**; full manifest IDs are in
**[`scripts/p5-selection.mjs`](scripts/p5-selection.mjs)** (22 Arcana portraits,
Velvet / Mementos backdrops, celebration stills).

```bash
# Never commit the key. Never print it.
export P5_ASSETS_KEY="$(cat /path/to/LICENCE_KEY.txt)"   # starts with p5a_
npm run assets     # also runs via predev / prebuild
```

| Without key | With valid key |
| --- | --- |
| Exit 0, wipe `public/p5/`, null index, original UI | WebPs in gitignored `public/p5/`, Persona 5 theme only |
| Forks / CI / public clones stay art-free | Deploy passes `secrets.P5_ASSETS_KEY` into the build |

Rejected key → non-zero exit (build fails). Service worker `take-your-day-v3`
never caches `/p5/`.

## Themes & seasonal touches

Picked in **Settings → Theme** (localStorage `take-your-day:theme`):

- **Persona 5** — red/black, slanted panels, halftone, starbursts (optional licensed art).
- **Persona 3** — midnight navy, ice-cyan, moon motifs, calmer motion.
- **Persona 4** — sunny yellow / black / white, TV frames, forecast crawl.

Christmas (18–26 Dec) and New Year (31 Dec–1 Jan) flavour ship; Valentine's/Halloween
are defined but not shipped. Midnight eggs fire in the first minute after local midnight
(`?egg=midnight|darkhour|phantom` to preview). Toggle in **Settings → Seasonal touches**.

## Setup

```bash
npm ci
cp .env.example .env          # fill what you need; never commit .env
npm run dev                   # Vite — open the printed URL (runs assets pull first)
npm run dev:api               # Hono via wrangler (stub unless .dev.vars has Neon)
```

Node **22+** (`node -v`). Node 24 works too.

Production builds call same-origin `/api` when `VITE_API_URL` is empty (Worker serves
SPA + API together). Vite dev with no `VITE_API_URL` stays local-only.

| Sync UI | Meaning |
| --- | --- |
| **Synced** | Signed in, last save succeeded |
| **Saved here — tap to retry sync** | Local write ok, push failed |
| **Local mode — not synced** | API configured but health failed |
| **Local only** | Signed out — never PUTs |

Sign-in cookies are SameSite=Lax on the host that served the page. For local sign-in,
`npm run build && npm run dev:api` and open http://127.0.0.1:8787 (page + API same origin).

`npm run dev:api` reads gitignored `.dev.vars` (not `.env`):

```bash
# .dev.vars — names only; put real values in the gitignored file
BETTER_AUTH_SECRET=
RESEND_API_KEY=
OWNER_EMAIL=
BETTER_AUTH_URL=http://127.0.0.1:8787
AUTH_USE_MEMORY=1
# Or Neon instead of AUTH_USE_MEMORY:
# DATABASE_URL=postgresql://…
```

Without `DATABASE_URL`, health reports `database: "local-memory-stub"`. Auth needs
`BETTER_AUTH_SECRET`, `RESEND_API_KEY`, and either `DATABASE_URL` or `AUTH_USE_MEMORY=1`.

## Scripts

| Script | What it does |
| --- | --- |
| `npm run assets` | Optional P5 art pull (`predev` / `prebuild`) |
| `npm run dev` | Vite dev server |
| `npm run dev:api` | Wrangler + Hono (`wrangler.worker.toml`) |
| `npm run test` | Vitest (logic, API stub/Neon mocked, PWA, assets helpers) |
| `npm run test:watch` | Vitest watch |
| `npm run typecheck` | App `tsc -b` + `server/tsconfig.json` |
| `npm run lint` | oxlint |
| `npm run build` | assets → `tsc -b` → `vite build` → `dist/` (app project; run `typecheck` for server too) |
| `npm run preview` | Serve the production build locally |
| `npm run db:migrate` | Apply new SQL under `server/src/db/migrations/` |
| `npm run db:push` | drizzle-kit schema push |
| `npm run deploy:web` | Production frontend build only |
| `npm run deploy:api` | `wrangler deploy -c wrangler.worker.toml` |
| `npm run deploy` | Build, then Worker (does **not** attach custom domain) |

## Testing

```bash
npm run typecheck
npm run test
npm run lint
npm run build
npm run test:e2e   # Playwright smoke suite (first run: npx playwright install chromium)
```

| Suite | Where | Covers |
| --- | --- | --- |
| Pure rules | `src/lib/*.test.ts` | XP, ranks, weather, gates, later-tier maths, music, reminders helpers, P5 art resolve, … |
| HTTP | `server/src/index.test.ts` | Health, state auth, reminders — Neon mocked via `getDb` |
| PWA | `server/src/pwa.test.ts` | Manifest + service worker (`/api/*`, `/p5/` bypass) |
| Browser e2e | `e2e/smoke.spec.ts` | First load + onboarding, every tab, add/complete a task and see XP change, settings, reload persistence, manifest/service worker, API stub health |

The e2e suite runs the production build under `wrangler dev` (the same
Worker shape as production: SPA + Hono API on one origin). With no
`DATABASE_URL` binding the API uses its in-memory stub, and the build needs
no `P5_ASSETS_KEY` (the licensed-art pull is skipped, original UI), so the
suite needs no secrets and no Neon. Note it will use a local `.dev.vars`
`DATABASE_URL` if you have one — the health test expects the stub, so run
it without one.

There is no PR CI workflow yet: CI here is the Deploy workflow
(dispatch-only), which is not a test runner. A green deploy is not a
substitute for `npm run test` and `npm run test:e2e`.

## Deploy

**Manual only.** Workflow: [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).
Trigger: **`workflow_dispatch`**. A push or merge to `main` does **not** deploy.
There is no Pages deploy (project deleted).

1. Confirm secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL`,
   `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `OWNER_EMAIL`. Google optional (both or neither).
   Optional `P5_ASSETS_KEY` for licensed art at build time.
2. Actions → **Deploy** → **Run workflow** (or `gh workflow run deploy.yml --ref <branch>`).
   Input `attach_domain` defaults to true.
3. Job builds with empty `VITE_API_URL` (same-origin `/api`), sets Worker secrets on stdin,
   then `wrangler deploy -c wrangler.worker.toml`.
4. Attach step PUTs `take-your-day.humza.website` onto `take-your-day-api` (warning on failure,
   job continues).
5. Smoke: `/api/health` → `ok: true` + `database: "neon"`; `/`, `/mementos`, manifest, `sw.js`;
   unauthenticated `GET`/`PUT /api/state` → 401. Stub `database: "local-memory-stub"` is **not** done.

Local (after `.env.deploy` + Wrangler auth) — does not attach the custom domain:

```bash
printf '%s' "$DATABASE_URL" | npx wrangler secret put DATABASE_URL -c wrangler.worker.toml
npm run deploy
```

### Where values live

| Name | Where |
| --- | --- |
| `DATABASE_URL` | GitHub Actions secret **and** Worker secret. Also Migrate / `db:migrate`. |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret (or local shell / `wrangler login`). Not in `.env.deploy`. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret; locally gitignored `.env.deploy`. **Not** in `wrangler.worker.toml`. |
| `VITE_API_URL` | Optional public origin. Deploy builds with it empty. |
| `BETTER_AUTH_SECRET` | Actions + Worker secret. Required. |
| `RESEND_API_KEY` | Actions + Worker secret. Required. |
| `OWNER_EMAIL` | Actions + Worker secret. Legacy-row claim. Required. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Worker secrets; both or neither. |
| `P5_ASSETS_KEY` | Optional Actions secret (**build only**). Never a Worker secret. |
| `AUTH_EMAIL_FROM`, `BETTER_AUTH_URL` | Public Worker vars in `wrangler.worker.toml`. |

## Backend

| Piece | Status |
| --- | --- |
| Hono API (`server/src/app.ts`) | `GET /api/health`, `GET`/`PUT /api/state`, reminder routes. Drizzle → `user_state` when `DATABASE_URL` is bound; else in-memory stub. |
| Drizzle schema | `user_state` holds the AppState blob. Normalized tables exist for later; API does not write them. Reminder tables are written. SQL: `0001`–`0005`. |
| Neon (`server/src/db.ts`) | `getDb(url)` — Neon HTTP driver. API uses `c.env.DATABASE_URL` only. |
| Health | `select 1` when bound → `database: "neon"`. Else stub. Broken ping → HTTP 503. |
| Cloudflare | One Worker: static `dist/` + `/api/*` (`run_worker_first`), SPA fallback, cron `*/15 * * * *`. Pages project deleted. |
| Frontend sync (`src/lib/store.ts`) | Empty `VITE_API_URL` → same-origin `/api`. Health gates "synced". |

## Sign-in

Better Auth on the Worker. Magic link via Resend from `Take Your Day <reminders@humza.website>`.
Google only when both Google secrets are set. No passwords.

- Public: `/api/health`, `GET /api/auth/config`.
- `/api/state` → 401 without a session; reads only that user's row.
- `OWNER_EMAIL` first sign-in claims the legacy `user_state` row
  (`00000000-0000-0000-0000-000000000001`) once.
- Google redirect: `https://take-your-day.humza.website/api/auth/callback/google`.
- CORS allow-list (no reflected Origin): pages.dev (legacy), custom domain, workers.dev, localhost;
  optional `CORS_ORIGIN` extras. Cookies SameSite=Lax.

## Reminders

Both switches default **off**: `emailEnabled` and per-item `off`. Cron sends only when both
are on. `POST /api/reminders/test` can still mail the signed-in account about one of their
items. Picker UI: task/deadline cards + **Settings → Reminders**. Full HTTP contract:
[`AGENTS.md`](AGENTS.md).

Cron `*/15 * * * *` → `scheduled` in `server/src/index.ts`. Caps: ≤8 users with due sends,
≤12 emails/tick, round-robin. `sent_reminders` claimed with `INSERT … ON CONFLICT DO NOTHING`
before Resend. Unsubscribe tokens are HMAC-SHA256 under `BETTER_AUTH_SECRET`.

## Migrations

SQL in `server/src/db/migrations/` — next file `0006_short_name.sql`. Do not edit applied files.

```bash
npm run db:migrate   # DATABASE_URL in env or gitignored .env
```

GitHub: Actions → **Migrate** → **Run workflow** (dispatch-only, concurrency `db-migrate`).
Logs `applied` / `skipped`; never prints the connection string.

## Env files (placeholders only)

`.env.example` → `.env` (gitignored): `VITE_API_URL`, `DATABASE_URL`, optional `P5_ASSETS_KEY`.

`.env.deploy.example` → `.env.deploy` (gitignored): `CLOUDFLARE_ACCOUNT_ID`, optional `VITE_API_URL`.

Never commit `.env`, `.env.deploy`, `.dev.vars`, or anything under `public/p5/`.

## Phone / PWA

- Portrait column: **max-width 430px**, centred on desktop; 44px+ targets; safe-area insets.
- Manifest: standalone, portrait, Phantom Thieves icons. Open Graph / Twitter metadata in `index.html` uses `og-image.png`.
- SW `take-your-day-v3`: network-first navigations, cache-first `/assets/*`, never caches
  `/api/*` or `/p5/`. Registered in production builds only.
- Install: Chrome → Add to Home screen / Install app.

## File layout

```
take-your-day/
  docs/PRODUCT.md             # product summary from this repo
  docs/ASSETS.md              # licensed P5 art slot → UI mapping
  .cursor/rules/              # Cursor rules for agents
  public/                     # PWA shell; p5/ is gitignored
  src/                        # React app (App.tsx, lib/, components/)
  server/                     # Hono Worker, auth, reminders, Drizzle
  scripts/                    # deploy, smoke, migrate, p5-assets
  .github/workflows/          # deploy.yml + migrate.yml (dispatch only)
  wrangler.worker.toml        # Worker + assets. No account_id / DATABASE_URL.
  AGENTS.md                   # handoff for the next agent
```

## Related projects

| Project | URL |
| --- | --- |
| **Take Your Day** (this app) | [take-your-day.humza.website](https://take-your-day.humza.website) |
| **Persona 5 assets** (licence-gated package / gallery) | [p5.humza.website](https://p5.humza.website) |
| **Playground** | [playground.humza.website](https://playground.humza.website) |
| **Humza** | [humza.website](https://humza.website) |

## Rules for agents

Cursor rules in [`.cursor/rules/`](.cursor/rules/). Do not invent credentials or live URLs.
Do not commit secrets or pulled art. Do not deploy unless asked.

Lane split: **Turtwig** owns app (`src/`, public app assets, docs);
**Mudkip** owns infra (`server/`, workflows, Wrangler, migrations, secrets).
Don't cross lanes unless Humza asks.

## Known limits

- Desktop is the phone column on a dark background — intentional.
- Undo completion does not claw back XP (or yen from shifts) — deliberate.
- No `DATABASE_URL` → in-memory stub; localStorage still works.
- Normalized SQL tables are not filled yet; state is the `user_state` JSON blob.
- Unit tests mock the DB; no browser e2e / no live Neon in CI.
- Deploys and migrations are dispatch-only; merging `main` never deploys alone.
