import { describe, expect, it } from 'vitest'
import {
  DEFAULT_THEME_ID,
  loadThemeId,
  normalizeThemeId,
  PLANNED_THEMES,
  saveThemeId,
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
  THEMES,
  themeForId,
  type ThemeStorageLike,
} from './themes'

function fakeStorage(initial: Record<string, string> = {}): ThemeStorageLike & {
  data: Map<string, string>
} {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
  }
}

describe('theme registry', () => {
  it('ships Persona 5 (default) and Persona 3, with Persona 4 only planned', () => {
    expect(DEFAULT_THEME_ID).toBe('persona-5')
    expect(THEME_OPTIONS.map((t) => t.id)).toEqual(['persona-5', 'persona-3'])
    expect(THEMES['persona-5'].label).toBe('Persona 5 theme')
    expect(THEMES['persona-3'].label).toBe('Persona 3 theme')
    expect(THEMES['persona-3'].pickerLabel).toContain('deep blue')
    expect(PLANNED_THEMES.map((t) => t.id)).toEqual(['persona-4'])
  })

  it('gives each theme its own celebration colours', () => {
    expect(themeForId('persona-5').confettiColors).toContain('#e60012')
    expect(themeForId('persona-3').confettiColors).toContain('#38bdf8')
    expect(themeForId('persona-3').highlighterColor).toBe('#38bdf8')
  })
})

describe('theme persistence', () => {
  it('defaults to Persona 5 and normalises anything unrecognised', () => {
    expect(normalizeThemeId(null)).toBe('persona-5')
    expect(normalizeThemeId('persona-4')).toBe('persona-5')
    expect(normalizeThemeId(42)).toBe('persona-5')
    expect(normalizeThemeId('persona-3')).toBe('persona-3')
    expect(loadThemeId(fakeStorage())).toBe('persona-5')
    expect(loadThemeId(fakeStorage({ [THEME_STORAGE_KEY]: 'nonsense' }))).toBe('persona-5')
  })

  it('round-trips through its own storage key, outside AppState', () => {
    const storage = fakeStorage()
    saveThemeId('persona-3', storage)
    expect(loadThemeId(storage)).toBe('persona-3')
    expect([...storage.data.keys()]).toEqual([THEME_STORAGE_KEY])
  })
})
