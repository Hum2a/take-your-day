import { describe, expect, it } from 'vitest'
import {
  eggForTheme,
  eggPreviewFromSearch,
  isMidnightWindow,
  loadEggLastShown,
  loadSeasonalEnabled,
  nightKey,
  saveEggShown,
  saveSeasonalEnabled,
  seasonalEventForDate,
  seasonalGreeting,
  seasonPreviewFromSearch,
  shouldShowEgg,
  type SeasonalStorageLike,
} from './seasonal'

function memoryStorage(): SeasonalStorageLike & { map: Map<string, string> } {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  }
}

// Local dates (month is 0-based in the Date constructor).
const d = (month: number, day: number, hour = 12, minute = 0, second = 0) =>
  new Date(2026, month, day, hour, minute, second)

describe('seasonalEventForDate', () => {
  it('covers the Christmas window inclusively, 18–26 Dec', () => {
    expect(seasonalEventForDate(d(11, 17))).toBeNull()
    expect(seasonalEventForDate(d(11, 18))?.id).toBe('christmas')
    expect(seasonalEventForDate(d(11, 25))?.id).toBe('christmas')
    expect(seasonalEventForDate(d(11, 26))?.id).toBe('christmas')
    expect(seasonalEventForDate(d(11, 27))).toBeNull()
  })

  it('covers New Year across the year boundary, 31 Dec–1 Jan', () => {
    expect(seasonalEventForDate(d(11, 30))).toBeNull()
    expect(seasonalEventForDate(d(11, 31))?.id).toBe('new-year')
    expect(seasonalEventForDate(new Date(2027, 0, 1, 12))?.id).toBe('new-year')
    expect(seasonalEventForDate(new Date(2027, 0, 2, 12))).toBeNull()
  })

  it('leaves the rest of the year exactly as it is', () => {
    expect(seasonalEventForDate(d(5, 15))).toBeNull()
    expect(seasonalEventForDate(d(0, 15))).toBeNull()
  })

  it('does not ship the shape-only future events yet', () => {
    expect(seasonalEventForDate(d(1, 14))).toBeNull() // Valentine's
    expect(seasonalEventForDate(d(9, 31))).toBeNull() // Halloween
  })

  it('gives New Year the fireworks confetti variant', () => {
    expect(seasonalEventForDate(d(11, 31))?.fireworks).toBe(true)
    expect(seasonalEventForDate(d(11, 25))?.fireworks).toBe(false)
    expect(seasonalEventForDate(d(11, 25))?.confettiColors.length).toBeGreaterThan(0)
  })
})

describe('seasonalGreeting', () => {
  it('counts down, then says Merry Christmas on the day', () => {
    const christmas = seasonalEventForDate(d(11, 20))
    expect(seasonalGreeting(d(11, 20), christmas)?.sub).toContain('5 sleeps')
    expect(seasonalGreeting(d(11, 24), christmas)?.title).toBe('Christmas Eve')
    expect(seasonalGreeting(d(11, 25), christmas)?.title).toBe('Merry Christmas')
    expect(seasonalGreeting(d(11, 26), christmas)?.title).toBe('Boxing Day')
  })

  it('greets the New Year on both sides of midnight', () => {
    expect(seasonalGreeting(d(11, 31), seasonalEventForDate(d(11, 31)))?.title).toBe("New Year's Eve")
    const jan1 = new Date(2027, 0, 1, 12)
    expect(seasonalGreeting(jan1, seasonalEventForDate(jan1))?.title).toBe('Happy New Year')
  })

  it('is null outside a window', () => {
    expect(seasonalGreeting(d(5, 15), null)).toBeNull()
  })
})

describe('seasonal toggle', () => {
  it('defaults on and persists off', () => {
    const storage = memoryStorage()
    expect(loadSeasonalEnabled(storage)).toBe(true)
    saveSeasonalEnabled(false, storage)
    expect(loadSeasonalEnabled(storage)).toBe(false)
    saveSeasonalEnabled(true, storage)
    expect(loadSeasonalEnabled(storage)).toBe(true)
  })
})

describe('midnight eggs', () => {
  it('maps each theme to its egg', () => {
    expect(eggForTheme('persona-4')).toBe('midnight')
    expect(eggForTheme('persona-3')).toBe('darkhour')
    expect(eggForTheme('persona-5')).toBe('phantom')
  })

  it('only fires in the first minute after midnight', () => {
    expect(isMidnightWindow(d(11, 11, 0, 0, 0))).toBe(true)
    expect(isMidnightWindow(d(11, 11, 0, 0, 59))).toBe(true)
    expect(isMidnightWindow(d(11, 11, 0, 1, 0))).toBe(false)
    expect(isMidnightWindow(d(11, 11, 23, 59, 59))).toBe(false)
    expect(isMidnightWindow(d(11, 11, 12, 0, 0))).toBe(false)
  })

  it('never repeats within the same night, but fires the next', () => {
    const tonight = d(11, 12, 0, 0, 30)
    expect(shouldShowEgg(tonight, null)).toBe(true)
    expect(shouldShowEgg(tonight, nightKey(tonight))).toBe(false)
    expect(shouldShowEgg(tonight, '2026-12-11')).toBe(true)
    expect(shouldShowEgg(d(11, 12, 0, 2, 0), null)).toBe(false)
  })

  it('remembers the shown night per egg kind', () => {
    const storage = memoryStorage()
    const tonight = d(11, 12, 0, 0, 30)
    expect(loadEggLastShown('midnight', storage)).toBeNull()
    saveEggShown('midnight', tonight, storage)
    expect(loadEggLastShown('midnight', storage)).toBe('2026-12-12')
    expect(loadEggLastShown('darkhour', storage)).toBeNull()
    expect(shouldShowEgg(tonight, loadEggLastShown('midnight', storage))).toBe(false)
  })

  it('parses preview params and ignores anything else', () => {
    expect(eggPreviewFromSearch('?egg=midnight')).toBe('midnight')
    expect(eggPreviewFromSearch('?egg=darkhour')).toBe('darkhour')
    expect(eggPreviewFromSearch('?egg=phantom')).toBe('phantom')
    expect(eggPreviewFromSearch('?egg=nope')).toBeNull()
    expect(eggPreviewFromSearch('')).toBeNull()
    expect(seasonPreviewFromSearch('?season=christmas')?.id).toBe('christmas')
    expect(seasonPreviewFromSearch('?season=new-year')?.id).toBe('new-year')
    expect(seasonPreviewFromSearch('?season=halloween')).toBeNull()
  })
})
