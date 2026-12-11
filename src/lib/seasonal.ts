// Seasonal events + midnight easter eggs — flavour only.
//
// Calendar-driven touches layered over whichever theme is active:
// Christmas (18–26 Dec) and New Year (31 Dec–1 Jan) ship fully; the
// registry shape below is ready for Valentine's / Halloween etc. later
// (defined but `shipped: false`, so they never render). Everything here
// is derived from the user's *local* date at render time — nothing is
// stored in the synced AppState, and outside a window the app looks
// exactly as it does the rest of the year. The only persisted bits are
// device-local preferences: the seasonal on/off toggle (default on)
// and which night an egg last showed, so it never repeats in a night.
//
// Midnight eggs: open (or already open) in the first minute after local
// midnight and each theme answers differently — Persona 4 flickers the
// Midnight Channel on, Persona 3 slips into the Dark Hour, Persona 5
// just notes that the city sleeps. Preview without waiting:
// `?egg=midnight`, `?egg=darkhour` or `?egg=phantom` (and
// `?season=christmas` / `?season=new-year` to preview the seasonal
// touches out of season). Previews never mark the egg as shown.

import type { ThemeId } from './themes'

export type SeasonalEventId = 'christmas' | 'new-year' | 'valentines' | 'halloween'

export interface SeasonalEventDef {
  id: SeasonalEventId
  label: string
  /** Inclusive window start, local month (1–12) + day. */
  start: { month: number; day: number }
  /** Inclusive window end; may wrap the year (New Year: 31 Dec → 1 Jan). */
  end: { month: number; day: number }
  /** Only shipped events ever render; the rest are shape-only for now. */
  shipped: boolean
  tickerLine: string
  confettiColors: string[]
  /** Fireworks-style confetti (extra high bursts) instead of side cannons. */
  fireworks: boolean
}

export const SEASONAL_EVENTS: SeasonalEventDef[] = [
  {
    id: 'christmas',
    label: 'Christmas',
    start: { month: 12, day: 18 },
    end: { month: 12, day: 26 },
    shipped: true,
    tickerLine: '★ Merry Christmas — take your day, gently ★',
    confettiColors: ['#c8102e', '#1f7a3d', '#ffd400', '#ffffff', '#f4c542'],
    fireworks: false,
  },
  {
    id: 'new-year',
    label: 'New Year',
    start: { month: 12, day: 31 },
    end: { month: 1, day: 1 },
    shipped: true,
    tickerLine: '✦ Happy New Year — a fresh season begins ✦',
    confettiColors: ['#ffd400', '#ffffff', '#f4c542', '#38bdf8', '#ff4fa3'],
    fireworks: true,
  },
  // Shape-only: flip `shipped` and add decor/greeting copy to enable.
  {
    id: 'valentines',
    label: "Valentine's Day",
    start: { month: 2, day: 13 },
    end: { month: 2, day: 14 },
    shipped: false,
    tickerLine: '♥ For the bonds you keep ♥',
    confettiColors: ['#ff4fa3', '#ffffff', '#c8102e'],
    fireworks: false,
  },
  {
    id: 'halloween',
    label: 'Halloween',
    start: { month: 10, day: 30 },
    end: { month: 10, day: 31 },
    shipped: false,
    tickerLine: '☾ The shadows are restless tonight ☾',
    confettiColors: ['#ff8500', '#141414', '#7a2fd6'],
    fireworks: false,
  },
]

function monthDay(month: number, day: number): number {
  return month * 100 + day
}

function inWindow(date: Date, def: SeasonalEventDef): boolean {
  const md = monthDay(date.getMonth() + 1, date.getDate())
  const start = monthDay(def.start.month, def.start.day)
  const end = monthDay(def.end.month, def.end.day)
  // A window whose end precedes its start wraps the year boundary.
  return start <= end ? md >= start && md <= end : md >= start || md <= end
}

/** The shipped seasonal event covering this local date, if any. */
export function seasonalEventForDate(date: Date): SeasonalEventDef | null {
  return SEASONAL_EVENTS.find((def) => def.shipped && inWindow(date, def)) ?? null
}

/** A shipped event by id (for the `?season=` preview), or null. */
export function seasonalEventById(id: string | null | undefined): SeasonalEventDef | null {
  return SEASONAL_EVENTS.find((def) => def.shipped && def.id === id) ?? null
}

export interface SeasonalGreeting {
  title: string
  sub: string
}

