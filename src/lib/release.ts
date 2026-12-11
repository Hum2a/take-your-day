// Release notes + the one-time "what's new" celebration.
//
// When APP_VERSION moves past the version this device last saw, the App
// shows a one-time celebration card (confetti + fanfare + the headline
// features below) on first open after the update, then records the new
// version in localStorage — device UI state, never in the synced
// AppState, so each device celebrates once and no device nags twice.
// Brand-new users skip it: onboarding is their first-run moment, and
// finishing onboarding records the current version as seen. The same
// feature list stays permanently findable in Settings → What's new /
// About. See CHANGELOG.md for the full history.

import { APP_VERSION, type ThemeStorageLike } from './themes'

export interface WhatsNewFeature {
  icon: string
  title: string
  blurb: string
}

/** Headline features for the v1.0 celebration + Settings → What's new. */
export const WHATS_NEW_FEATURES: WhatsNewFeature[] = [
  {
    icon: '★',
    title: 'Three themes',
    blurb: 'Persona 5 red/black, Persona 3 moonlight, Persona 4 Midnight Channel — pick in Settings.',
  },
  {
    icon: '♪',
    title: 'Music + sound packs',
    blurb: 'An original synthesized groove per theme (or your own music file), and eight sounds voiced per theme.',
  },
  {
    icon: '♛',
    title: 'Trophies + weekly review',
    blurb: 'A 22-trophy cabinet in Stats and a Sunday broadcast of your week. Celebration only, nothing to lose.',
  },
  {
    icon: '✉',
    title: 'Email reminders',
    blurb: 'Per task or deadline: off, morning of, or night before. Off by default, never sent twice.',
  },
  {
    icon: '♥',
    title: 'Calling Cards you can share',
    blurb: 'Share card renders your target as a themed image — HEART STOLEN! stamp and all.',
  },
  {
    icon: '✦',
    title: 'Seasons + midnight surprises',
    blurb: 'Christmas snow, fairy lights and wreath stars in season — and something flickers on at midnight.',
  },
]

export const WHATS_NEW_STORAGE_KEY = 'take-your-day:whats-new-seen'

/** The footer / Settings version line, e.g. "Take Your Day v1.0.0 · Persona 5 theme". */
export function versionLabel(themeLabel: string, version: string = APP_VERSION): string {
  return `Take Your Day v${version} · ${themeLabel}`
}

/** Parse a plain semver string; anything else is not a version we saw. */
export function parseVersion(input: unknown): [number, number, number] | null {
  if (typeof input !== 'string') return null
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(input.trim())
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** Validate a persisted seen-version; garbage counts as never seen. */
export function normalizeSeenVersion(input: unknown): string | null {
  const parsed = parseVersion(input)
  return parsed ? parsed.join('.') : null
}

/**
 * Show the celebration when this device last saw an older version (or
 * none) and the user is past onboarding. Same version: already
 * celebrated. Newer seen version (a downgrade): never nag.
 */
export function shouldShowWhatsNew(
  seenVersion: unknown,
  currentVersion: string = APP_VERSION,
  onboarded: boolean = true,
): boolean {
  if (!onboarded) return false
  const current = parseVersion(currentVersion)
  if (!current) return false
  const seen = parseVersion(seenVersion)
  if (!seen) return true
  for (let i = 0; i < 3; i++) {
    if (seen[i] !== current[i]) return seen[i] < current[i]
  }
  return false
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

/** The version this device last celebrated, or null if none recorded. */
export function loadSeenVersion(storage?: ThemeStorageLike | null): string | null {
  try {
    return normalizeSeenVersion(storageOrMemory(storage).getItem(WHATS_NEW_STORAGE_KEY))
  } catch {
    return null
  }
}

/** Record a version as seen so its celebration never repeats here. */
export function saveSeenVersion(
  version: string = APP_VERSION,
  storage?: ThemeStorageLike | null,
): void {
  try {
    const normalized = normalizeSeenVersion(version)
    if (normalized) storageOrMemory(storage).setItem(WHATS_NEW_STORAGE_KEY, normalized)
  } catch {
    // Private mode: the card may show again next open; nothing breaks.
  }
}
