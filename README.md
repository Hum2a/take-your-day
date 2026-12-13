# Take Your Day

A Persona-*inspired* habit tracker for real life: three time slots a day,
five social stats, Confidants with Arcana and ranks, and Mementos requests —
portrait-first, offline-capable, and syncable to your account.

> **Live:** https://take-your-day.humza.website (same-origin `/api`) ·
> workers.dev: https://take-your-day-api.humzab.workers.dev

**Version:** **v1.0.0** (`package.json` + `APP_VERSION` in `src/lib/themes.ts`).
History: [`CHANGELOG.md`](CHANGELOG.md). Product summary: [`docs/PRODUCT.md`](docs/PRODUCT.md).

## Screenshots

Fallback UI (no `P5_ASSETS_KEY` — original chrome; this is how CI and forks look):

<!-- Screenshots are captured in the PR artifacts when available. -->

| | |
| --- | --- |
| Today / day loop | Confidants (Arcana watermark, no portraits) |
| Velvet Room | Mementos depths + Calling Cards |
| Rank-up celebration | Onboarding tour |

With the licence key at build time, the Persona 5 theme gains official
portraits and screen art — see [`docs/ASSETS.md`](docs/ASSETS.md).

## Features

- **Day loop** — Morning / Afternoon / Evening (or life-stage framing), free
  actions, Fill my day, weather, Tomorrow planner, All-Out Attack.
- **Stats & XP** — Knowledge, Guts, Charm, Kindness, Proficiency; ranks,
  unlocks, weekly review, trophies.
- **Confidants** — Arcana, affinity, abilities, stat gates, memories, dimming.
- **Mementos** — requests, recurring depths/floors, Calling Card targets +
  shareable PNG, local spots.
- **Velvet Room** — habit fusion + Compendium.
- **Jobs / Work** — part-time & full-time, presets, per-currency balances.
- **Three themes** — Persona 5 (default), Persona 3, Persona 4.
- **Music + sound** — original WebAudio groove and packs (or your own file,
  on-device only).
- **Accounts** — Better Auth magic link (+ optional Google), Neon sync,
  honest local-only mode.
- **Email reminders** — opt-in per item; off by default.

## Tech stack

| Layer | Choice |
| --- | --- |
| App | React 19 + Vite 8, plain CSS (`src/index.css`), Motion |
| API | Hono on Cloudflare Workers (`take-your-day-api`) |
| Data | Neon Postgres via Drizzle; whole `AppState` JSON in `user_state` |
| Auth | Better Auth (magic link / Resend, optional Google) |
| PWA | `public/sw.js` + `manifest.webmanifest` (portrait, standalone) |
| Optional art | `@hum2a/persona5-assets` pull at build/dev → gitignored `public/p5/` |

## Fan project / IP disclaimer

