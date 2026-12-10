import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const sw = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8')
const manifest = readFileSync(new URL('../../public/manifest.webmanifest', import.meta.url), 'utf8')

describe('PWA shell', () => {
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
