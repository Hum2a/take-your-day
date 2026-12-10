// Hono API for Take Your Day — designed to run on Cloudflare Workers.
// STUBBED BY DESIGN: there is no Neon database connected in this checkout
// (no DATABASE_URL exists), so the API stores state in memory per Worker
// isolate and says so in /api/health. Once a Neon DATABASE_URL is supplied
// (see README.md), swap the in-memory store for the Drizzle code in
// server/src/db.ts — the routes, shapes and AppState JSON stay the same.
// The frontend treats this API as optional: if it is unreachable, the app
// works fully on localStorage and shows "Local mode".

import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { AppState } from '../../src/lib/types.ts'

type Bindings = {
  DATABASE_URL?: string
}

const app = new Hono<{ Bindings: Bindings }>()

app.use('/*', cors())

// In-memory fallback store. One user's state, keyed by a fixed id — the MVP
// has no accounts (see plan). Replace with Drizzle + Neon, not with a
// second ad-hoc store, when DATABASE_URL is configured.
let memoryState: AppState | null = null

app.get('/api/health', (c) => {
  const configured = Boolean(c.env.DATABASE_URL)
  return c.json({
    ok: true,
    service: 'take-your-day',
    // Honest about the stub: "local" means no database is wired up yet.
    database: configured ? 'neon' : 'local-memory-stub',
    version: '0.1.0-mvp',
  })
})

app.get('/api/state', (c) => {
  if (!memoryState) return c.json({ error: 'no state saved yet' }, 404)
  return c.json(memoryState)
})

app.put('/api/state', async (c) => {
  const body = await c.req.json<AppState>().catch(() => null)
  if (!body || !Array.isArray(body.tasks) || !Array.isArray(body.confidants)) {
    return c.json({ error: 'invalid state: expected AppState JSON' }, 400)
  }
  memoryState = body
  return c.json({ ok: true, savedAt: new Date().toISOString() })
})

export default app
