# Take Your Day — agent notes

Persona-inspired habit tracker. React 19 + Vite PWA and the Hono API run as one Cloudflare Worker (`take-your-day-api`), Neon Postgres via Drizzle. GitHub `main` is the source of truth. Do not invent credentials, account ids, or live URLs. Do not commit secrets. Do not commit pulled art under `public/p5/`. UI is original by default; the app icon / favicon / OG image use the Phantom Thieves logo at the owner's request. Optional licensed Persona 5 stills may be pulled at build/dev with `P5_ASSETS_KEY` via `@hum2a/persona5-assets` (`scripts/p5-assets.mjs`, mapping in `docs/ASSETS.md`) — never redraw characters, never print the key. Do not deploy, and do not delete the Pages project, unless the user asks.

## Adult-life framing

`AppState.lifeStage` is optional (Student, 9–5 worker, Shift work, Freelance/self-employed, Carer/other) and `workdays` is ISO weekdays defaulting to Mon–Fri. Both live in the synced AppState JSON and are normalised on load/import/remote replace. No life stage means the original Morning/Afternoon/Evening labels and original Fill my day behaviour. Slot words come only from `slotLabel` in `src/lib/logic.ts`. For a 9–5 worker the jobs feature is presented as Work (workday/pay) with identical mechanics and maths.

## Jobs, presets and currencies

