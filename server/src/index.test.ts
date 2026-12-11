import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyState, type AppState } from '../../src/lib/types.ts'

vi.mock('./db.ts', () => ({
  getDb: vi.fn(),
}))

import { claimLegacyDb } from './claim.ts'
import { getDb } from './db.ts'
import * as auth from './auth.ts'
import app, { FIXED_USER_ID, resetMemoryState, seedLegacyMemoryState } from './app.ts'

const BINDING_URL = 'postgres://binding-user:binding-pass@binding-host/db'
const AUTH_ENV = {
  BETTER_AUTH_SECRET: 'test-better-auth-secret-32chars-ok',
  BETTER_AUTH_URL: 'http://localhost:8787',
  RESEND_API_KEY: 'test-resend-key',
  AUTH_EMAIL_FROM: 'Take Your Day <reminders@humza.website>',
  OWNER_EMAIL: 'owner@example.com',
}
const ORIGIN = 'http://localhost:8787'

function cookieHeader(res: Response): string {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  return list.map((cookie) => cookie.split(';')[0] ?? '').filter(Boolean).join('; ')
}

async function signIn(email: string, env: Record<string, string> = AUTH_ENV): Promise<string> {
  const sent: string[] = []
  const realFetch = globalThis.fetch.bind(globalThis)
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (target.startsWith('https://api.resend.com/')) {
      sent.push(typeof init?.body === 'string' ? init.body : '')
      return new Response(JSON.stringify({ id: 'email_test' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return realFetch(input, init)
  })
  try {
    const post = await app.request(
      `${ORIGIN}/api/auth/sign-in/magic-link`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ email, callbackURL: '/' }),
      },
      env,
    )
    expect(post.status, await post.clone().text()).toBe(200)
    const link = sent.join('\n').match(/https?:\/\/[^\s"<\\]+/)?.[0]
    expect(link).toBeTruthy()
    const verifyUrl = new URL(link ?? ORIGIN)
    const verify = await app.request(
      `${ORIGIN}${verifyUrl.pathname}${verifyUrl.search}`,
      { method: 'GET', redirect: 'manual' },
      env,
    )
    const cookie = cookieHeader(verify)
    expect(cookie.length, `verify status ${verify.status}`).toBeGreaterThan(0)
    return cookie
  } finally {
    spy.mockRestore()
  }
}

function sampleState(createdAt = '2026-01-01T00:00:00.000Z'): AppState {
  return { ...emptyState(), createdAt }
}

function installDb(options?: { failExecute?: boolean; failSelect?: boolean }) {
  let stored: AppState | null = null
  const execute = vi.fn(async () => {
    if (options?.failExecute) throw new Error('connect failed')
    return [{ '?column?': 1 }]
  })
  const limit = vi.fn(async () => {
    if (options?.failSelect) throw new Error('select failed')
    return stored ? [{ state: stored, userId: FIXED_USER_ID }] : []
  })
  const where = vi.fn(() => ({ limit }))
  const from = vi.fn(() => ({ where }))
  const select = vi.fn(() => ({ from }))
  const onConflictDoUpdate = vi.fn(async () => undefined)
  const values = vi.fn((vals: { state: AppState; userId: string }) => {
    stored = vals.state
    return { onConflictDoUpdate }
  })
  const insert = vi.fn(() => ({ values }))
  vi.mocked(getDb).mockReturnValue({ execute, select, insert } as never)
  return { execute, select, insert, values, onConflictDoUpdate }
}

beforeEach(() => {
  resetMemoryState()
  vi.mocked(getDb).mockReset()
  // Present on purpose: the Worker must ignore process.env and use the binding.
  process.env.DATABASE_URL = 'postgres://process-env-should-be-ignored/db'
})

afterEach(() => {
  delete process.env.DATABASE_URL
})

describe('stub path (no DATABASE_URL binding)', () => {
  it('reports the in-memory stub and does not touch the database', async () => {
    const res = await app.request('/api/health')
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      service: 'take-your-day',
      database: 'local-memory-stub',
    })
    expect(getDb).not.toHaveBeenCalled()
  })

  it('treats a blank binding as no database', async () => {
    const res = await app.request('/api/health', {}, { DATABASE_URL: '   ' })
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toMatchObject({ database: 'local-memory-stub' })
    expect(getDb).not.toHaveBeenCalled()
  })

  it('returns 401 for state routes with no session', async () => {
    const missing = await app.request('/api/state', {}, AUTH_ENV)
    expect(missing.status).toBe(401)
    const put = await app.request(
      '/api/state',
      { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sampleState()) },
      AUTH_ENV,
    )
    expect(put.status).toBe(401)
    expect(getDb).not.toHaveBeenCalled()
  })

  it('returns 404 until state is saved, then round-trips AppState for that user', async () => {
    const cookie = await signIn('a@example.com')
    const headers = { cookie }
    const missing = await app.request('/api/state', { headers }, AUTH_ENV)
    expect(missing.status).toBe(404)

    const state = sampleState()
    const put = await app.request(
      '/api/state',
      { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(state) },
      AUTH_ENV,
    )
    expect(put.status).toBe(200)
    await expect(put.json()).resolves.toMatchObject({ ok: true })

    const got = await app.request('/api/state', { headers }, AUTH_ENV)
    expect(got.status).toBe(200)
    await expect(got.json()).resolves.toEqual(state)
    expect(getDb).not.toHaveBeenCalled()
  })

  it('rejects a body that is not AppState', async () => {
    const cookie = await signIn('a@example.com')
    const res = await app.request(
      '/api/state',
      {
        method: 'PUT',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ tasks: 'nope' }),
      },
      AUTH_ENV,
    )
    expect(res.status).toBe(400)
    const missing = await app.request('/api/state', { headers: { cookie } }, AUTH_ENV)
    expect(missing.status).toBe(404)
  })
})

