import { describe, expect, it } from 'vitest'
import worker from './index.ts'
import { serveAsset } from './assets.ts'

const html = () => new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } })
const js = () => new Response('export{}', { status: 200, headers: { 'content-type': 'text/javascript' } })
const req = (path: string) => new Request(`https://example.test${path}`)

describe('serveAsset', () => {
  it('turns the SPA fallback under /assets/ into a real 404', async () => {
    const res = await serveAsset(req('/assets/index-GONE.js'), { fetch: async () => html() })
    expect(res.status).toBe(404)
    expect(res.headers.get('content-type')).not.toMatch(/html/)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('passes a real file through untouched', async () => {
    const res = await serveAsset(req('/assets/index-OK.js'), { fetch: async () => js() })
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/javascript')
  })

  it('is a 404 when there is no assets binding', async () => {
    const res = await serveAsset(req('/assets/x.js'), undefined)
    expect(res.status).toBe(404)
  })
})

describe('Worker entry', () => {
  it('routes /assets/* to the asset guard, not to Hono', async () => {
    const res = await worker.fetch(req('/assets/index-GONE.js'), { ASSETS: { fetch: async () => html() } }, {
      waitUntil() {},
      passThroughOnException() {},
    } as never)
    expect(res.status).toBe(404)
  })
})
