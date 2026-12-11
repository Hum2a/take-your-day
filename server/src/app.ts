// Hono API for Take Your Day. Runs on Cloudflare Workers.
//
// DATABASE_URL is a Worker secret on `c.env` (wrangler secret put). It is not
// read from process.env: on Workers the secret is the env binding, and a
// local process.env value must not silently point tests or a misconfigured
// Worker at a database. With no binding, the in-memory stub is used so
// `wrangler dev` still works. Auth is a later step — the MVP is one fixed user.

import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { eq, sql } from 'drizzle-orm'
import type { AppState } from '../../src/lib/types.ts'
import { getDb } from './db.ts'
import { userState } from './db/schema.ts'

type Bindings = {
  /** Neon connection string. Worker secret. Never committed. */
  DATABASE_URL?: string
  /** Optional comma-separated extra browser origins (custom domain). */
  CORS_ORIGIN?: string
}

/** Single-user MVP. Replace with a real user id when auth exists. */
export const FIXED_USER_ID = '00000000-0000-0000-0000-000000000001'

const PAGES_HOST = 'take-your-day.pages.dev'

/**
 * Hosts that serve this app and may call the API on another origin.
 * Same-origin `/api` does not need CORS. These stay allowed so a build
 * whose VITE_API_URL is still the workers.dev URL works from the custom
 * domain, from workers.dev, and from the existing Pages host.
 */
const EXACT_APP_HOSTS = new Set([
  'take-your-day.humza.website',
  'take-your-day-api.humzab.workers.dev',
])

let memoryState: AppState | null = null

/** Test hook. The stub keeps one row in the isolate, same as a Worker. */
export function resetMemoryState(): void {
  memoryState = null
}

function databaseUrl(env: Bindings | undefined): string | undefined {
  const raw = env?.DATABASE_URL
  if (typeof raw !== 'string') return undefined
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

function isLocalDevOrigin(origin: string): boolean {
  try {
    const url = new URL(origin)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
    return url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  } catch {
    return false
  }
}

function isAppOrigin(origin: string): boolean {
  try {
    const url = new URL(origin)
    if (url.protocol !== 'https:') return false
    if (url.username || url.password) return false
    if (EXACT_APP_HOSTS.has(url.hostname)) return true
    return url.hostname === PAGES_HOST || url.hostname.endsWith(`.${PAGES_HOST}`)
  } catch {
    return false
  }
}

export function isAllowedOrigin(origin: string, extra: string | undefined): boolean {
  if (!origin) return false
  if (isLocalDevOrigin(origin) || isAppOrigin(origin)) return true
  if (!extra) return false
  const allowed = extra.split(',').map((item) => item.trim()).filter(Boolean)
  return allowed.includes(origin)
}

function invalidState(body: AppState | null): boolean {
  return !body || !Array.isArray(body.tasks) || !Array.isArray(body.confidants)
}

const app = new Hono<{ Bindings: Bindings }>()

app.use(
  '/*',
  cors({
    origin: (origin, c) => {
      if (!origin) return null
      const extra = (c.env as Bindings | undefined)?.CORS_ORIGIN
      return isAllowedOrigin(origin, extra) ? origin : null
    },
    allowMethods: ['GET', 'PUT', 'OPTIONS', 'HEAD'],
    allowHeaders: ['Content-Type'],
    maxAge: 86400,
  }),
)

app.get('/api/health', async (c) => {
  const url = databaseUrl(c.env)
  if (!url) {
    return c.json({
      ok: true,
      service: 'take-your-day',
      database: 'local-memory-stub',
      version: '0.1.0-mvp',
    })
  }

  try {
    const db = getDb(url)
    await db.execute(sql`select 1`)
    return c.json({
      ok: true,
      service: 'take-your-day',
      database: 'neon',
      version: '0.1.0-mvp',
    })
  } catch {
    // A configured but unreachable database must not look healthy.
    return c.json(
      {
        ok: false,
        service: 'take-your-day',
        database: 'local-memory-stub',
        error: 'database unreachable',
        version: '0.1.0-mvp',
      },
      503,
    )
  }
})

app.get('/api/state', async (c) => {
  const url = databaseUrl(c.env)
  if (!url) {
    if (!memoryState) return c.json({ error: 'no state saved yet' }, 404)
    return c.json(memoryState)
  }

  try {
    const db = getDb(url)
    const rows = await db.select().from(userState).where(eq(userState.userId, FIXED_USER_ID)).limit(1)
    const row = rows[0]
    if (!row) return c.json({ error: 'no state saved yet' }, 404)
    return c.json(row.state)
  } catch {
    return c.json({ error: 'database unreachable' }, 503)
  }
})

app.put('/api/state', async (c) => {
  const body = await c.req.json<AppState>().catch(() => null)
  if (invalidState(body) || !body) {
    return c.json({ error: 'invalid state: expected AppState JSON' }, 400)
  }

  const url = databaseUrl(c.env)
  if (!url) {
    memoryState = body
    return c.json({ ok: true, savedAt: new Date().toISOString() })
  }

  try {
    const db = getDb(url)
    const savedAt = new Date()
    await db
      .insert(userState)
      .values({
        userId: FIXED_USER_ID,
        state: body,
        updatedAt: savedAt,
      })
      .onConflictDoUpdate({
        target: userState.userId,
        set: {
          state: body,
          updatedAt: savedAt,
        },
      })
    return c.json({ ok: true, savedAt: savedAt.toISOString() })
  } catch {
    return c.json({ error: 'database unreachable' }, 503)
  }
})

export default app