/** Today greeting for the active event; null outside a window. */
export function seasonalGreeting(date: Date, event: SeasonalEventDef | null): SeasonalGreeting | null {
  if (!event) return null
  const month = date.getMonth() + 1
  const day = date.getDate()
  if (event.id === 'christmas') {
    if (month !== 12) {
      // Out-of-season preview (?season=christmas).
      return { title: 'Merry Christmas', sub: 'A preview of the festive touches — rest is a valid slot.' }
    }
    if (month === 12 && day === 25) {
      return { title: 'Merry Christmas', sub: 'Today counts double in spirit. Rest is a valid slot.' }
    }
    if (month === 12 && day === 26) {
      return { title: 'Boxing Day', sub: 'Leftovers, low stakes, one gentle slot at a time.' }
    }
    if (month === 12 && day === 24) {
      return { title: 'Christmas Eve', sub: 'One sleep to go. Wrap up the day, then wrap up.' }
    }
    const sleeps = 25 - day
    return {
      title: 'Nearly Christmas',
      sub: `${sleeps} sleep${sleeps === 1 ? '' : 's'} to go — keep the days light and the bonds close.`,
    }
  }
  if (event.id === 'new-year') {
    if (month === 1 && day === 1) {
      return { title: 'Happy New Year', sub: 'A fresh season. No resolutions required — just take today.' }
    }
    if (month === 12) {
      return { title: "New Year's Eve", sub: 'The year is nearly done. Whatever you did, it counted.' }
    }
    return { title: 'Happy New Year', sub: 'A preview of the New Year touches — a fresh season begins.' }
  }
  return null
}

/* ------------------------------------------------------------------ */
/* Seasonal on/off toggle (device-local, default on)                   */
/* ------------------------------------------------------------------ */

export const SEASONAL_STORAGE_KEY = 'take-your-day:seasonal'

export interface SeasonalStorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaultStorage(): SeasonalStorageLike | null {
  try {
    if (typeof localStorage !== 'undefined') return localStorage
  } catch {
    // Private mode / no DOM.
  }
  return null
}

const memoryStorage = new Map<string, string>()

function storageOrMemory(explicit?: SeasonalStorageLike | null): SeasonalStorageLike {
  return (
    explicit ??
    defaultStorage() ?? {
      getItem: (k: string) => memoryStorage.get(k) ?? null,
      setItem: (k: string, v: string) => void memoryStorage.set(k, v),
    }
  )
}

/** Seasonal touches are on unless explicitly turned off. */
export function loadSeasonalEnabled(storage?: SeasonalStorageLike | null): boolean {
  try {
    return storageOrMemory(storage).getItem(SEASONAL_STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

export function saveSeasonalEnabled(enabled: boolean, storage?: SeasonalStorageLike | null): void {
  try {
    storageOrMemory(storage).setItem(SEASONAL_STORAGE_KEY, enabled ? 'on' : 'off')
  } catch {
    // The in-memory choice still applies for this session.
  }
}

/* ------------------------------------------------------------------ */
/* Midnight easter eggs                                                */
/* ------------------------------------------------------------------ */

export type EggKind = 'midnight' | 'darkhour' | 'phantom'

/** Each theme's midnight answer. Persona 5's is deliberately quiet. */
export function eggForTheme(themeId: ThemeId): EggKind {
  if (themeId === 'persona-4') return 'midnight'
  if (themeId === 'persona-3') return 'darkhour'
  return 'phantom'
}

/** True in the first minute after local midnight (00:00:00–00:00:59). */
export function isMidnightWindow(date: Date): boolean {
  return date.getHours() === 0 && date.getMinutes() === 0
}

/** Local calendar date key identifying "this night" for once-per-night. */
export function nightKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function eggStorageKey(kind: EggKind): string {
  return `take-your-day:egg-${kind}`
}

export function loadEggLastShown(kind: EggKind, storage?: SeasonalStorageLike | null): string | null {
  try {
    return storageOrMemory(storage).getItem(eggStorageKey(kind))
  } catch {
    return null
  }
}

export function saveEggShown(kind: EggKind, date: Date, storage?: SeasonalStorageLike | null): void {
  try {
    storageOrMemory(storage).setItem(eggStorageKey(kind), nightKey(date))
  } catch {
    // Best effort — worst case it shows again next midnight, not tonight
    // in this session (the App also guards in memory).
  }
}

/**
 * Should the egg fire now? Only inside the midnight minute, and only if
 * it has not already shown this night. Previews bypass both checks and
 * are handled separately by the caller.
 */
export function shouldShowEgg(now: Date, lastShownNight: string | null): boolean {
  return isMidnightWindow(now) && lastShownNight !== nightKey(now)
}

/** Parse `?egg=midnight|darkhour|phantom` from a query string. */
export function eggPreviewFromSearch(search: string): EggKind | null {
  const value = new URLSearchParams(search).get('egg')
  return value === 'midnight' || value === 'darkhour' || value === 'phantom' ? value : null
}

/** Parse `?season=christmas|new-year` from a query string. */
export function seasonPreviewFromSearch(search: string): SeasonalEventDef | null {
  return seasonalEventById(new URLSearchParams(search).get('season'))
}

export const PHANTOM_MIDNIGHT_LINE = "The city sleeps. The Phantom Thieves don't."