describe('per-user state', () => {
  it('does not let user A read or overwrite user B', async () => {
    const cookieA = await signIn('a@example.com')
    const cookieB = await signIn('b@example.com')
    const stateA = sampleState('2026-02-01T00:00:00.000Z')
    const stateB = sampleState('2026-03-01T00:00:00.000Z')
    const putA = await app.request(
      '/api/state',
      {
        method: 'PUT',
        headers: { cookie: cookieA, 'content-type': 'application/json' },
        body: JSON.stringify({ ...stateA, yen: 11 }),
      },
      AUTH_ENV,
    )
    expect(putA.status).toBe(200)
    const putB = await app.request(
      '/api/state',
      {
        method: 'PUT',
        headers: { cookie: cookieB, 'content-type': 'application/json' },
        body: JSON.stringify({ ...stateB, yen: 22 }),
      },
      AUTH_ENV,
    )
    expect(putB.status).toBe(200)

    const gotA = await app.request('/api/state', { headers: { cookie: cookieA } }, AUTH_ENV)
    const gotB = await app.request('/api/state', { headers: { cookie: cookieB } }, AUTH_ENV)
    await expect(gotA.json()).resolves.toMatchObject({ yen: 11 })
    await expect(gotB.json()).resolves.toMatchObject({ yen: 22 })
  })

  it('claims the legacy row only for OWNER_EMAIL and only once', async () => {
    const legacy = { ...sampleState('2020-01-01T00:00:00.000Z'), yen: 77 }
    seedLegacyMemoryState(legacy)

    const other = await signIn('someone@example.com')
    const otherGet = await app.request('/api/state', { headers: { cookie: other } }, AUTH_ENV)
    expect(otherGet.status).toBe(404)
    const stillLegacy = await app.request('/api/state', { headers: { cookie: other } }, AUTH_ENV)
    expect(stillLegacy.status).toBe(404)

    const owner = await signIn('Owner@Example.com')
    const claimed = await app.request('/api/state', { headers: { cookie: owner } }, AUTH_ENV)
    expect(claimed.status).toBe(200)
    await expect(claimed.json()).resolves.toMatchObject({ yen: 77 })

    await app.request(
      '/api/state',
      {
        method: 'PUT',
        headers: { cookie: owner, 'content-type': 'application/json' },
        body: JSON.stringify({ ...legacy, yen: 3 }),
      },
      AUTH_ENV,
    )
    seedLegacyMemoryState({ ...legacy, yen: 99 })
    const ownerAgain = await signIn('owner@example.com')
    const after = await app.request('/api/state', { headers: { cookie: ownerAgain } }, AUTH_ENV)
    await expect(after.json()).resolves.toMatchObject({ yen: 3 })

    const late = await signIn('late@example.com')
    const lateGet = await app.request('/api/state', { headers: { cookie: late } }, AUTH_ENV)
    expect(lateGet.status).toBe(404)
  })
})

