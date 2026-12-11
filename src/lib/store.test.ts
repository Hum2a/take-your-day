import { describe, expect, it } from 'vitest'
import { resolveApiBase } from './store'

describe('resolveApiBase', () => {
  it('uses a non-empty VITE_API_URL and strips a trailing slash', () => {
    expect(resolveApiBase('https://take-your-day-api.humzab.workers.dev/', true)).toBe(
      'https://take-your-day-api.humzab.workers.dev',
    )
    expect(resolveApiBase('https://take-your-day-api.humzab.workers.dev', false)).toBe(
      'https://take-your-day-api.humzab.workers.dev',
    )
  })

  it('uses same-origin /api in a production build when the variable is unset', () => {
    expect(resolveApiBase(undefined, true)).toBe('')
    expect(resolveApiBase('   ', true)).toBe('')
  })

  it('stays local-only in dev when the variable is unset', () => {
    expect(resolveApiBase(undefined, false)).toBeUndefined()
    expect(resolveApiBase('', false)).toBeUndefined()
  })
})
