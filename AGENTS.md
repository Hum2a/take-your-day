# Take Your Day — agent notes

Persona-inspired habit tracker. React 19 + Vite PWA on Cloudflare Pages, Hono API on Cloudflare Workers, Neon Postgres via Drizzle. GitHub `main` is the source of truth. Do not invent credentials, account ids, or live URLs. Do not commit secrets. No Atlus assets.

## Rules for agents

Cursor project rules in [`.cursor/rules/`](.cursor/rules/) are the working agreement for this repo. Read them before changing product behaviour. [`docs/PRODUCT.md`](docs/PRODUCT.md) summarises the product as this tree describes it. The full plan file is not checked in.

## What is already wired

- `GET /api/health`, `GET /api/state`, `PUT /api/state` keep the same JSON shape the frontend already uses.
- When the Worker binding `DATABASE_URL` is set, state is one row in `user_state` for the fixed user id `00000000-0000-0000-0000-000000000001`. There is no login. Auth is a later change; do not add it just to deploy.
- The API reads `c.env.DATABASE_URL` only. It does not read `process.env`. On Workers the secret is the binding.
- With no binding, the API uses the in-memory stub and health reports `database: "local-memory-stub"`. Local `npm run dev:api` works without Neon.
- Health runs `select 1` when a binding is set. Success reports `database: "neon"`. A failed ping returns HTTP 503 and does not report neon.
- `tasks`, `confidants`, `day_logs`, and the later tables are in the schema. The API does not write them. The whole `AppState` JSON lives in `user_state.state`.
- Migrations are tracked in `schema_migrations`. See **Migrations** below. The normalized SQL is not required for `/api/health`.
- The frontend sync logic in `src/lib/store.ts` already uses `VITE_API_URL` plus `GET /api/health`. Leave it unless that check breaks. Synced means the health request returned ok.
- `public/sw.js` does not cache `/api/*`. Keep it that way. The manifest stays installable (`display: standalone`).

## Secrets and variables

| Name | Where it lives | Notes |
|---|---|---|
| `DATABASE_URL` | GitHub Actions secret, and Worker secret of the same name | Neon connection string. Never in git, never in a wrangler var, never echoed. The Migrate workflow and `npm run db:migrate` use this secret or the local env. |
| `CLOUDFLARE_API_TOKEN` | GitHub Actions secret | Also the local shell if you are not using `wrangler login`. |
| `CLOUDFLARE_ACCOUNT_ID` | GitHub Actions secret, and gitignored `.env.deploy` for local deploys | Passed into Wrangler at deploy time. Do not put it in `wrangler.toml` or `wrangler.worker.toml`. |
| `VITE_API_URL` | GitHub Actions **variable** (not a secret), and `.env.deploy` for local web deploys | Public Worker origin, no path, no trailing slash. Empty until the first Worker deploy prints a `https://….workers.dev` URL. |

Minimum Cloudflare API token permissions: **Workers Scripts Edit**, **Cloudflare Pages Edit**, **Account read**.

Copy `.env.example` to `.env` for local `DATABASE_URL` / `VITE_API_URL`. Copy `.env.deploy.example` to `.env.deploy` for `CLOUDFLARE_ACCOUNT_ID` and `VITE_API_URL`. Both files are gitignored. For `npm run dev:api` against Neon, put `DATABASE_URL` in gitignored `.dev.vars` so Wrangler injects the binding. `.env` alone does not become the Worker binding.

Optional Worker var `CORS_ORIGIN`: comma-separated extra browser origins (a custom domain). The Pages host `https://take-your-day.pages.dev` (and its subdomains) and localhost are already allowed. Do not hardcode a guessed production URL.

## Deploy

Do not deploy from a cloud agent unless the user explicitly asks. The GitHub workflow is dispatch-only, so a push or merge to `main` does not deploy.

1. Confirm the three repository secrets above exist. Leave `VITE_API_URL` unset for the first run.
2. Actions → **Deploy** → **Run workflow** on `main`.
3. The workflow deploys the Worker (`wrangler-action@v3`, config `wrangler.worker.toml`), pushes `DATABASE_URL` with `wrangler secret put` on stdin, then builds the frontend. If the `VITE_API_URL` variable is empty, the build uses the `workers.dev` URL wrangler printed. Pages deploy is `wrangler pages deploy dist --project-name take-your-day --branch main` (production branch only, no preview).
4. The last step curls `<that origin>/api/health` and fails unless `ok` is true and `database` is `"neon"`.
5. After the first successful run, set the repository variable `VITE_API_URL` to that printed `workers.dev` origin so later deploys stay pinned. Live Pages and Worker URLs are TBD until that first run.

Local equivalents, once `.env.deploy` exists and the token is in the environment or `wrangler login`:

```bash
printf '%s' "$DATABASE_URL" | npx wrangler secret put DATABASE_URL -c wrangler.worker.toml
npm run deploy:api
npm run deploy:web   # needs VITE_API_URL in the environment or .env.deploy
npm run deploy       # API, then web
```

`deploy:web` runs `npm run build` with `VITE_API_URL` set, then the Pages command above. The shell environment wins over `.env.deploy`.

## Migrations

Add `server/src/db/migrations/0004_short_name.sql` (next number, lowercase words, `.sql`). Files run in filename order. Don't edit one that `schema_migrations` already records.

`npm run db:migrate` creates `schema_migrations` (`filename` primary key, `applied_at`) and applies only files that are not recorded. Each file and its insert run in one transaction. Logs are `applied <file>` or `skipped <file>`. It never prints `DATABASE_URL`.

`0001_init.sql` is already on the live database and is safe to run again (`IF NOT EXISTS`). The first tracked run records it, then applies `0002_v1.sql` and `0003_later.sql`, which only add columns and tables with `IF NOT EXISTS`.

GitHub: Actions → **Migrate** → **Run workflow** (dispatch-only, concurrency group `db-migrate`, Node 22, `DATABASE_URL` secret). Locally: `npm run db:migrate` with `DATABASE_URL` in the environment or gitignored `.env`. Do not run it against a database you were not given. `npm run db:push` is still the drizzle-kit schema push.

## Checks

```bash
npm ci
npm run typecheck   # app project plus server/tsconfig.json
npm run build
npm run test        # XP maths, API stub, API neon (db layer mocked), PWA shell
```

Node 22+ is enough. Do not force-push or rebase published branches.