Take Your Day is an **unofficial fan project**, not affiliated with or
endorsed by ATLUS, SEGA, or P-Studio. Persona is a trademark of those
rights holders. The app's chrome, sounds, and music are original. The
app icon / favicon / OG image use the Phantom Thieves logo at the owner's
request. Optional **licensed** official Persona 5 stills may be pulled at
build time for Humza's personal use only — they are never committed to
this public repo. See [`docs/ASSETS.md`](docs/ASSETS.md) and the package
[LICENSE](https://www.npmjs.com/package/@hum2a/persona5-assets).

## Themes

Picked in **Settings → Theme** (localStorage `take-your-day:theme`):

- **Persona 5** — red/black, slanted panels, halftone, starbursts (default;
  optional licensed art when `P5_ASSETS_KEY` is set).
- **Persona 3** — midnight navy, ice-cyan, moon motifs, calmer motion.
- **Persona 4** — sunny yellow / black / white, TV frames, forecast crawl.

Registry: `src/lib/themes.ts`. Tokens: `src/index.css` (`data-theme`).

## Seasonal events + midnight eggs

Calendar flavour over the active theme (`src/lib/seasonal.ts`). Christmas
(18–26 Dec) and New Year (31 Dec–1 Jan) ship; Valentine's/Halloween are
defined but not shipped. Toggle in **Settings → Seasonal touches**.
Midnight eggs fire in the first minute after local midnight (preview with
`?egg=midnight|darkhour|phantom`). Outside a window the app looks unchanged.

## Setup

```bash
npm ci
npm run dev        # Vite — open the printed URL (runs assets pull first)
npm run dev:api    # Hono API via wrangler (stub unless .dev.vars has Neon)
npm run test
npm run typecheck
npm run build      # assets → tsc → vite build → dist/
```

Node 22+ (`node -v`). Copy `.env.example` → `.env`.

### Optional licensed art (`P5_ASSETS_KEY`)

```bash
# Never commit the key. Never print it.
export P5_ASSETS_KEY="$(cat /path/to/LICENCE_KEY.txt)"   # starts with p5a_
npm run assets     # or just npm run dev / npm run build
```

- Missing key → exit 0, null index, original UI.
- Rejected key → non-zero exit (build fails).
- Files land in gitignored `public/p5/`; mapping in [`docs/ASSETS.md`](docs/ASSETS.md).
- Deploy workflow already passes repository secret `P5_ASSETS_KEY` into the build.

## Deploy

Dispatch-only: Actions → **Deploy** → **Run workflow**. A push to `main`
does **not** deploy. See **Deploy** below for secrets and smoke checks.
Local: `npm run deploy` after `.env.deploy` + Wrangler auth (does not
attach the custom domain).

## Rules for agents

Cursor rules in [`.cursor/rules/`](.cursor/rules/). Do not invent credentials
or live URLs. Do not commit secrets or pulled art. Do not deploy unless
asked.

## What the MVP does

- **Today** — Morning / Afternoon / Evening slots. Add a task, put it in a slot, complete it, watch stat XP move.
- **Mementos** — the task/request board. Add a task with a stat tag, an optional Confidant, difficulty (Normal +1 XP / Hard +2 XP), and an optional slot.
- **Stats** — Knowledge, Guts, Charm, Kindness, Proficiency. 10 XP per rank, Rank 1–5, with a rank-up celebration screen when you hit a new rank.
- **Confidants** — add a real person (name, Arcana, colour, note). Completing a task tagged with them earns bond points: 3 points = one rank up, Rank 1–10.
- **Calendar** — month view. Days with completed tasks get a dot; days where every slotted task was cleared get a starburst. Tap a day to see what you did. Missed days just stay empty — no punishment.
- **Data** — saved in `localStorage`, works fully offline, plus a JSON export button. Signed out, the app says "Local only, not saved to an account" and does not upload. Sign in with an email magic link (Google only when the server says it is on). A production build calls same-origin `/api` when `VITE_API_URL` is unset, with cookies. A non-empty `VITE_API_URL` uses that origin instead.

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

Battles/combat. Sign-in is email magic link, plus optional Google. Server state is per account when `DATABASE_URL` is set.

## What the later tier adds (on top of v1)

- **Jobs / Work (Today)** — part-time or full-time. Role and workplace are picked from your own presets (Settings → Presets, where you write your workplace, role and currency lists; typing via “Add new…” saves into the presets). Each job pays in its own currency (GBP £, USD $, EUR €, JPY ¥ seeded, editable); balances are kept per currency and never converted or summed together — old jobs stay in yen. A part-time shift is scheduled by hand; a **full-time job** (interpretation: Monday–Friday, Afternoon / “Work + lunch” slot by default, both editable) auto-creates its workday shifts over a rolling 4-week window, topped up on load. Per-date exceptions book **annual leave** (no workday that date) or a **half day** (morning or afternoon worked, half pay) from the job card or the Calendar day detail; completed workdays are never touched. A shift is a normal task, so slots, weather and XP all work as usual. Pay is a score for now; it buys nothing yet.
- **Seasons & events (Calendar)** — each month shows its season with a flavour line (spring = new routines, autumn = focus weeks). Planned event days (a festival, a trip — good days, not deadlines) get an ✦ marker and a countdown.
- **Confidant dimming (Confidants)** — a Confidant not seen for 14 days dims and shows "It's been a while — reach out?" No rank lost, no punishment. Cards also show when you last saw them.
- **Compendium (Velvet Room)** — every routine you have ever made, with how many times you finished it. Summon one again and it comes back as a fresh open request.
- **Hideout (new tab)** — the whole crew at a glance: who needs a reach-out, who is one task from ranking up, who was seen lately, and where to start. Read-only, no chat or social features.
- **All-Out Attack (Today)** — clear all three slots in a day and you get a big end-of-day results screen with what you did, the XP earned and any yen. A celebration, not a mechanic, shown once per day.
- **Local spots (Mementos + add-task form)** — gym, library, café, park, home (plus your own spots). Tag a task with a spot, then tap a spot chip to filter the board to things you can do there.
- **New Game+ (Stats)** — start a new season, explicitly and only when you choose: +5 XP head start to every stat that needs it (never a loss, capped at 15 XP), season counter goes up, nothing is reset.
- **Life stage + workdays (onboarding + Settings)** — pick Student, 9–5 worker, Shift work, Freelance/self-employed, or Carer/other. A 9–5 day is framed as Before work / Work + lunch / After work (Student: Morning / Classes / Evening; shift and freelance note variable hours). Workdays default to Mon–Fri and are editable; Today frames workdays around the job and days off as yours. Existing users who have not picked a stage keep Morning/Afternoon/Evening and the original behaviour.
- **Adult-life admin templates (Mementos)** — once a life stage is picked, one tap adds ordinary requests for pay bills, grocery shop, laundry, book an appointment, clean the flat, call family, meal prep, or an admin hour, each with sensible stat/recurrence defaults.
- **Persona pickers (every form)** — no native dropdowns: stats are slanted colour chips, slots are life-stage cards, Confidants and local spots are picked from your existing ones as cards, the 22 Arcana are a grid with taken ones marked, dates offer Today / Tomorrow / +3 / +7 chips with an exact-date fallback, and filters, weather, workdays, life stage and sound all share the same starburst-marked picker system (`src/components/Pickers.tsx`). Same values as before — only the picking changed.
- **Bespoke component effects** — animated Lucide-style tab/settings/sound/add/complete icons (Animate UI core), comic/sparkle/shuffle text, rough-notation highlighter strokes, star confetti, click sparks, number ticker and odometer counters, static noise + CSS halftone textures, star borders, staggered lists, a date/season/weather marquee ticker, blur-fade entrances and a pixel reveal for fused routines. Ideas adapted from Magic UI (MIT), React Bits and Animate UI (MIT + Commons Clause; notices in `src/components/effects.tsx`), restyled to the active theme in plain CSS. Motion is the only animation runtime; confetti and rough-notation are lazy-loaded, and every effect honours `prefers-reduced-motion`. The Phantom Thieves logo is also vectorised at build time with Humza's `pngtosvg.js` for crisp in-app use and the SVG favicon (PNGs remain for PWA icons).
- **Settings (footer)** — one home for the controls that used to be scattered: life stage, workdays, presets (workplaces, roles, currencies), reminders, sound on/off + sound pack, music, theme picker (Persona 5 / Persona 3 / Persona 4), seasonal touches, What's new / About (version + headline features), export/import, account state, and replaying the tour. It is a section, not an eighth tab — the tab bar stays at seven.
- **Background music (Settings → Music)** — off by default and never autoplays. Pick the **built-in groove** (an original acid-jazz loop synthesized live with WebAudio — walking bass, chord stabs, brushed drums; dreamier in the Velvet Room, tenser in Mementos, and a slower piano-led
  minor-key variant in the Persona 3 theme and a brighter pop-funk variant in the Persona 4 theme; no game music or audio files) or **your own music** (pick an audio file from your device; it loops from IndexedDB on that device only and is never uploaded, synced or exported). Volume and play/pause live in Settings; the master sound toggle mutes music too, and playback pauses while the app is hidden.
- **Fill my day (Today)** — one tap slots open requests into today's empty slots: soonest planned date first, stats spread across the day, never overwriting a filled slot, never slotting a rain-blocked outdoor task, a task already planned for tomorrow, or one whose Confidant is gate-blocked. On a picked life stage's workday it also shapes the day — energising before work, light at lunch, home/admin after work; days off fill as before.
- **Weekly review (Stats)** — "This week on Take Your Day…": the last 7 days as a broadcast report (requests finished, XP by stat, Confidants seen and rank-ups, Calling Cards sent/cleared, shifts and per-currency earnings, best day, All-Out Attacks, fusions) with week-over-week deltas and an honest empty state. A gentle, dismissible Sunday prompt on Today points at it.
- **Trophies (Stats)** — a 22-trophy cabinet, celebration only: earned trophies shine with the date earned, locked ones show their condition, nothing can be lost and rest days only pause a chain. Existing progress backfills silently on first load; newly earned trophies celebrate once (toast, star confetti, fanfare) and sync with your state.
- **Calling Card image export** — **Share card** on any Calling Card target (sent or cleared, and in the cleared celebration) renders a 1080×1350 PNG in the active theme — crooked red/black paper with a starburst in Persona 5, a straight moonlit card with a crescent in Persona 3, a TV-screen card with scanlines in Persona 4 — showing the target, its status and dates, step progress and the reward, signed "Take Your Day". It goes to the OS share sheet where file sharing is supported (Android Chrome) and otherwise downloads as a PNG. Rendered on a canvas on your device; nothing is uploaded, and the marks are original drawings, not game art.
- **Sound packs (Settings → Sound)** — the eight original synthesized sounds, voiced per theme: Persona 5 is the punchy original, Persona 3 is softer, lower and rounder with a faint echo, Persona 4 is brighter square/triangle pops. **Auto** (the default) follows your theme; pick a fixed pack to keep one voice everywhere. "Hear …" buttons preview each pack. Kept on the device (localStorage `take-your-day:sound-pack`), outside the synced state; the master sound toggle still mutes everything, previews included.
- **Last 14 days chart (Stats)** — a bar chart of XP earned per day, from the completion history (tasks, downtime, cleared targets). Empty bars are rest days, not failures; tap a bar for that day's total.
- **Undo for deletes** — deleting a task, Confidant, deadline or Calling Card target shows a toast with an Undo button (5 seconds) that restores the item exactly as it was, including slot and completion references.
- **Deadline countdown chips (Today)** — deadlines due within 3 days (and overdue ones) show as compact chips that jump to the deadline's day in the Calendar.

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

The production bundle calls same-origin `/api` when `VITE_API_URL` is unset or empty, because the Worker serves the SPA and the API together. Signed in and a successful save shows **Synced**. A failed save shows **Saved here — tap to retry sync**. Health failed shows **Local mode — not synced**. Signed out shows **Local only** and the line "Local only, not saved to an account". Vite dev with no `VITE_API_URL` stays on this device only.

Sign-in cookies are SameSite=Lax and belong to the host that served the page. Pointing Vite at `https://take-your-day-api.humzab.workers.dev` (or any other origin) can see health, but it cannot keep a session. For local sign-in, run `npm run dev:api` and open http://127.0.0.1:8787 after `npm run build`. That origin is the page and the API.

`npm run dev:api` reads Worker bindings from gitignored `.dev.vars`, not from `.env`:

```bash
# .dev.vars  (names only here — put real values in the gitignored file)
BETTER_AUTH_SECRET=
RESEND_API_KEY=
OWNER_EMAIL=
BETTER_AUTH_URL=http://127.0.0.1:8787
# Local stub only. Do not set this on the deployed Worker.
AUTH_USE_MEMORY=1
# Optional, instead of AUTH_USE_MEMORY, to use Neon from wrangler dev:
# DATABASE_URL=postgresql://<user>:<password>@<host>/<database>?sslmode=require
```

Without `DATABASE_URL`, health reports `database: "local-memory-stub"`. Auth still needs `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, and either `DATABASE_URL` or `AUTH_USE_MEMORY=1`. Without those, `/api/auth/config` reports `magicLink: false` and sign-in is not offered. `AUTH_USE_MEMORY` is for this machine only. A deployed Worker with no `DATABASE_URL` does not keep sessions.

Database changes are SQL files applied by `npm run db:migrate`. See **Migrations** below.

## Phone / PWA — portrait first

- Layout is a phone column: **max-width 430px, centred** on desktop, full-bleed on a phone. Big (44px+) touch targets, safe-area insets for notches.
- `public/manifest.webmanifest` — name "Take Your Day", `display: standalone`, `orientation: portrait`, black theme colour, Phantom Thieves logo icons (`public/icons/icon-192.png`, `icon-512.png`, maskable variants, `apple-touch-icon.png`) plus `favicon.ico` / `favicon.svg` and `og-image.png` for link previews.
- `public/sw.js` — service worker for the offline app shell (network-first for pages, cache-first for hashed `/assets/*`, never caches an HTML reply for a script; cache name `take-your-day-v3`). It is registered only in production builds. Requests whose path starts with `/api/` or `/p5/` are not written into the cache (`/p5/` is network-only so licensed art stays out of the PWA cache).
- **Install on Android:** open the deployed site in Chrome → ⋮ menu → "Add to Home screen" / "Install app". It opens full-screen, portrait, like a native app.
- **Not verified on a real phone here** — the portrait CSS and manifest were checked by inspection and by serving the production build, not by installing on a device. Install it and check the layout before trusting it.

## Backend

| Piece | Status |
|---|---|
| Hono API (`server/src/app.ts`) | `GET /api/health`, `GET /api/state`, `PUT /api/state`, plus the reminder routes in **Reminders** below. Uses Drizzle against `user_state` when the Worker binding `DATABASE_URL` is set. Otherwise the in-memory stub. Same `AppState` JSON either way, including the v1 fields. |
| Drizzle schema (`server/src/db/schema.ts`) | `user_state` holds the whole AppState JSON for one Better Auth user. `"user".id` is `text` (not uuid). `tasks`, `confidants`, `day_logs`, plus v1 tables `deadlines`, `targets`, `target_steps`, `downtime`, plus later-tier tables `jobs`, `events`, `locations`, are in the schema for later; the API does not write those tables. Reminder tables `notification_settings`, `item_reminders`, and `sent_reminders` are written. SQL: `0001_init.sql`, `0002_v1.sql`, `0003_later.sql`, `0004_auth.sql`, `0005_reminders.sql`. |
| Neon (`server/src/db.ts`) | `getDb(url)` uses the Neon HTTP driver. The API passes `c.env.DATABASE_URL` and does not read `process.env`. |
| Health | Runs `select 1` when `DATABASE_URL` is set. `database: "neon"` only if that query succeeds. Otherwise `database: "local-memory-stub"`. A broken connection returns HTTP 503. |
| Cloudflare | One Worker (`wrangler.worker.toml`, name `take-your-day-api`, `nodejs_compat`) serves `dist/` as static assets and `/api/*` through Hono. `run_worker_first = ["/api/*", "/__scheduled"]`. SPA paths that are not files return `index.html`. A Cron Trigger `*/15 * * * *` on that same Worker runs reminder delivery. Live: https://take-your-day.humza.website. workers.dev: https://take-your-day-api.humzab.workers.dev. The Pages project is deleted. |
| Frontend sync (`src/lib/store.ts`) | Production with `VITE_API_URL` unset uses same-origin `/api`. A set `VITE_API_URL` is an absolute origin. Health check as described above. |

## Sign-in

Better Auth on the Worker. Magic link email is sent by Resend from `Take Your Day <reminders@humza.website>` (`AUTH_EMAIL_FROM`). Google appears only when both Google secrets are set. No passwords. `/api/health` and `GET /api/auth/config` are public. `/api/state` returns 401 without a session and reads only that user's row.

How someone gets an account: open the site, enter an email, open the link. The first success creates the user.

How Humza's existing data moves: set `OWNER_EMAIL` to the mailbox he will use, run Migrate (`0004_auth.sql`), deploy, then sign in once with that email. The hook rewrites `user_state.user_id` from `00000000-0000-0000-0000-000000000001` to his new `user.id` only if he has no row yet. Until then nobody can read that row. A later sign-in does not move it again. A different email never receives it.

`user.id` is the `"user".id` text primary key Better Auth generates. It is not a uuid. `user_state.user_id` is that same string.

Google OAuth redirect URI: `https://take-your-day.humza.website/api/auth/callback/google` (`BETTER_AUTH_URL` + `/api/auth/callback/google`). JavaScript origin: `https://take-your-day.humza.website`. Resend domain `humza.website` is already verified; the from-address must stay on that domain.

CORS allows `https://take-your-day.pages.dev` and its subdomains (harmless; Pages no longer serves the app), `https://take-your-day.humza.website`, `https://take-your-day-api.humzab.workers.dev`, and localhost, with credentials. Same-origin `/api` does not need CORS. An optional Worker var `CORS_ORIGIN` (comma-separated) adds further origins. Do not reflect an arbitrary `Origin`. Cookies stay SameSite=Lax.

## Reminders

The cron emails nothing until two switches are on. `emailEnabled` on `notification_settings` defaults to **false**. Each task and each deadline defaults to reminder `off`. Opting an item in does not send if the master switch is still off. Defaulting the master switch to true would send as soon as the first item was opted in, so the default stays false. `POST /api/reminders/test` is the exception: it emails the signed-in account address (not a notification-settings override, and not a `to` field) about one of that user's own items even when `emailEnabled` is off and that item's reminder is `off`.

The picker UI is in the app: every task card (Today/Mementos) and deadline card (Calendar) has an **Off / Morning of / Night before** email-reminder picker, and **Settings → Reminders** holds the master switch, send-to address, timezone, morning/evening send times, and a **Send me a test reminder** button (the test uses a real task or deadline and goes to the account email). Signed out, the pickers explain that reminders need an account and save nothing; a set reminder whose master switch is off says so instead of pretending it will send. The HTTP contract, with request and response examples, is in `AGENTS.md`.

The Worker cron is `*/15 * * * *` in `wrangler.worker.toml` (`[triggers]`). `scheduled` lives next to `fetch` in `server/src/index.ts`. `run_worker_first` includes `/__scheduled` so `wrangler dev --test-scheduled` can reach the Worker. That path is not a public API. It sends through the same Resend helper and the same `RESEND_API_KEY` as magic links, from `Take Your Day <reminders@humza.website>`. The Deploy workflow already puts that secret on the Worker. Unsubscribe links are HMAC-SHA256 with the existing `BETTER_AUTH_SECRET`. There is no new secret.

`email` on the settings defaults to the account address when it is null. `timezone` is an IANA name the client should send on the first save (`Intl.DateTimeFormat().resolvedOptions().timeZone`). Only the `OWNER_EMAIL` account falls back to `Europe/London` when timezone was never saved. Anyone else is skipped until they save one. Morning time defaults to `08:00` and evening time to `20:00`, local to that zone.

A task's due day is the earliest slot day on or after the user's local today. `addTask` stamps `task.date` with the creation day, and Tomorrow's planner only fills a future slot, so the slot day wins. With no slot, `task.date` is the due day. A deadline uses `deadline.date`. `morning-of` sends at or after the morning time on that day, and not on a later day. `night-before` sends at or after the evening time on the previous local day, and not once the due day has started. One email per item per reminder kind per due day. The `sent_reminders` primary key is claimed with `INSERT ... ON CONFLICT DO NOTHING` before Resend is called. Each cron tick starts at most 8 users who already have a reminder inside the send window, and at most 12 of those emails, round-robin so one person does not take the whole budget. That cap is sized to stay within the Workers Free cron limits (not yet measured). A user with nothing to send this tick does not take one of those slots. Anything left stays eligible on a later tick only while its send window is still open.

`0005_reminders.sql` creates the three reminder tables. It runs after `0004_auth.sql`. Actions → **Migrate** picks it up by filename. Do not run it from a cloud agent unless asked.

## Migrations

SQL files live in `server/src/db/migrations/`. Name the next file with the next number and a short description, for example `0006_short_name.sql`. The runner applies `*.sql` in filename order. Don't edit a file after it has been applied.

`npm run db:migrate` creates `schema_migrations` (`filename` primary key, `applied_at`) if needed. Each new file runs in one transaction with the insert that records it. A file already recorded is skipped. The log says `applied <file>` or `skipped <file>`. The connection string is not printed.

`0001_init.sql` is already on the live database. It uses `CREATE TABLE IF NOT EXISTS`, so the first tracked run applies it again, records it, then continues with `0002_v1.sql`, `0003_later.sql`, `0004_auth.sql`, and `0005_reminders.sql`. Those files only add columns and tables with `IF NOT EXISTS`. `0004_auth.sql` does not drop or rewrite the legacy `user_state` row. `0005_reminders.sql` does not either.

From GitHub: Actions → **Migrate** → **Run workflow**. That uses the `DATABASE_URL` repository secret. The workflow is dispatch-only, and a second run waits instead of overlapping.

Locally, with `DATABASE_URL` in the environment or in gitignored `.env`:

```bash
npm run db:migrate
```

## Deploy

Secrets never go in git and never go in `wrangler.worker.toml`. `account_id` is not in that file; Wrangler receives `CLOUDFLARE_ACCOUNT_ID` from the environment.

### Where values live

| Name | Where |
|---|---|
| `DATABASE_URL` | GitHub Actions secret **and** the Worker secret of the same name. Neon connection string. Also used by the Migrate workflow and by `npm run db:migrate`. |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret. Locally: `wrangler login`, or this token in the shell. Not in `.env.deploy`. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret. Locally: gitignored `.env.deploy` (copy from `.env.deploy.example`). |
| `VITE_API_URL` | Optional. Locally: the environment, `.env`, or `.env.deploy`. Public origin, no path and no trailing slash. The Deploy workflow builds with it empty so the app calls same-origin `/api`. |
| `BETTER_AUTH_SECRET` | GitHub Actions secret and Worker secret. `openssl rand -base64 32`. Required. Do not invent a value in git. |
| `RESEND_API_KEY` | GitHub Actions secret and Worker secret. Required. Domain `humza.website` is verified in Resend. |
| `OWNER_EMAIL` | GitHub Actions secret and Worker secret. The email that should receive the legacy row. Required. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Worker secrets. Set both or neither. Redirect URI `https://take-your-day.humza.website/api/auth/callback/google`. |
| `P5_ASSETS_KEY` | Optional GitHub Actions secret (build only). Licence key for `@hum2a/persona5-assets`. Never a Worker secret. Missing → original UI. |
| `AUTH_EMAIL_FROM`, `BETTER_AUTH_URL` | Public Worker vars in `wrangler.worker.toml`. From-address `Take Your Day <reminders@humza.website>`. URL `https://take-your-day.humza.website`. |

The Deploy workflow no longer deploys Pages. The token still needs to be able to deploy the Worker and, when `attach_domain` is true, to look up the zone `humza.website` and `PUT /accounts/{account_id}/workers/domains`. A token that cannot attach the hostname does not fail the deploy: the step prints the API error and continues. Workers Scripts Edit and Account read cover the Worker deploy. Zone read plus Workers custom-domain edit cover the attach. The previous Pages Edit permission is unused by this workflow.

### Deploy (GitHub)

The workflow is `.github/workflows/deploy.yml`. It is **workflow_dispatch only**. A push to `main` does not deploy. It does not delete the Pages project.

1. Repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, and `OWNER_EMAIL` are set. Do not recreate them with a guessed value. `RESEND_API_KEY` is already set. Google secrets are optional. Optional `P5_ASSETS_KEY` pulls licensed art during the frontend build (never echoed).
2. Actions → **Deploy** → **Run workflow** on the branch to ship. Input `attach_domain` defaults to true.
3. The job builds the frontend (with optional `P5_ASSETS_KEY`), checks the required repository secrets, sets Worker secrets from stdin (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `OWNER_EMAIL`, and both Google secrets only when both are set; if neither Google secret is set it deletes any previous Google bindings), then `wrangler deploy -c wrangler.worker.toml` (static assets, the API, and the reminder cron). Values are not echoed. A missing required secret stops the job before that deploy. `RESEND_API_KEY` sends magic links and per-item reminders.
4. If `attach_domain` is true, it looks up the zone `humza.website` and `PUT`s `take-your-day.humza.website` onto Worker `take-your-day-api`. If that fails because the hostname is still on Pages, the log prints the API error as a warning and the job continues. workers.dev still serves the app. There is no `routes` custom domain in the toml, because a failed attach there would fail `wrangler deploy`.
5. Smoke checks hit the workers.dev URL: `/api/health` must report `ok: true` and `database: "neon"`, `/` and `/mementos` return the app HTML, `/manifest.webmanifest` and `/sw.js` return 200, and unauthenticated `GET` and `PUT /api/state` return 401. The script does not write state. When the domain attach succeeded, the same checks run against https://take-your-day.humza.website if it resolves; a DNS or certificate failure there is a warning, not a failed job.

From a machine, after `.env.deploy` exists and Wrangler is authenticated:

```bash
printf '%s' "$DATABASE_URL" | npx wrangler secret put DATABASE_URL -c wrangler.worker.toml
npm run deploy:web    # vite build. Empty VITE_API_URL means same-origin /api
npm run deploy:api    # wrangler deploy -c wrangler.worker.toml (requires dist/)
npm run deploy        # build, then Worker
```

A non-empty `VITE_API_URL` in the shell wins over `.env.deploy` and is baked into that build. Do not commit `.env`, `.env.deploy`, or `.dev.vars`. Local `npm run deploy*` does not attach the custom domain and does not delete Pages. Use the workflow for that attach.

## Env files (placeholders only)

`.env.example` → `.env` (gitignored):

- `VITE_API_URL` — absolute API origin for local Vite, or empty so `npm run dev` stays local-only. A production build with it empty calls same-origin `/api`.
- `DATABASE_URL` — Neon connection string for `npm run db:migrate` and `npm run db:push`.
- `P5_ASSETS_KEY` — optional licence key for the Persona 5 art pull (commented placeholder in `.env.example`).

`.env.deploy.example` → `.env.deploy` (gitignored):

- `CLOUDFLARE_ACCOUNT_ID`
- `VITE_API_URL` — optional absolute origin for a local production build. Leave empty for same-origin `/api`.

## File layout

```
take-your-day/
  docs/PRODUCT.md             # product summary derived from this repo
  docs/ASSETS.md              # licensed P5 art slot → UI mapping
  .cursor/rules/              # Cursor rules for agents
  index.html                  # viewport, manifest, theme-color, PWA meta
  public/
    manifest.webmanifest      # PWA manifest (portrait, standalone)
    sw.js                     # offline app-shell service worker (does not cache /api/ or /p5/)
    icons/                    # original starburst icons (svg, 192, 512)
    p5/                       # gitignored — pulled WebP art when P5_ASSETS_KEY is set
  src/
    App.tsx                   # all screens (Today, Mementos, Stats, Confidants, Calendar, Velvet) + overlays
    index.css                 # portrait themes (430px column, Persona 5 + 3 + 4)
    main.tsx                  # React root + SW registration (prod only)
    components/P5Art.tsx      # optional official-art image / backdrop with fallback
    lib/
      types.ts                # data model (Task, Confidant, DayLog, Target, Deadline, Downtime, AppState)
      logic.ts                # XP/rank + Confidant-points + weather/gates/abilities/recurring maths (pure)
      logic.test.ts           # Vitest tests for that maths
      store.ts                # localStorage + optional API sync
      themes.ts               # theme registry + APP_VERSION
      release.ts              # what's-new features + once-per-device celebration flag
      sound.ts / music.ts     # original WebAudio sounds, packs and grooves (no audio files)
      seasonal.ts             # seasonal events + midnight-egg rules
      review.ts               # weekly review aggregation + trophies
      calling-card.ts         # Calling Card PNG export (on-device canvas)
      reminders.ts            # reminder picker helpers + status labels
      p5Art.ts                # resolve Arcana / UI art slots (Persona 5 theme only)
      p5AssetIndex.generated.ts  # regenerated by scripts/p5-assets.mjs
  server/
    src/app.ts                # Hono API (Neon when DATABASE_URL is bound, else stub)
    src/index.ts              # Worker entry. fetch and scheduled only.
    src/reminders.ts          # Due times, email copy, cron, reminder routes
    src/reminder-store.ts     # notification_settings, item_reminders, sent_reminders
    src/db.ts                 # getDb() — Neon HTTP driver
    src/db/schema.ts          # Drizzle schema (MVP + v1 + later-tier tables)
    src/db/migrations/0001_init.sql
    src/db/migrations/0002_v1.sql
    src/db/migrations/0003_later.sql  # later-tier fields/tables — apply after 0002
    src/db/migrations/0004_auth.sql   # Better Auth tables. Does not rewrite user_state.
    src/db/migrations/0005_reminders.sql  # notification_settings, item_reminders, sent_reminders
    src/auth.ts               # Better Auth (magic link, optional Google)
    src/email.ts              # Resend HTTP helper
    src/claim.ts              # OWNER_EMAIL legacy row claim
  scripts/                    # deploy-*, smoke-worker, db-migrate, p5-assets / p5-selection
  .github/workflows/deploy.yml
  .github/workflows/migrate.yml
  wrangler.worker.toml        # Worker + static assets. No account_id, no DATABASE_URL.
  drizzle.config.ts           # needs DATABASE_URL to run
  .env.example
  .env.deploy.example
  AGENTS.md                   # deploy handoff for the next agent
```

## Known limits (honest list)

- The Windows/desktop layout is the phone column centred on a dark background — intentional, not a bug.
- Undoing a completed task removes the completion but does not claw back XP (deliberate — see the comment in `App.tsx`). The same applies to job shifts: undoing a completed shift keeps the yen it paid, and deleting a job keeps completed shifts (and their yen) in history. Deleting anything else never removes XP already earned.
- Without a `DATABASE_URL` binding, server-side state is in memory and dies with the isolate. localStorage still works. With the binding, each signed-in user has their own `user_state` row. The legacy row stays unread until `OWNER_EMAIL` signs in.
- The normalized tables (`tasks`, `confidants`, `day_logs`, and the v1 tables) are not filled by the API yet. v1 data rides inside the `user_state` JSON.
- API routes are unit-tested with a mocked database. There is no browser e2e and no test that talks to a real Neon host.
- Not installed or played on a real phone in this environment.
- The Pages project is deleted. The live site is https://take-your-day.humza.website on the Worker. Deploys and migrations are dispatch-only GitHub workflows (Actions → Deploy / Migrate); merging to `main` never deploys by itself.
