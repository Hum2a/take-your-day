import { describe, expect, it } from 'vitest'
import {
  loadSeenVersion,
  normalizeSeenVersion,
  parseVersion,
  saveSeenVersion,
  shouldShowWhatsNew,
  versionLabel,
  WHATS_NEW_FEATURES,
  WHATS_NEW_STORAGE_KEY,
} from './release'
import { APP_VERSION, type ThemeStorageLike } from './themes'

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

describe('app version', () => {
  it('is 1.0.0, and the label names the active theme', () => {
    expect(APP_VERSION).toBe('1.0.0')
    expect(versionLabel('Persona 5 theme')).toBe('Take Your Day v1.0.0 · Persona 5 theme')
    expect(versionLabel('Persona 3 theme')).toBe('Take Your Day v1.0.0 · Persona 3 theme')
    expect(versionLabel('Persona 4 theme')).toBe('Take Your Day v1.0.0 · Persona 4 theme')
  })

  it('parses plain semver and rejects anything else', () => {
    expect(parseVersion('1.0.0')).toEqual([1, 0, 0])
    expect(parseVersion(' 0.0.1 ')).toEqual([0, 0, 1])
    expect(parseVersion('v1.0.0')).toBeNull()
    expect(parseVersion('1.0')).toBeNull()
    expect(parseVersion('0.1.0-mvp')).toBeNull()
    expect(parseVersion(42)).toBeNull()
    expect(parseVersion(null)).toBeNull()
    expect(normalizeSeenVersion('01.0.0')).toBe('1.0.0')
    expect(normalizeSeenVersion('nonsense')).toBeNull()
  })
})

describe("what's new celebration", () => {
  it('shows once after an update, then never again for that version', () => {
    // Existing device that last saw the building-period version.
    expect(shouldShowWhatsNew('0.0.1')).toBe(true)
    // Device with nothing recorded (pre-whats-new install).
    expect(shouldShowWhatsNew(null)).toBe(true)
    expect(shouldShowWhatsNew('garbage')).toBe(true)
    // Already celebrated this version.
    expect(shouldShowWhatsNew(APP_VERSION)).toBe(false)
    expect(shouldShowWhatsNew('1.0.0', '1.0.0')).toBe(false)
    // A future patch/minor celebrates again; a downgrade never nags.
    expect(shouldShowWhatsNew('1.0.0', '1.0.1')).toBe(true)
    expect(shouldShowWhatsNew('1.0.0', '1.1.0')).toBe(true)
    expect(shouldShowWhatsNew('1.1.0', '1.0.0')).toBe(false)
    expect(shouldShowWhatsNew('2.0.0', '1.0.0')).toBe(false)
  })

  it('never stacks on top of first-run onboarding', () => {
    expect(shouldShowWhatsNew(null, APP_VERSION, false)).toBe(false)
    expect(shouldShowWhatsNew('0.0.1', APP_VERSION, false)).toBe(false)
  })

  it('round-trips the seen version through its own storage key', () => {
    const storage = fakeStorage()
    expect(loadSeenVersion(storage)).toBeNull()
    saveSeenVersion(APP_VERSION, storage)
    expect(loadSeenVersion(storage)).toBe('1.0.0')
    expect([...storage.data.keys()]).toEqual([WHATS_NEW_STORAGE_KEY])
    // Garbage in storage counts as never seen; garbage is never saved.
    const dirty = fakeStorage({ [WHATS_NEW_STORAGE_KEY]: 'banana' })
    expect(loadSeenVersion(dirty)).toBeNull()
    saveSeenVersion('banana', dirty)
    expect(dirty.data.get(WHATS_NEW_STORAGE_KEY)).toBe('banana')
  })

  it('lists the headline features for the card and Settings', () => {
    const titles = WHATS_NEW_FEATURES.map((f) => f.title)
    expect(titles).toContain('Three themes')
    expect(titles).toContain('Music + sound packs')
    expect(titles).toContain('Trophies + weekly review')
    expect(titles).toContain('Email reminders')
    expect(titles).toContain('Calling Cards you can share')
    for (const feature of WHATS_NEW_FEATURES) {
      expect(feature.icon.length).toBeGreaterThan(0)
      expect(feature.blurb.length).toBeGreaterThan(0)
    }
  })
})
