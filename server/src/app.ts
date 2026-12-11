// Hono API for Take Your Day. Runs on Cloudflare Workers.
//
// DATABASE_URL is a Worker secret on `c.env` (wrangler secret put). It is not
// read from process.env. With no binding, the in-memory stub is used so
// `wrangler dev` still works. /api/state requires a Better Auth session and
// reads only that user's row. /api/health stays public.

import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { eq, sql } from 'drizzle-orm'
import type { AppState } from '../../src/lib/types.ts'
import * as auth from './auth.ts'
import { AuthStoreError, authPublicConfig, handleAuth, resetAuthForTests, type AuthBindings, type SessionUser } from './auth.ts'
import { FIXED_USER_ID } from './claim.ts'
import { getDb } from './db.ts'
import { userState } from './db/schema.ts'
import {
  handleGetSettings,
  handleListReminders,
  handlePutReminder,
  handlePutSettings,
  handleTestReminder,
  handleUnsubscribeConfirm,
  handleUnsubscribePreview,
} from './reminders.ts'
import { resetReminderMemory } from './reminder-store.ts'
import { readMemoryState, resetMemoryStates, seedLegacyMemoryState, writeMemoryState } from './state-store.ts'
import packageJson from '../../package.json' with { type: 'json' }

/** Same string as `version` in package.json. Bundled into the Worker. */
const API_VERSION = packageJson.version

export type { AuthBindings }
export { FIXED_USER_ID, seedLegacyMemoryState }

type Bindings = AuthBindings

const PAGES_HOST = 'take-your-day.pages.dev'

/**
 * Hosts that may call the API from another origin.
 * Same-origin `/api` on the Worker does not need CORS. pages.dev is kept
 * so an old tab is not rejected; it no longer serves this app.
 */
const EXACT_APP_HOSTS = new Set([
  'take-your-day.humza.website',
  'take-your-day-api.humzab.workers.dev',
])

/** Test hook. Clears the stub and the in-memory auth tables. */
export function resetMemoryState(): void {
  resetMemoryStates()
  resetAuthForTests()
  resetReminderMemory()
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

async function requireUser(request: Request, env: Bindings): Promise<SessionUser | Response> {
  try {
    const user = await auth.getSessionUser(request, env)
    if (!user) return Response.json({ error: 'unauthorized' }, { status: 401 })
    return user
  } catch (error) {
    if (error instanceof AuthStoreError) {
      return Response.json({ error: 'database unreachable' }, { status: 503 })
    }
    throw error
  }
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
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'OPTIONS', 'HEAD'],
    allowHeaders: ['Content-Type'],
    maxAge: 86400,
  }),
)

app.get('/api/health', async (c) => {
  const auth = authPublicConfig(c.env)
  const url = databaseUrl(c.env)
  if (!url) {
    return c.json({
      ok: true,
      service: 'take-your-day',
      database: 'local-memory-stub',
      version: API_VERSION,
      auth,
    })
  }

  try {
    const db = getDb(url)
    await db.execute(sql`select 1`)
    return c.json({
      ok: true,
      service: 'take-your-day',
      database: 'neon',
      version: API_VERSION,
      auth,
    })
  } catch {
    return c.json(
      {
        ok: false,
        service: 'take-your-day',
        database: 'local-memory-stub',
        error: 'database unreachable',
        version: API_VERSION,
        auth,
      },
      503,
    )
  }
})

app.get('/api/auth/config', (c) => c.json(authPublicConfig(c.env)))

app.on(['GET', 'POST'], '/api/auth/*', (c) => handleAuth(c.req.raw, c.env))

app.get('/api/state', async (c) => {
  const user = await requireUser(c.req.raw, c.env)
  if (user instanceof Response) return user

  const url = databaseUrl(c.env)
  if (!url) {
    const state = readMemoryState(user.id)
    if (!state) return c.json({ error: 'no state saved yet' }, 404)
    return c.json(state)
  }

  try {
    const db = getDb(url)
    const rows = await db.select().from(userState).where(eq(userState.userId, user.id)).limit(1)
    const row = rows[0]
    if (!row) return c.json({ error: 'no state saved yet' }, 404)
    return c.json(row.state)
  } catch {
    return c.json({ error: 'database unreachable' }, 503)
  }
})

app.put('/api/state', async (c) => {
  const user = await requireUser(c.req.raw, c.env)
  if (user instanceof Response) return user

  const body = await c.req.json<AppState>().catch(() => null)
  if (invalidState(body) || !body) {
    return c.json({ error: 'invalid state: expected AppState JSON' }, 400)
  }

  const url = databaseUrl(c.env)
  if (!url) {
    writeMemoryState(user.id, body)
    return c.json({ ok: true, savedAt: new Date().toISOString() })
  }

  try {
    const db = getDb(url)
    const savedAt = new Date()
    await db
      .insert(userState)
      .values({
        userId: user.id,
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

app.get('/api/notification-settings', async (c) => {
  const user = await requireUser(c.req.raw, c.env)
  if (user instanceof Response) return user
  return handleGetSettings(c.env, user)
})

app.put('/api/notification-settings', async (c) => {
  const user = await requireUser(c.req.raw, c.env)
  if (user instanceof Response) return user
  const body: unknown = await c.req.json().catch(() => null)
  return handlePutSettings(c.env, user, body)
})

app.get('/api/reminders/unsubscribe', async (c) => {
  return handleUnsubscribePreview(c.env, c.req.query('token') ?? '')
})

app.post('/api/reminders/unsubscribe', async (c) => {
  let token = c.req.query('token') ?? ''
  const type = c.req.header('content-type') ?? ''
  if (type.includes('application/x-www-form-urlencoded') || type.includes('multipart/form-data')) {
    const body = await c.req.parseBody().catch(() => ({} as Record<string, unknown>))
    if (typeof body.token === 'string' && body.token) token = body.token
  }
  return handleUnsubscribeConfirm(c.env, token)
})

app.get('/api/reminders', async (c) => {
  const user = await requireUser(c.req.raw, c.env)
  if (user instanceof Response) return user
  return handleListReminders(c.env, user)
})

app.put('/api/reminders/:kind/:id', async (c) => {
  const user = await requireUser(c.req.raw, c.env)
  if (user instanceof Response) return user
  const body: unknown = await c.req.json().catch(() => null)
  return handlePutReminder(c.env, user, c.req.param('kind'), c.req.param('id'), body)
})

app.post('/api/reminders/test', async (c) => {
  const user = await requireUser(c.req.raw, c.env)
  if (user instanceof Response) return user
  const body: unknown = await c.req.json().catch(() => null)
  return handleTestReminder(c.env, user, body)
})

export default app
