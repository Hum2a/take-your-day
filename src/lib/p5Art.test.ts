import { describe, expect, it, vi } from 'vitest'

vi.mock('./p5AssetIndex.generated', () => ({
  P5_ART_INDEX: {
    'arcana.lovers': 'p5/opt/arcana-lovers.webp',
    'arcana.fool': null,
    'arcana.chariot': 'p5/opt/arcana-chariot.webp',
    'ui.velvetBg': 'p5/opt/ui-velvetBg.webp',
    'ui.mementosBg': null,
    'ui.onboarding': 'p5/opt/ui-onboarding.webp',
    'ui.rankUp': 'p5/opt/ui-rankUp.webp',
    'ui.allOut': null,
    'ui.callingCard': null,
    'ui.empty': 'p5/opt/ui-empty.webp',
    'ui.velvetAttendant': null,
  } as Record<string, string | null>,
  P5_ART_AVAILABLE: true,
}))

import {
  arcanaArtSlot,
  p5ArtEnabled,
  publicAssetUrl,
  resolveArcanaArt,
  resolveArtSlot,
  resolveUiArt,
} from './p5Art'

describe('p5Art fallbacks', () => {
  it('maps Arcana names to slots and resolves only pulled art', () => {
    expect(arcanaArtSlot('Lovers')).toBe('arcana.lovers')
    expect(arcanaArtSlot('Hanged Man')).toBe('arcana.hanged-man')
    expect(arcanaArtSlot('Not An Arcana')).toBeNull()
    expect(resolveArcanaArt('Lovers', 'persona-5')).toMatch(/p5\/opt\/arcana-lovers\.webp$/)
    expect(resolveArcanaArt('Fool', 'persona-5')).toBeNull()
    expect(resolveArtSlot(null)).toBeNull()
  })

  it('hides official art on Persona 3 / Persona 4 themes', () => {
    expect(p5ArtEnabled('persona-5')).toBe(true)
    expect(p5ArtEnabled(undefined)).toBe(true)
    expect(p5ArtEnabled('persona-3')).toBe(false)
    expect(p5ArtEnabled('persona-4')).toBe(false)
    expect(resolveArcanaArt('Lovers', 'persona-3')).toBeNull()
    expect(resolveUiArt('onboarding', 'persona-4')).toBeNull()
  })

  it('resolves UI slots with null fallback', () => {
    expect(resolveUiArt('velvetBg', 'persona-5')).toMatch(/ui-velvetBg\.webp$/)
    expect(resolveUiArt('mementosBg', 'persona-5')).toBeNull()
    expect(resolveUiArt('empty', 'persona-5')).toMatch(/ui-empty\.webp$/)
  })

  it('joins public asset paths without doubling slashes', () => {
    const url = publicAssetUrl('p5/opt/x.webp')
    expect(url.endsWith('p5/opt/x.webp')).toBe(true)
    expect(url.includes('//p5')).toBe(false)
  })
})
