import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyState, type AppState } from '../../src/lib/types.ts'

vi.mock('./db.ts', () => ({
  getDb: vi.fn(),
}))

import { getDb } from './db.ts'
import app, { FIXED_USER_ID, resetMemoryState } from './app.ts'

const BINDING_URL = 'postgres://binding-user:binding-pass@binding-host/db'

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

  it('returns 404 until state is saved, then round-trips AppState', async () => {
    const missing = await app.request('/api/state')
    expect(missing.status).toBe(404)

    const state = sampleState()
    const put = await app.request('/api/state', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(state),
    })
    expect(put.status).toBe(200)
    await expect(put.json()).resolves.toMatchObject({ ok: true })

    const got = await app.request('/api/state')
    expect(got.status).toBe(200)
    await expect(got.json()).resolves.toEqual(state)
    expect(getDb).not.toHaveBeenCalled()
  })

  it('rejects a body that is not AppState', async () => {
    const res = await app.request('/api/state', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tasks: 'nope' }),
    })
    expect(res.status).toBe(400)
    const missing = await app.request('/api/state')
    expect(missing.status).toBe(404)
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

  it('reads and upserts user_state for the fixed user id', async () => {
    const db = installDb()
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
    expect(db.values).toHaveBeenCalledWith(expect.objectContaining({ userId: FIXED_USER_ID, state }))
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

  it('returns 503 when a state query fails instead of using memory', async () => {
    installDb({ failSelect: true })
    const res = await app.request('/api/state', {}, { DATABASE_URL: BINDING_URL })
    expect(res.status).toBe(503)
    const memory = await app.request('/api/state')
    expect(memory.status).toBe(404)
  })

  it('rejects invalid JSON before writing', async () => {
    const db = installDb()
    const res = await app.request(
      '/api/state',
      { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{' },
      { DATABASE_URL: BINDING_URL },
    )
    expect(res.status).toBe(400)
    expect(db.insert).not.toHaveBeenCalled()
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
    expect(res.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('content-type')
  })
})
