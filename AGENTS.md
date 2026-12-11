# Take Your Day — agent notes

Persona-inspired habit tracker. React 19 + Vite PWA and the Hono API run as one Cloudflare Worker (`take-your-day-api`), Neon Postgres via Drizzle. GitHub `main` is the source of truth. Do not invent credentials, account ids, or live URLs. Do not commit secrets. No Atlus assets in the UI — the one exception is the app icon / favicon / OG image, which use the real Phantom Thieves logo at the owner's explicit request for this personal project (see `src/lib/themes.ts`). Do not deploy, and do not delete the Pages project, unless the user asks.

## Version

The app is v0.0.1 while it is still being built; it becomes v0.1.0 once the decided feature set is complete, then semver (patch for fixes, minor for features). Keep `version` in `package.json` and `APP_VERSION` in `src/lib/themes.ts` in sync; the footer shows "Take Your Day vX · Persona 5 theme". Do not touch the Worker's `/api/health` version string — that is infra.

## Rules for agents

Cursor project rules in [`.cursor/rules/`](.cursor/rules/) are the working agreement for this repo. Read them before changing product behaviour. [`docs/PRODUCT.md`](docs/PRODUCT.md) summarises the product as this tree describes it. The full plan file is not checked in.

## What is already wired

- `GET /api/health`, `GET /api/state`, `PUT /api/state` keep the same JSON shape the frontend already uses.
- `/api/state` requires a Better Auth session. The row key is `session.user.id`. The legacy placeholder `00000000-0000-0000-0000-000000000001` is not a session id. Do not add a second auth system.
- The API reads `c.env.DATABASE_URL` only. It does not read `process.env`. On Workers the secret is the binding.
- With no binding, the API uses the in-memory stub and health reports `database: "local-memory-stub"`. Local `npm run dev:api` works without Neon.
- Health runs `select 1` when a binding is set. Success reports `database: "neon"`. A failed ping returns HTTP 503 and does not report neon.
- `tasks`, `confidants`, `day_logs`, and the later tables are in the schema. The API does not write them. The whole `AppState` JSON lives in `user_state.state`.
- Migrations are tracked in `schema_migrations`. See **Migrations** below. The normalized SQL is not required for `/api/health`.
- The frontend sync logic in `src/lib/store.ts` uses `GET /api/health` and sends `credentials: 'include'`. A production build with `VITE_API_URL` unset or empty calls same-origin `/api`. A non-empty `VITE_API_URL` is an absolute origin. Vite dev with the variable unset stays local-only. Signed in and pushing shows "Synced". Health failed shows "Local mode — not synced". Signed out shows "Local only, not saved to an account" and does not PUT.
- `public/sw.js` does not cache `/api/*`. Keep it that way. The manifest stays installable (`display: standalone`).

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

Add `server/src/db/migrations/0005_short_name.sql` (next number, lowercase words, `.sql`). `0004_auth.sql` already exists. Files run in filename order. Don't edit one that `schema_migrations` already records.

`npm run db:migrate` creates `schema_migrations` (`filename` primary key, `applied_at`) and applies only files that are not recorded. Each file and its insert run in one transaction. Logs are `applied <file>` or `skipped <file>`. It never prints `DATABASE_URL`.

`0001_init.sql` is already on the live database and is safe to run again (`IF NOT EXISTS`). The first tracked run records it, then applies `0002_v1.sql` and `0003_later.sql`, which only add columns and tables with `IF NOT EXISTS`. `0004_auth.sql` adds Better Auth tables the same way. Migrate picks it up by filename. Do not rewrite `migrate.yml`.

## Auth

Sign-in is Better Auth (`server/src/auth.ts`) on the Worker. Email magic link goes out through Resend (`server/src/email.ts`). Google is on only when both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set. There are no passwords. Session expiry stays at the library default (7 days, refresh after 1 day). Cookies are httpOnly, Secure on https, SameSite=Lax, first-party on the Worker origin.

A person gets an account by opening the app and requesting a magic link, or by Google when that is configured. The first successful sign-in creates the `"user"` row.

**`user.id` for a later reminders PR:** table `"user"`, column `id`, PostgreSQL `text` primary key. Better Auth generates that string. It is not a uuid. `user_state.user_id` stores the same text. There is no foreign key from `user_state` to `"user"`, so the legacy row can exist before any account. A later `notification_settings.user_id` should be `text` referencing `"user"(id)`.

**Legacy row:** `user_state.user_id = 00000000-0000-0000-0000-000000000001` is Humza's pre-auth data. Nobody can read it through `/api/state` until it is claimed. On sign-in, if the session email matches `OWNER_EMAIL` (trim, lowercase) and that user has no `user_state` row yet, one `UPDATE` moves the legacy row to the new `user.id`. A later sign-in does not move it again. A different email never receives it. If that user already has a row, the legacy row stays unreadable.

Google redirect URI, when `BETTER_AUTH_URL` is the custom domain: `https://take-your-day.humza.website/api/auth/callback/google`. JavaScript origin: `https://take-your-day.humza.website`. Resend from-address must be on `humza.website`.

GitHub: Actions → **Migrate** → **Run workflow** (dispatch-only, concurrency group `db-migrate`, Node 22, `DATABASE_URL` secret). Locally: `npm run db:migrate` with `DATABASE_URL` in the environment or gitignored `.env`. Do not run it against a database you were not given. `npm run db:push` is still the drizzle-kit schema push.

## Checks

```bash
npm ci
npm run typecheck   # app project plus server/tsconfig.json
npm run build
npm run test        # XP maths, API stub, API neon (db layer mocked), PWA shell
```

Node 22+ is enough. Do not force-push or rebase published branches.
