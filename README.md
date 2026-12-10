# Take Your Day

A Persona 5-*inspired* habit tracker — your real life, run like a Persona day.
Three time slots a day, five social stats, Confidants with Arcana and ranks,
and Mementos requests. All UI is original (red/black, slanted panels,
starbursts); **no Atlus assets, audio, or ripped images are used anywhere**.

Full design: `../persona-habit-tracker-plan.md` (in the parent workspace).

## What the MVP does

- **Today** — Morning / Afternoon / Evening slots. Add a task, put it in a slot, complete it, watch stat XP move.
- **Mementos** — the task/request board. Add a task with a stat tag, an optional Confidant, difficulty (Normal +1 XP / Hard +2 XP), and an optional slot.
- **Stats** — Knowledge, Guts, Charm, Kindness, Proficiency. 10 XP per rank, Rank 1–5, with a rank-up celebration screen when you hit a new rank.
- **Confidants** — add a real person (name, Arcana, colour, note). Completing a task tagged with them earns bond points: 3 points = one rank up, Rank 1–10.
- **Calendar** — month view. Days with completed tasks get a dot; days where every slotted task was cleared get a starburst. Tap a day to see what you did. Missed days just stay empty — no punishment.
- **Data** — saved in `localStorage`, works fully offline, plus a JSON export button. No accounts in the MVP.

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

Part-time jobs, seasons/events, Hideout, All-Out Attack screen, local-spots map, New Game+, accounts, sync, second themes, battles/combat. The code is structured for them (see the plan's tiers), but they are not in v1.

## Run it locally

```bash
npm ci
npm run dev        # Vite dev server — open the URL it prints
npm run test       # Vitest unit tests (XP/rank maths, Confidant points)
npm run typecheck  # tsc
npm run build      # typecheck + production build into dist/
npm run preview    # serve the production build locally
```

Node 24 is used here (`node -v` → 24.x). Node 22+ should work.

## Phone / PWA — portrait first

- Layout is a phone column: **max-width 430px, centred** on desktop, full-bleed on a phone. Big (44px+) touch targets, safe-area insets for notches.
- `public/manifest.webmanifest` — name "Take Your Day", `display: standalone`, `orientation: portrait`, red/black theme colour, original starburst icons (`public/icons/icon.svg`, `icon-192.png`, `icon-512.png`).
- `public/sw.js` — service worker caching the app shell for offline use. It is registered only in production builds.
- **Install on Android:** open the deployed site in Chrome → ⋮ menu → "Add to Home screen" / "Install app". It opens full-screen, portrait, like a native app.
- **Not verified on a real phone here** — the portrait CSS and manifest were checked by inspection and by serving the production build, not by installing on a device. Install it and check the layout before trusting it.

## Backend groundwork (stubbed — read this before wiring anything up)

The stack is the user's normal one: **Hono API + Neon Postgres (Drizzle ORM) on Cloudflare**. None of it is connected in this checkout, and nothing is deployed.

| Piece | Status |
|---|---|
| Hono API (`server/src/index.ts`) | Written. `GET /api/health`, `GET /api/state`, `PUT /api/state`. Stores state **in memory only** and reports `database: "local-memory-stub"` in health. Swap the store for Drizzle (see below) — routes and JSON shapes stay the same. |
| Drizzle schema (`server/src/db/schema.ts`) | Written: `user_state`, `tasks`, `confidants`, `day_logs`, plus v1 tables `deadlines`, `targets`, `target_steps`, `downtime`. SQL mirrors in `server/src/db/migrations/0001_init.sql` and `0002_v1.sql` (apply 0002 after 0001). |
| Neon connection (`server/src/db.ts`) | Written (`getDb`, Neon HTTP driver). Only used when `DATABASE_URL` is set. |
| Cloudflare (`wrangler.toml`, `wrangler.worker.toml`) | Groundwork only. Pages hosts `dist/`; the Worker serves the API. **Never deployed — Cloudflare is not connected here.** |
| Frontend sync (`src/lib/store.ts`) | If `VITE_API_URL` is set and the API answers `/api/health`, state is pushed on change; if the API is unreachable the app keeps working locally and shows **"Local mode — not synced"** in the header. With no `VITE_API_URL` it shows "Local mode". |

### What Humza / another agent must supply to go live

1. **Neon database** — create a project at Neon, copy its connection string. Put it in `.env` as `DATABASE_URL` (see `.env.example` — placeholders only, never commit `.env`). Apply `server/src/db/migrations/0001_init.sql` and then `0002_v1.sql` in the Neon SQL console, or run `npm run db:push`.
2. **Wire the API to Neon** — in `server/src/index.ts`, replace the in-memory `memoryState` with `getDb(c.env.DATABASE_URL)` calls against the `user_state` table (single row per user; the MVP has no accounts, so use a fixed user id). Keep the same routes and the same `AppState` JSON shape. `GET /api/health` should then report `database: "neon"`.
3. **Cloudflare** — connect the Cloudflare account (`wrangler login`), set the Worker secret (`wrangler secret put DATABASE_URL -c wrangler.worker.toml`), deploy the Worker, then deploy the frontend to Cloudflare Pages with `VITE_API_URL` set to the Worker URL.
4. **GitHub repo** — create `Hum2a/take-your-day` (public) and push this directory. The GitHub connector in this environment cannot create repos (403 — same permission gap as the Dependabot merges), so use the browser route as was done for `postmark-valley`.

### Env vars (`.env.example` — placeholders only)

- `VITE_API_URL` — Hono Worker URL, or empty for local-only mode.
- `DATABASE_URL` — Neon Postgres connection string. Secret, never committed.

## File layout

```
take-your-day/
  index.html                  # viewport, manifest, theme-color, PWA meta
  public/
    manifest.webmanifest      # PWA manifest (portrait, standalone)
    sw.js                     # offline app-shell service worker
    icons/                    # original starburst icons (svg, 192, 512)
  src/
    App.tsx                   # all screens (Today, Mementos, Stats, Confidants, Calendar, Velvet) + overlays
    index.css                 # portrait theme (430px column, red/black)
    main.tsx                  # React root + SW registration (prod only)
    lib/
      types.ts                # data model (Task, Confidant, DayLog, Target, Deadline, Downtime, AppState)
      logic.ts                # XP/rank + Confidant-points + weather/gates/abilities/recurring maths (pure)
      logic.test.ts           # Vitest tests for that maths (30 tests)
      store.ts                # localStorage + optional API sync
  server/
    src/index.ts              # Hono API (in-memory stub until Neon is wired)
    src/db.ts                 # Neon/Drizzle connection helper
    src/db/schema.ts          # Drizzle schema (MVP + v1 tables)
    src/db/migrations/0001_init.sql
    src/db/migrations/0002_v1.sql   # v1 fields/tables — apply after 0001
  wrangler.toml               # Cloudflare Pages groundwork (not deployed)
  wrangler.worker.toml        # Cloudflare Worker groundwork (not deployed)
  drizzle.config.ts           # needs DATABASE_URL to run
  .env.example
```

## Known limits (honest list)

- The Windows/desktop layout is the phone column centred on a dark background — intentional, not a bug.
- Undoing a completed task removes the completion but does not claw back XP (deliberate — see the comment in `App.tsx`).
- The API is an in-memory stub: if the Worker restarts, server-side state is lost. Local mode (localStorage) is the source of truth until Neon is wired up.
- No tests for the UI itself — only the XP/Confidant maths is unit-tested. No e2e.
- Not installed or played on a real phone in this environment.
