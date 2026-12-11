// Sync + import tests. checkApi/pushToApi with no VITE_API_URL set are
// deterministic (they return local/false without touching the network);
// validateImport is pure and fully covered here.
import { describe, expect, it } from 'vitest'
import { checkApi, hasUserData, normalizeState, pushToApi, resolveApiBase, sameState, validateImport } from './store'
import { emptyState } from './types'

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

  it('treats a fresh local save as empty', () => {
    expect(hasUserData(emptyState())).toBe(false)
    expect(hasUserData({ ...emptyState(), yen: 1 })).toBe(true)
    expect(hasUserData({ ...emptyState(), xp: { ...emptyState().xp, guts: -1 } })).toBe(true)
    expect(hasUserData({ ...emptyState(), locations: [...(emptyState().locations ?? []), { id: 'loc-mine', name: 'Studio', icon: '✦', blurb: '' }] })).toBe(true)
    const flipped = { ...emptyState(), yen: 4 }
    const reordered = Object.fromEntries(Object.keys(flipped).reverse().map((key) => [key, flipped[key as keyof typeof flipped]]))
    expect(sameState(flipped, reordered as typeof flipped)).toBe(true)
    expect(sameState(flipped, { ...emptyState(), yen: 5 })).toBe(false)
  })

  it('stays local-only in dev when the variable is unset', () => {
    expect(resolveApiBase(undefined, false)).toBeUndefined()
    expect(resolveApiBase('', false)).toBeUndefined()
  })
})

describe('store: sync without an API configured', () => {
  it('checkApi reports local and pushToApi returns false', async () => {
    expect(await checkApi()).toBe('local')
    expect(await pushToApi(emptyState())).toBe(false)
  })
})

describe('store: validateImport', () => {
  it('accepts a full state and merges it over emptyState', () => {
    const s = emptyState()
    s.tasks = [{ id: 't1', title: 'Run', stats: ['guts'], difficulty: 'normal', done: false }]
    const out = validateImport(JSON.parse(JSON.stringify(s)))
    expect(out).not.toBeNull()
    expect(out?.tasks).toHaveLength(1)
    expect(out?.locations?.map((l) => l.name)).toContain('Gym')
  })

  it('accepts an old export missing later-tier fields', () => {
    const out = validateImport({
      tasks: [],
      confidants: [],
      xp: { knowledge: 0, guts: 0, charm: 0, kindness: 0, proficiency: 0 },
      days: {},
    })
    expect(out).not.toBeNull()
    expect(out?.jobs).toEqual([])
    expect(out?.deadlines).toEqual([])
  })

  it('rejects null, arrays, and shapes missing tasks/confidants/xp', () => {
    expect(validateImport(null)).toBeNull()
    expect(validateImport([])).toBeNull()
    expect(validateImport('nope')).toBeNull()
    expect(validateImport({})).toBeNull()
    expect(validateImport({ tasks: [], confidants: [] })).toBeNull()
    expect(validateImport({ tasks: [], confidants: [], xp: { knowledge: 'lots' } })).toBeNull()
  })

  it('rejects tasks or confidants without ids', () => {
    const base = {
      tasks: [],
      confidants: [],
      xp: { knowledge: 0, guts: 0, charm: 0, kindness: 0, proficiency: 0 },
    }
    expect(validateImport({ ...base, tasks: [{ title: 'No id' }] })).toBeNull()
    expect(validateImport({ ...base, confidants: [{ name: 'No id' }] })).toBeNull()
  })
})


describe('store: adult-life settings', () => {
  it('normalises life stage and workdays from old or malformed saves', () => {
    const out = normalizeState({ ...emptyState(), lifeStage: 'nine-to-five', workdays: [5, 1, 1, 99] })
    expect(out.lifeStage).toBe('nine-to-five')
    expect(out.workdays).toEqual([1, 5])
    const bad = normalizeState({ ...emptyState(), lifeStage: 'retired' as never, workdays: 'weekdays' as never })
    expect(bad.lifeStage).toBeUndefined()
    expect(bad.workdays).toEqual([1, 2, 3, 4, 5])
  })

  it('counts a chosen life stage or custom workdays as user data', () => {
    expect(hasUserData({ ...emptyState(), lifeStage: 'nine-to-five' })).toBe(true)
    expect(hasUserData({ ...emptyState(), workdays: [1, 2, 3, 4] })).toBe(true)
  })
})