describe('neon path (DATABASE_URL binding)', () => {
  it('pings the database and reports neon', async () => {
    const db = installDb()
    const res = await app.request('/api/health', {}, { DATABASE_URL: BINDING_URL })
    expect(res.status).toBe(200)
    await expect(res.json()).resolves.toMatchObject({
      ok: true,
      database: 'neon',
      service: 'take-your-day',
    })
    expect(getDb).toHaveBeenCalledTimes(1)
    expect(getDb).toHaveBeenCalledWith(BINDING_URL)
    expect(db.execute).toHaveBeenCalledTimes(1)
  })

  it('does not report neon when the ping fails', async () => {
    installDb({ failExecute: true })
    const res = await app.request('/api/health', {}, { DATABASE_URL: BINDING_URL })
    expect(res.status).toBe(503)
    await expect(res.json()).resolves.toMatchObject({
      ok: false,
      database: 'local-memory-stub',
      error: 'database unreachable',
    })
  })

  it('reads and upserts user_state for the session user id', async () => {
    const db = installDb()
    vi.spyOn(auth, 'getSessionUser').mockResolvedValue({ id: 'user-a', email: 'a@example.com', name: 'A' })
    const env = { DATABASE_URL: BINDING_URL }
    const missing = await app.request('/api/state', {}, env)
    expect(missing.status).toBe(404)

    const state = sampleState()
    const put = await app.request(
      '/api/state',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(state),
      },
      env,
    )
    expect(put.status).toBe(200)
    expect(db.values).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-a', state }))
    expect(db.values).not.toHaveBeenCalledWith(expect.objectContaining({ userId: FIXED_USER_ID }))
    expect(db.onConflictDoUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        set: expect.objectContaining({ state }),
      }),
    )

    const got = await app.request('/api/state', {}, env)
    expect(got.status).toBe(200)
    await expect(got.json()).resolves.toEqual(state)
    expect(getDb).toHaveBeenCalledWith(BINDING_URL)
    expect(process.env.DATABASE_URL).not.toBe(BINDING_URL)
  })

  it('returns 401 on the neon path when there is no session', async () => {
    const db = installDb()
    vi.spyOn(auth, 'getSessionUser').mockResolvedValue(null)
    const res = await app.request('/api/state', { method: 'PUT', body: '{}' }, { DATABASE_URL: BINDING_URL })
    expect(res.status).toBe(401)
    expect(db.insert).not.toHaveBeenCalled()
  })

  it('returns 503 when a state query fails instead of using memory', async () => {
    installDb({ failSelect: true })
    vi.spyOn(auth, 'getSessionUser').mockResolvedValue({ id: 'user-a', email: 'a@example.com', name: 'A' })
    const res = await app.request('/api/state', {}, { DATABASE_URL: BINDING_URL })
    expect(res.status).toBe(503)
    const memory = await app.request('/api/state')
    expect(memory.status).toBe(404)
  })

  it('rejects invalid JSON before writing', async () => {
    const db = installDb()
    vi.spyOn(auth, 'getSessionUser').mockResolvedValue({ id: 'user-a', email: 'a@example.com', name: 'A' })
    const res = await app.request(
      '/api/state',
      { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{' },
      { DATABASE_URL: BINDING_URL },
    )
    expect(res.status).toBe(400)
    expect(db.insert).not.toHaveBeenCalled()
  })
})

describe('legacy claim SQL', () => {
  it('names the legacy id and the new user id', async () => {
    const execute = vi.fn(async () => [])
    vi.mocked(getDb).mockReturnValue({ execute } as never)
    await claimLegacyDb(BINDING_URL, 'user-new')
    expect(getDb).toHaveBeenCalledWith(BINDING_URL)
    const text = JSON.stringify(execute.mock.calls.at(0)?.at(0))
    expect(text).toContain(FIXED_USER_ID)
    expect(text).toContain('user-new')
  })
})

