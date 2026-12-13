import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sw = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8')
const manifest = readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8')

const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8')

function rule(path: string): string {
  const lines = headers.split('\n')
  const at = lines.findIndex((line) => line.trim() === path)
  expect(at, `no _headers rule for ${path}`).toBeGreaterThanOrEqual(0)
  return lines[at + 1]?.trim() ?? ''
}

describe('PWA shell', () => {
  it('never caches an HTML answer for a script, and drops the v1 cache', () => {
    expect(sw).toMatch(/const CACHE = 'take-your-day-v3'/)
    expect(sw).toMatch(/text\\\/html/)
    expect(sw).toMatch(/skipWaiting\(\)/)
    expect(sw).toMatch(/clients\.claim\(\)/)
    expect(sw).toMatch(/keys\.filter\(\(k\) => k !== CACHE\)/)
    // The HTML shell is never served cache-first.
    expect(sw).toMatch(/request\.mode === 'navigate'/)
    // Official art under /p5/ is network-only (not precached or runtime-cached).
    expect(sw).toMatch(/pathname\.startsWith\('\/p5\/'\)/)
  })

  it('revalidates the shell, service worker and manifest, and pins hashed assets', () => {
    expect(rule('/')).toBe('Cache-Control: no-cache')
    expect(rule('/index.html')).toBe('Cache-Control: no-cache')
    expect(rule('/sw.js')).toBe('Cache-Control: no-cache')
    expect(rule('/manifest.webmanifest')).toBe('Cache-Control: no-cache')
    expect(rule('/assets/*')).toBe('Cache-Control: public, max-age=31536000, immutable')
  })

  it('does not cache /api responses', () => {
    expect(sw).toMatch(/if \(url\.pathname\.startsWith\('\/api\/'\)\) return/)
    expect(sw).not.toMatch(/cache\.put\([^)]*\/api\//)
  })

  it('keeps the installable manifest', () => {
    const parsed = JSON.parse(manifest) as { display: string; name: string; start_url: string }
    expect(parsed.name).toBe('Take Your Day')
    expect(parsed.display).toBe('standalone')
    expect(parsed.start_url).toBe('/')
  })
})