`AppState.presets` holds user-written lists (`workplaces`, `roles`, `currencies: {code, symbol}[]`, seeded GBP/USD/EUR/JPY) managed in Settings → Presets and normalised on load/import/remote replace (`normalizePresets` in `src/lib/logic.ts`). The job form picks role/workplace from presets with an "Add new…" path that saves back into the presets. A job is part-time (absent `kind` on old saves, shifts scheduled by hand) or full-time: `workdays` (default Mon–Fri) + `slot` (default afternoon) drive `ensureFullTimeShifts`, which auto-creates shifts (`Task.autoJobShift`) over a rolling 28-day window, topped up on load/remote-adopt/import and after job/exception changes. Per-date `Job.exceptions` book annual leave (removes that date's uncompleted auto shift) or a half day (moves it to morning/afternoon, half pay); completed shifts are never touched, and an auto shift never steals another task's slot. Future auto shifts are hidden from request lists. Pay is per-currency: `Job.currency` (absent = JPY), the amount stays in `yenPerShift`/`Task.yen` for save compatibility, the yen balance is `AppState.yen`, other currencies live in `AppState.balances` — never convert or sum across currencies (`formatMoney`, `payBalances`, `creditPay` in logic.ts).

## Pickers

Every choice field uses the shared Persona picker system in `src/components/Pickers.tsx` (`ChipPicker`, `TogglePicker`, `StepperPicker`, `DatePicker`) — slanted chips/cards, gold starburst on the selected option, `aria-pressed`, 44px+ targets. Do not reintroduce native `<select>` dropdowns for choices; pick from existing options (Confidants, spots, open requests) as cards where they exist. Pure picker helpers (`dateQuickOptions`, `takenArcana`, `clampStep`) live in `src/lib/logic.ts` with tests. Submitted values must stay identical to the pre-picker forms.

## Component effects

`src/components/effects.tsx` is the shared Persona-styled effects system (animated icons, comic/sparkle/shuffle text, highlighter, star confetti, click spark, number ticker, odometer, noise/halftone textures, star border, animated list, marquee, blur fade, pixel reveal), adapted from Magic UI (MIT), React Bits and Animate UI (MIT + Commons Clause — keep the licence notices at the top of that file). Plain CSS only: never add Tailwind for these, and Motion is the single animation runtime (no GSAP, no three.js). Gate new animations on `prefers-reduced-motion`, lazy-load canvas/heavy pieces, and keep 44px+ targets. Pure helpers live in `src/components/effects-helpers.ts` with tests. The in-app Phantom Thieves logo (`public/icons/logo.svg`) and SVG favicon are vectorised at build time with Humza's `pngtosvg.js`; keep the PNG icon set for PWA/maskable use.

## Music

Background music lives in `src/lib/music.ts` with controls in Settings → Music. It is off by default and never autoplays: a saved source stays paused until the user presses play or picks a source. The built-in groove is an original four-bar acid-jazz loop generated with WebAudio (lookahead scheduler, per-tab moods: groove / Velvet dreamier / Mementos tenser) sharing the sound engine's AudioContext via `sound.ensureContext()`, with its own master gain under the SFX. No Atlus music, samples or audio files — do not add any. "Your own music" is a user-picked audio file stored in IndexedDB (`take-your-day-music`) on that device only: never upload, sync, export or commit it. Settings (source, volume) persist in localStorage `take-your-day:music`, outside the synced AppState. The master sound toggle (`take-your-day:sound`) silences music too; playback pauses on `visibilitychange` and resumes on return if it was playing. Pure composition/settings helpers and controller tests are in `src/lib/music.test.ts`.

## Themes

Three selectable themes: Persona 5 (default, red/black), Persona 3 (deep
blue, moonlight) and Persona 4 (bright yellow, Midnight Channel), picked in
Settings → Theme and persisted in localStorage `take-your-day:theme` — never
in the synced AppState. The registry is `src/lib/themes.ts`; the App sets
`data-theme` on `<html>` and each non-default theme's token set + overrides
are scoped under `[data-theme="persona-3"]` / `[data-theme="persona-4"]` at
the end of `src/index.css`, so Persona 5 and Persona 3 must stay
pixel-identical when selected. In Persona 4, text on yellow is always
black/near-black and yellow type only sits on black. The built-in music
groove follows the theme (`moodForTab(tab, themeId)` in `src/lib/music.ts`);
the Velvet Room stays the dreamiest. The app icon/favicon/OG stay the
Phantom Thieves logo in every theme; the in-app header mark swaps to an
original crescent in Persona 3 and an original TV screen in Persona 4.

## Seasonal events + midnight eggs

`src/lib/seasonal.ts` maps the local date to seasonal events (Christmas
18–26 Dec, New Year 31 Dec–1 Jan shipped; Valentine's/Halloween defined
with `shipped: false` as shape only) and owns the midnight-egg rules.
Flavour only — never in the synced AppState, no gameplay changes, and
outside a window every theme must look exactly as before (all seasonal
CSS is scoped under `[data-seasonal="…"]`, set/removed by the App).
Decor + egg overlays live in `src/components/Seasonal.tsx` (CSS
animations only, paused while hidden, static under
`prefers-reduced-motion`); confetti palette/fireworks variant switches
in `src/components/effects.tsx`. The Settings toggle persists in
localStorage `take-your-day:seasonal` (default on); egg once-per-night
marks are `take-your-day:egg-<kind>`. Eggs fire only in the first
minute after local midnight, are tap-dismissible, and preview via
`?egg=midnight|darkhour|phantom` (seasonal via
`?season=christmas|new-year`) without marking the night as shown.

## Weekly review + trophies

`src/lib/review.ts` is pure aggregation over AppState (no React/storage);
rendering is `src/components/Review.tsx`, both surfaces in Stats (with
the numbers they summarise), plus a dismissible Sunday prompt on Today
(dismissal in localStorage `take-your-day:sunday-review`). The review
covers the last 7 days vs the previous 7: completions, XP by stat
(same pricing as `xpByDay`), Confidants seen, Calling Cards, shifts and
per-currency earnings (never converted/summed), best day, All-Out
Attacks, fusions. `AppState.moments` records dated celebrations that
history cannot reconstruct (Confidant rank-ups, fusions, Calling Cards
sent, All-Out Attacks, midnight eggs) from this batch onward — older
rank-ups are not invented. Trophies (22, celebration-only, conditions
always visible) persist in synced `AppState.trophies` (id -> ISO date);
absent on pre-trophies saves, which is the silent-backfill signal
(`normalizeTrophies` preserves the absence; do not default it to `{}`).
After backfill, newly earned trophies celebrate once in App (toast +
confetti + fanfare). Rest days pause chains, never reset them.

## Calling Card export + sound packs

`src/lib/calling-card.ts` renders a Calling Card target to a 1080×1350
PNG on a canvas in the active theme (original drawn marks only — P5
starburst, P3 crescent, P4 TV screen; never Atlus art in exports) and
hands it to the Web Share API with a file where supported, else a
download. Generated on-device, never uploaded. Pure layout/text
helpers (`wrapCardTitle`, `cardStatusLine`, `cardFileName`) are tested
in `src/lib/calling-card.test.ts`; drawing/share failures return a
result the App toasts honestly (`cancelled` = share sheet dismissed,
no toast). Share buttons live on target cards in Mementos and in the
cleared-target celebration.

Sound packs live in `src/lib/sound.ts`: the eight motifs are pure data
(`baseSoundEvents` = the Persona 5 reference, which must stay exactly
as it is) and Persona 3 / Persona 4 are pure voicing transforms
(`voiceEvents`: pitch/time/duration/gain/attack scaling, wave remap,
P3 echo taps, every sound still under a second). The choice (Auto =
follow theme, the default, or a fixed pack) persists in localStorage
`take-your-day:sound-pack`, never in the synced AppState; the App syncs
the theme into the engine (`sound.setThemeId`) so Auto follows it, and
Settings → Sound has the picker plus per-pack preview taps
(`playSound(name, delay, packOverride)`). The master sound toggle
(`take-your-day:sound`) mutes previews too. No audio files, ever.

## Version

The app is **v1.0.0** (the planned 0.1.0 step was skipped at the owner's call); semver from here (patch for fixes, minor for features). Keep `version` in `package.json` (and the lockfile root entries — `npm version <x> --no-git-tag-version` does both) and `APP_VERSION` in `src/lib/themes.ts` in sync; the footer and Settings → What's new / About show "Take Your Day vX · <active theme> theme" via `versionLabel` in `src/lib/release.ts`. `GET /api/health` reads that same `package.json` version; do not hardcode a second string in the Worker.

## What's new celebration

`src/lib/release.ts` owns the headline feature list and the once-per-device flag (`take-your-day:whats-new-seen`, localStorage only, never synced). When `APP_VERSION` moves past the seen version, the App shows a one-time celebration overlay (confetti + fanfare + feature list, Escape/button dismisses and records the version). Brand-new users never see it — finishing onboarding records the current version as seen. The same list renders permanently in Settings → What's new / About. On a version bump, refresh `WHATS_NEW_FEATURES` and add a `CHANGELOG.md` entry.

## Rules for agents

Cursor project rules in [`.cursor/rules/`](.cursor/rules/) are the working agreement for this repo. Read them before changing product behaviour. [`docs/PRODUCT.md`](docs/PRODUCT.md) summarises the product as this tree describes it. The full plan file is not checked in.

## What is already wired

- `GET /api/health`, `GET /api/state`, `PUT /api/state` keep the same JSON shape the frontend already uses. Reminder routes are separate and documented under **Reminders**.
- `/api/state` requires a Better Auth session. The row key is `session.user.id`. The legacy placeholder `00000000-0000-0000-0000-000000000001` is not a session id. Do not add a second auth system.
- The API reads `c.env.DATABASE_URL` only. It does not read `process.env`. On Workers the secret is the binding.
- With no binding, the API uses the in-memory stub and health reports `database: "local-memory-stub"`. Local `npm run dev:api` works without Neon.
- Health runs `select 1` when a binding is set. Success reports `database: "neon"`. A failed ping returns HTTP 503 and does not report neon.
- `tasks`, `confidants`, `day_logs`, and the later tables are in the schema. The API does not write them. The whole `AppState` JSON lives in `user_state.state`.
- Migrations are tracked in `schema_migrations`. See **Migrations** below. The normalized SQL is not required for `/api/health`.
- The frontend sync logic in `src/lib/store.ts` uses `GET /api/health` and sends `credentials: 'include'`. A production build with `VITE_API_URL` unset or empty calls same-origin `/api`. A non-empty `VITE_API_URL` is an absolute origin. Vite dev with the variable unset stays local-only. Signed in and pushing shows "Synced". Health failed shows "Local mode — not synced". Signed out shows "Local only, not saved to an account" and does not PUT.
- `public/sw.js` does not cache `/api/*`. Keep it that way. The manifest stays installable (`display: standalone`).
- Caching rules (white-screen fix, Dec 2026). `public/_headers` sets `no-cache` on `/`, `/index.html`, `/sw.js` and `/manifest.webmanifest`, and `public, max-age=31536000, immutable` on `/assets/*`. `/assets/*` goes through the Worker (`run_worker_first`) so a missing hashed file is a real 404, never index.html with 200. The service worker (`CACHE` = `take-your-day-v2`) fetches navigations network-first, serves `/assets/*` cache-first, and never stores an HTML answer for a script or style. Bump `CACHE` whenever those rules change; activate deletes every other cache. Workers Logs is on (`[observability]`).

## Secrets and variables

| Name | Where it lives | Notes |
|---|---|---|
| `DATABASE_URL` | GitHub Actions secret, and Worker secret of the same name | Neon connection string. Never in git, never in a wrangler var, never echoed. The Migrate workflow and `npm run db:migrate` use this secret or the local env. |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret | Also the local shell if you are not using `wrangler login`. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret, and gitignored `.env.deploy` for local deploys | Passed into Wrangler at deploy time. Do not put it in `wrangler.worker.toml`. |
| `VITE_API_URL` | Optional. `.env` or `.env.deploy` for a local build. Not required by the Deploy workflow. | Public origin, no path, no trailing slash. Empty means same-origin `/api` in a production build, and local-only in Vite dev. |
| `BETTER_AUTH_SECRET` | GitHub Actions secret, then Worker secret | `openssl rand -base64 32`. Never invent or commit a value. Required. |
| `RESEND_API_KEY` | GitHub Actions secret, then Worker secret | Resend API key. Sending domain `humza.website` is already verified. Required. |
| `OWNER_EMAIL` | GitHub Actions secret, then Worker secret | The mailbox that should receive the legacy `user_state` row on first sign-in. Required. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | GitHub Actions secrets, then Worker secrets | Optional, and only together. Redirect URI `https://take-your-day.humza.website/api/auth/callback/google`. |
| `AUTH_EMAIL_FROM` | Worker var in `wrangler.worker.toml` | Default `Take Your Day <reminders@humza.website>`. Public. |
| `BETTER_AUTH_URL` | Worker var in `wrangler.worker.toml` | `https://take-your-day.humza.website`. Public. Local `.dev.vars` may set `http://127.0.0.1:8787`. |

Workers Scripts Edit and Account read cover `wrangler deploy`. Attaching the custom domain also needs zone read for `humza.website` and Workers custom-domain edit (`PUT /accounts/{account_id}/workers/domains`). If that call fails, the workflow prints the API error and continues. It does not deploy Pages.

Copy `.env.example` to `.env` for local `DATABASE_URL` / `VITE_API_URL`. Copy `.env.deploy.example` to `.env.deploy` for `CLOUDFLARE_ACCOUNT_ID` and optional `VITE_API_URL`. Both files are gitignored. For `npm run dev:api` against Neon, put `DATABASE_URL` in gitignored `.dev.vars` so Wrangler injects the binding. `.env` alone does not become the Worker binding.

Optional Worker var `CORS_ORIGIN`: comma-separated extra browser origins. Already allowed: `https://take-your-day.pages.dev` and its subdomains, `https://take-your-day.humza.website`, `https://take-your-day-api.humzab.workers.dev`, and localhost. Do not reflect an arbitrary `Origin`. Do not put the custom domain in the toml.

## Deploy

Do not deploy from a cloud agent unless the user explicitly asks. The GitHub workflow is dispatch-only, so a push or merge to `main` does not deploy.

Live app and API: https://take-your-day.humza.website (same-origin `/api`). workers.dev fallback: https://take-your-day-api.humzab.workers.dev. The Pages project is deleted. `pages.dev` stays on the CORS list so an old tab is not a hard error.

1. Confirm `DATABASE_URL`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, and `OWNER_EMAIL` exist. Google is optional and must be both secrets or neither.
2. Actions → **Deploy** → **Run workflow** on the branch to ship. `attach_domain` defaults to true. From the CLI: `gh workflow run deploy.yml --ref <branch>`. To skip the domain: `gh workflow run deploy.yml --ref <branch> -f attach_domain=false`.
3. The workflow builds the frontend with `VITE_API_URL` empty, checks the required secrets, then pushes `DATABASE_URL`, `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, and `OWNER_EMAIL` with `wrangler secret put` on stdin, then deploys the Worker (`wrangler-action@v3`, config `wrangler.worker.toml`, assets in `dist/`). Google secrets are set only when both are present. If neither is set, the job deletes any previous Google bindings. A missing required secret stops the job before that deploy.
4. The attach step looks up zone `humza.website` and PUTs the hostname onto `take-your-day-api`. Failure is a `::warning::` with the API error body. The job still smoke-checks workers.dev.
5. Smoke checks (`scripts/smoke-worker.mjs`) require `/api/health` to report `ok: true` and `database: "neon"`, HTML from `/` and `/mementos`, 200 from `/manifest.webmanifest` and `/sw.js`, and unauthenticated `GET` and `PUT /api/state` to return 401. The script does not write state. The custom domain is checked only when attach reported success, and only if the host resolves.

Local equivalents, once `.env.deploy` exists and the token is in the environment or `wrangler login`:

```bash
printf '%s' "$DATABASE_URL" | npx wrangler secret put DATABASE_URL -c wrangler.worker.toml
npm run deploy:web   # build only. Empty VITE_API_URL means same-origin /api
npm run deploy:api   # wrangler deploy -c wrangler.worker.toml
npm run deploy       # build, then Worker
```

`deploy:web` does not deploy Pages. The shell environment wins over `.env.deploy`. Local deploy does not attach the custom domain.

## Migrations

Add `server/src/db/migrations/0006_short_name.sql` (next number, lowercase words, `.sql`). `0004_auth.sql` and `0005_reminders.sql` already exist. Files run in filename order. Don't edit one that `schema_migrations` already records.

`npm run db:migrate` creates `schema_migrations` (`filename` primary key, `applied_at`) and applies only files that are not recorded. Each file and its insert run in one transaction. Logs are `applied <file>` or `skipped <file>`. It never prints `DATABASE_URL`.

`0001_init.sql` is already on the live database and is safe to run again (`IF NOT EXISTS`). The first tracked run records it, then applies `0002_v1.sql` and `0003_later.sql`, which only add columns and tables with `IF NOT EXISTS`. `0004_auth.sql` adds Better Auth tables the same way. `0005_reminders.sql` adds `notification_settings`, `item_reminders`, and `sent_reminders` the same way. Migrate picks new files up by filename. Do not rewrite `migrate.yml`.

## Auth

Sign-in is Better Auth (`server/src/auth.ts`) on the Worker. Email magic link goes out through Resend (`server/src/email.ts`). Google is on only when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. There are no passwords. Session expiry stays at the library default (7 days, refresh after 1 day). Cookies are httpOnly, Secure on https, SameSite=Lax, first-party on the Worker origin.

A person gets an account by opening the app and requesting a magic link, or by Google when that is configured. The first successful sign-in creates the `"user"` row.

**`user.id`:** table `"user"`, column `id`, PostgreSQL `text` primary key. Better Auth generates that string. It is not a uuid. `user_state.user_id` stores the same text. There is no foreign key from `user_state` to `"user"`, so the legacy row can exist before any account. `notification_settings.user_id`, `item_reminders.user_id`, and `sent_reminders.user_id` are that same `text` id and reference `"user"(id)`.

**Legacy row:** `user_state.user_id = 00000000-0000-0000-0000-000000000001` is Humza's pre-auth data. Nobody can read it through `/api/state` until it is claimed. On sign-in, if the session email matches `OWNER_EMAIL` (trim, lowercase) and that user has no `user_state` row yet, one `UPDATE` moves the legacy row to the new `user.id`. A later sign-in does not move it again. A different email never receives it. If that user already has a row, the legacy row stays unreadable.

Google redirect URI, when `BETTER_AUTH_URL` is the custom domain: `https://take-your-day.humza.website/api/auth/callback/google`. JavaScript origin: `https://take-your-day.humza.website`. Resend from-address must be on `humza.website`.

## Reminders (API contract for Turtwig)

Picker UI: per-item Off / Morning of / Night before `ChipPicker` on task cards (Today/Mementos, not auto job shifts) and deadline cards (Calendar), plus Settings → Reminders (master switch, address, timezone, send times, test send). Client code: `src/lib/reminders.ts` (pure helpers + honest status labels) and the reminder calls in `src/lib/store.ts`. The UI pushes state before a reminder PUT/test (the routes validate the item against server state), loads choices/settings when a session appears, and never shows a reminder as active when it cannot send (signed out, master switch off, no effective timezone, no due day, done, or past). Call these routes with the session cookie (`credentials: 'include'`). Every authenticated route uses `session.user.id` only. A body or query user id is ignored. Responses are JSON unless the unsubscribe link says otherwise.

**Live status (checked 2026-12-11):** this contract is live on https://take-your-day.humza.website. PR #20 was merged into `main` (`6ccb694`), Deploy run [48732316210](https://github.com/Hum2a/take-your-day/actions/runs/48732316210) shipped that commit at 06:57 UTC, and the Worker's cron `*/15 * * * *` is registered in Cloudflare. Migration `0005_reminders.sql` had not been run after the merge; Migrate run [48738976400](https://github.com/Hum2a/take-your-day/actions/runs/48738976400) applied it at 07:45 UTC, so `notification_settings`, `item_reminders` and `sent_reminders` now exist. Before that run, requests without a session got `401` from these routes even though the tables were missing, so a `401` alone does not show the migration ran. Signed-in checks with a test account matched the examples below. Send from `Take Your Day <reminders@humza.website>`; the `humza.website` domain is verified in Resend with sending enabled.

All routes are same-origin `/api` on the Worker and need the session cookie, except the two unsubscribe routes. Without a session the authenticated routes return `401` `{ "error": "unauthorized" }`.

`emailEnabled` defaults to **false**. Each item defaults to `off` when it has no `item_reminders` row. Both have to be on before the cron sends. Defaulting the master switch to true would email the user as soon as they opted in the first item. The default false is the consent for the mailbox. Items stay off for existing saves.

The choice is **not** a field on `Task` or `Deadline`. `PUT /api/state` replaces the JSON blob and must not be required to round-trip reminder settings. Titles, stats, Confidants, Calling Card targets, and due dates are read from that user's `user_state.state` when a reminder is sent.

### Due day

- **Deadline:** `deadline.date` when it matches `YYYY-MM-DD`. Otherwise the item has no due day.
- **Task:** the earliest key in `state.days` that is on or after the user's local today and whose `slots` values include the task id. That slot day wins over `task.date`, because creating a task stamps `task.date` with that day while Tomorrow's planner only writes a future slot. If the task is in no slot, `task.date` is the due day. If it has slot days and all of them are before today, there is no due day (`task.date` is not used). A task with `done: true` is not emailed.

`morning-of` sends when the user's local date is the due day and the local time is at or after `morningTime` (default `08:00`). It does not send on a later local date. `night-before` sends when the local date is the day before the due day and the local time is at or after `eveningTime` (default `20:00`). It does not send once the due day has started. One email per item per kind per due day.

Timezone is the saved IANA name. The client should send `Intl.DateTimeFormat().resolvedOptions().timeZone` on the first settings save. If it was never saved, the cron uses `Europe/London` only when the account email matches `OWNER_EMAIL`. Every other user is skipped until they save a timezone. The list endpoint uses that same effective zone, or UTC if there is no effective zone, only to choose which slot day is "today or later".

### `GET /api/notification-settings`

`401` `{ "error": "unauthorized" }` with no session.

```json
{
  "emailEnabled": false,
  "email": null,
  "accountEmail": "you@example.com",
  "timezone": null,
  "effectiveTimezone": null,
  "morningTime": "08:00",
  "eveningTime": "20:00"
}
```

`email: null` means send to `accountEmail`. `timezone: null` means the user has not saved one. `effectiveTimezone` is the zone the cron will use: the saved `timezone` when it is set, otherwise `Europe/London` for the owner, otherwise null.

### `PUT /api/notification-settings`

Partial JSON. Omitted fields stay as they are. `email: null` or `""` clears the override. `timezone: null` or `""` clears the saved zone.

```json
{
  "emailEnabled": true,
  "email": null,
  "timezone": "America/New_York",
  "morningTime": "08:00",
  "eveningTime": "20:00"
}
```

`200` is the same shape as GET. `400` `{ "error": "invalid notification settings" }` for a bad email, a timezone `Intl` does not accept, or a time that is not `HH:MM` (00:00–23:59). `503` `{ "error": "database unreachable" }`.

### `GET /api/reminders`

Every task and deadline in the signed-in user's state. No session: `401`.

```json
{
  "items": [
    {
      "kind": "task",
      "id": "task-id",
      "title": "Read 20 pages",
      "dueDate": "2026-12-12",
      "reminder": "off",
      "done": false
    },
    {
      "kind": "deadline",
      "id": "deadline-id",
      "title": "Exam",
      "dueDate": "2026-12-20",
      "reminder": "night-before",
      "done": false
    }
  ]
}
```

`reminder` is `off`, `morning-of`, or `night-before`. `dueDate` is null when the due-day rules above find nothing.

### `PUT /api/reminders/:kind/:id`

`kind` is `task` or `deadline`. `id` is that item's id in the signed-in user's state. Another user's id, or an id this user does not have, is `404` `{ "error": "item not found" }`. It does not read or change the other user's row.

```json
{ "reminder": "morning-of" }
```

`200`:

```json
{ "kind": "task", "id": "task-id", "reminder": "morning-of" }
```

`400` `{ "error": "invalid reminder" }` when `kind` or `reminder` is not one of the values above.

### `POST /api/reminders/test`

Sends one reminder email to the signed-in account address (`accountEmail`). A saved notification `email` override is ignored here, and a `to` field in the body is ignored, so this route cannot mail a third party. The cron still uses the override when it is set. The item must belong to that user. `emailEnabled` is not required, so the copy can be checked before the master switch is on. This does not insert `sent_reminders`, so the real cron can still send that item later. Rate limit: one accepted send per user per 60 seconds (`last_test_at` on `notification_settings`).

```json
{ "kind": "task", "id": "task-id" }
```

`200` `{ "ok": true }`. `400` `{ "error": "invalid reminder" }` when `kind` or `id` is missing or not one of the values above. `400` `{ "error": "invalid notification settings" }` when the account email is not a usable address. `404` `{ "error": "item not found" }`. `429` `{ "error": "try again in a minute" }`. `503` `{ "error": "email is not configured" }` when `RESEND_API_KEY` or `BETTER_AUTH_SECRET` is missing — the handler returns before any send. `503` `{ "error": "database unreachable" }` when the state or settings read fails. `502` `{ "error": "email failed" }`.

The message says `You asked to be reminded about …`, names the day, and says what it is for (stat labels, `Confidant` plus the person's name, `Calling Card` plus the target title, or `Deadline` plus the deadline note). It links to the app origin (`BETTER_AUTH_URL`) and links to a confirmation page that can turn that one reminder off. A test send's subject starts with `Test reminder:`. This route does not require `emailEnabled` or an opted-in item. The cron does.

### `GET /api/reminders/unsubscribe?token=`

No session. HTML, not JSON. `200` shows a confirmation page and does not change the reminder. Mail scanners that only follow the link leave the item as it was. `400` for a bad token. `503` when `BETTER_AUTH_SECRET` is missing.

### `POST /api/reminders/unsubscribe`

No session. The confirmation page posts `application/x-www-form-urlencoded` with `token`. `200` sets that one item's reminder to `off` and says so. `400` for a bad token. `503` when `BETTER_AUTH_SECRET` is missing or the database write fails.

The token is `base64url(JSON { "u", "k", "i" })` + `.` + `base64url(HMAC-SHA256(BETTER_AUTH_SECRET, that string))`. `u` is the user id, `k` is `task` or `deadline`, `i` is the item id. It cannot turn a reminder on, and it cannot change a second item. Do not log the token.

### Cron

`wrangler.worker.toml` has `crons = ["*/15 * * * *"]` on `take-your-day-api`. The `scheduled` handler calls `runScheduledReminders`. If `RESEND_API_KEY` or `BETTER_AUTH_SECRET` is missing it logs `{ "reminder": "skipped", "reason": "email not configured" }` and does not call Resend. Otherwise it loads users with `email_enabled` and a non-off item reminder, one `user_state.state` per user. Due dates live in that JSON, so the window filter runs after the load. The 8-user cap applies only to users who already have a reminder inside the send window. A user with nothing to send does not take a slot. Each tick starts at most 12 sends, taken round-robin across those users so one person does not use the whole budget. Anyone left stays eligible on a later quarter-hour while their send window is still open. Past that window the item is missed and is not sent. The 15-minute slot changes who is first. The caps are a budget for the Workers Free cron (10 ms of CPU, 50 subrequests; network waits are not CPU). They have not been measured on an isolate. `sent_reminders` reads for the tick are limited to due dates within two days of the UTC date. For each due item in that batch:

1. `INSERT` into `sent_reminders` with status `claimed` and `ON CONFLICT (user_id, item_kind, item_id, reminder_kind, due_date) DO NOTHING RETURNING user_id`.
2. Send only when the insert returned a row.
3. Set status to `sent` or `failed`. A `failed` row is not retried, so a Resend timeout cannot send a second copy on the next quarter-hour. One item's failure does not stop the others.

Logs are ids and `sent`, `failed`, `skipped`, or `error`. They do not include the email address, the body, or any secret.

`POST /api/reminders/test` and the cron both use `server/src/email.ts` (`sendResendEmail`) and `AUTH_EMAIL_FROM` (`Take Your Day <reminders@humza.website>`). Deploy already runs `wrangler secret put RESEND_API_KEY`. No new secret.

GitHub: Actions → **Migrate** → **Run workflow** (dispatch-only, concurrency group `db-migrate`, Node 22, `DATABASE_URL` secret). Locally: `npm run db:migrate` with `DATABASE_URL` in the environment or gitignored `.env`. Do not run it against a database you were not given. `npm run db:push` is still the drizzle-kit schema push.

## Checks

```bash
npm ci
npm run typecheck   # app project plus server/tsconfig.json
npm run build
npm run test        # XP maths, API stub, API neon (db layer mocked), reminders, PWA shell
npm run test:e2e    # Playwright smoke (e2e/): build + wrangler dev, in-memory API stub, no secrets
```

Node 22+ is enough. Do not force-push or rebase published branches.