describe('auth config', () => {
  it('reports Google only when both client values are set', async () => {
    const off = await app.request('/api/auth/config', {}, AUTH_ENV)
    expect(off.status).toBe(200)
    await expect(off.json()).resolves.toEqual({ magicLink: true, google: false })

    const on = await app.request('/api/auth/config', {}, {
      ...AUTH_ENV,
      GOOGLE_CLIENT_ID: 'google-client',
      GOOGLE_CLIENT_SECRET: 'google-secret',
    })
    await expect(on.json()).resolves.toEqual({ magicLink: true, google: true })
  })

  it('does not start auth without a secret', async () => {
    const res = await app.request('/api/auth/sign-in/magic-link', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN },
      body: JSON.stringify({ email: 'a@example.com', callbackURL: '/' }),
    })
    expect(res.status).toBe(503)
  })
})

describe('CORS', () => {
  it('allows the Pages origin and local dev', async () => {
    const pages = await app.request('/api/health', {
      headers: { Origin: 'https://take-your-day.pages.dev' },
    })
    expect(pages.headers.get('access-control-allow-origin')).toBe('https://take-your-day.pages.dev')

    const branch = await app.request('/api/health', {
      headers: { Origin: 'https://main.take-your-day.pages.dev' },
    })
    expect(branch.headers.get('access-control-allow-origin')).toBe('https://main.take-your-day.pages.dev')

    const local = await app.request('/api/health', {
      headers: { Origin: 'http://localhost:5173' },
    })
    expect(local.headers.get('access-control-allow-origin')).toBe('http://localhost:5173')
    expect(local.headers.get('access-control-allow-credentials')).toBe('true')
  })

  it('allows the Worker host and the custom domain', async () => {
    const worker = await app.request('/api/health', {
      headers: { Origin: 'https://take-your-day-api.humzab.workers.dev' },
    })
    expect(worker.headers.get('access-control-allow-origin')).toBe(
      'https://take-your-day-api.humzab.workers.dev',
    )

    const custom = await app.request('/api/health', {
      headers: { Origin: 'https://take-your-day.humza.website' },
    })
    expect(custom.headers.get('access-control-allow-origin')).toBe('https://take-your-day.humza.website')
  })

  it('rejects lookalike hosts and non-https app origins', async () => {
    const lookalike = await app.request('/api/health', {
      headers: { Origin: 'https://take-your-day.humza.website.evil.com' },
    })
    expect(lookalike.headers.get('access-control-allow-origin')).toBeNull()

    const httpCustom = await app.request('/api/health', {
      headers: { Origin: 'http://take-your-day.humza.website' },
    })
    expect(httpCustom.headers.get('access-control-allow-origin')).toBeNull()

    const otherWorker = await app.request('/api/health', {
      headers: { Origin: 'https://other.humzab.workers.dev' },
    })
    expect(otherWorker.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('allows an extra origin from the CORS_ORIGIN binding', async () => {
    const res = await app.request(
      '/api/health',
      { headers: { Origin: 'https://day.example.com' } },
      { CORS_ORIGIN: 'https://day.example.com, https://other.example' },
    )
    expect(res.headers.get('access-control-allow-origin')).toBe('https://day.example.com')
  })

  it('does not reflect an unknown origin', async () => {
    const res = await app.request('/api/health', {
      headers: { Origin: 'https://evil.example' },
    })
    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('answers a Pages preflight', async () => {
    const res = await app.request('/api/state', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://take-your-day.pages.dev',
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'content-type',
      },
    })
    expect(res.status).toBe(204)
    expect(res.headers.get('access-control-allow-origin')).toBe('https://take-your-day.pages.dev')
    expect(res.headers.get('access-control-allow-methods')).toContain('PUT')
    expect(res.headers.get('access-control-allow-methods')).toContain('POST')
    expect(res.headers.get('access-control-allow-credentials')).toBe('true')
    expect(res.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('content-type')
  })
})
