// Themes + app version.
//
// Three selectable themes ship today:
// - **Persona 5 theme** — red/black slanted panels, halftone, starbursts,
//   comic wipes. This is the default, so existing users see no change.
// - **Persona 3 theme** — deep midnight navy, ice-cyan accents, moon
//   motifs, clean straight lines and calmer transitions/celebrations.
// - **Persona 4 theme** — bright sunny yellow with black and white,
//   retro TV frames, scanline static and forecast-crawl touches.
//
// The active theme id persists in localStorage (never in the synced
// AppState blob) and is applied as `data-theme` on <html>, so the token
// sets in `src/index.css` scope per theme. A future theme is a new entry
// in this registry plus its own token set, not a rewrite of the app.
//
// Styling note: the themes are Persona-*inspired* original work. The app
// icon and OG image use the real Phantom Thieves logo (an Atlus asset) at
// Humza's explicit request for this personal project — see the logo PR.

export type ThemeId = 'persona-5' | 'persona-3' | 'persona-4'

export interface Theme {
  id: ThemeId
  /** Short label shown in the app, e.g. "Persona 5 theme". */
  label: string
  /** Picker card title, e.g. "Persona 5 — red/black, Phantom Thieves". */
  pickerLabel: string
  /** One-line description for the theme picker. */
  blurb: string
  /** Browser chrome colour while this theme is active. */
  chromeColor: string
  /** Celebration star-confetti colours for this theme. */
  confettiColors: string[]
  /** Rough-notation stroke colour (completed tasks, circled today). */
  highlighterColor: string
}

export const THEMES: Record<ThemeId, Theme> = {
  'persona-5': {
    id: 'persona-5',
    label: 'Persona 5 theme',
    pickerLabel: 'Persona 5 — red/black, Phantom Thieves',
    blurb: 'Red and black, slanted panels, halftone and starbursts.',
    chromeColor: '#0d0d0f',
    confettiColors: ['#e60012', '#111111', '#ffffff', '#ffd400'],
    highlighterColor: '#e60012',
  },
  'persona-3': {
    id: 'persona-3',
    label: 'Persona 3 theme',
    pickerLabel: 'Persona 3 — deep blue, moonlight',
    blurb: 'Midnight navy, ice-cyan accents, moon motifs and calm straight lines.',
    chromeColor: '#071426',
    confettiColors: ['#38bdf8', '#e0f2fe', '#ffffff', '#94a3b8'],
    highlighterColor: '#38bdf8',
  },
  'persona-4': {
    id: 'persona-4',
    label: 'Persona 4 theme',
    pickerLabel: 'Persona 4 — bright yellow, Midnight Channel',
    blurb: 'Sunny yellow, black and white, retro TV frames and forecast crawls.',
    chromeColor: '#ffd60a',
    confettiColors: ['#ffd60a', '#ffffff', '#141414', '#ff8500'],
    // Black stroke: a yellow highlighter would vanish on the yellow skin.
    highlighterColor: '#141414',
  },
}

/** Theme options in picker order. */
export const THEME_OPTIONS: Theme[] = [THEMES['persona-5'], THEMES['persona-3'], THEMES['persona-4']]

/** The default theme: existing users see no change until they pick one. */
export const DEFAULT_THEME_ID: ThemeId = 'persona-5'

/** @deprecated Kept for compatibility; the active theme is user-selected
 *  now — read it with `loadThemeId()` / `themeForId()`. */
export const CURRENT_THEME_ID: ThemeId = DEFAULT_THEME_ID

/** @deprecated See CURRENT_THEME_ID. */
export const CURRENT_THEME: Theme = THEMES[DEFAULT_THEME_ID]

/**
 * Themes planned but not selectable yet — shown in Settings so the plan
 * is visible. Empty now that Persona 4 has shipped; the Settings line
 * hides itself while this is empty.
 */
export const PLANNED_THEMES: { id: string; label: string; blurb: string }[] = []

export const THEME_STORAGE_KEY = 'take-your-day:theme'

export interface ThemeStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Validate a persisted / foreign theme id; anything unknown is the default. */
export function normalizeThemeId(input: unknown): ThemeId {
  return input === 'persona-3' || input === 'persona-4' || input === 'persona-5'
    ? input
    : DEFAULT_THEME_ID
}

export function themeForId(id: ThemeId): Theme {
  return THEMES[id]
}

function defaultStorage(): ThemeStorageLike | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // Private mode / no DOM.
  }
  return null
}

const memoryStorage = new Map<string, string>()

function storageOrMemory(explicit?: ThemeStorageLike | null): ThemeStorageLike {
  return (
    explicit ??
    defaultStorage() ?? {
      getItem: (k: string) => memoryStorage.get(k) ?? null,
      setItem: (k: string, v: string) => void memoryStorage.set(k, v),
    }
  )
}

/** The saved theme, or Persona 5 when nothing (valid) is saved. */
export function loadThemeId(storage?: ThemeStorageLike | null): ThemeId {
  try {
    return normalizeThemeId(storageOrMemory(storage).getItem(THEME_STORAGE_KEY))
  } catch {
    return DEFAULT_THEME_ID
  }
}

export function saveThemeId(id: ThemeId, storage?: ThemeStorageLike | null): void {
  try {
    storageOrMemory(storage).setItem(THEME_STORAGE_KEY, normalizeThemeId(id))
  } catch {
    // The in-memory choice still applies for this session.
  }
}

/** App version. Keep in sync with `version` in package.json.
 *  v1.0.0: the decided feature set is complete and then some — the
 *  planned 0.1.0 step was skipped at the owner's call. Semver from
 *  here (patch for fixes, minor for features). The Worker's
 *  /api/health version string is separate infra and is not this
 *  number. The one-time what's-new celebration lives in
 *  src/lib/release.ts; full history in CHANGELOG.md. */
export const APP_VERSION = '1.0.0'
