import { P5_ART_INDEX, type P5ArtSlot } from './p5AssetIndex.generated'
import { DEFAULT_THEME_ID, type ThemeId } from './themes'

/** Classic Persona 5 Arcana → Confidant portrait slots. */
const ARCANA_TO_SLOT: Record<string, P5ArtSlot> = {
  Fool: 'arcana.fool',
  Magician: 'arcana.magician',
  Priestess: 'arcana.priestess',
  Empress: 'arcana.empress',
  Emperor: 'arcana.emperor',
  Hierophant: 'arcana.hierophant',
  Lovers: 'arcana.lovers',
  Chariot: 'arcana.chariot',
  Justice: 'arcana.justice',
  Hermit: 'arcana.hermit',
  Fortune: 'arcana.fortune',
  Strength: 'arcana.strength',
  'Hanged Man': 'arcana.hanged-man',
  Death: 'arcana.death',
  Temperance: 'arcana.temperance',
  Devil: 'arcana.devil',
  Tower: 'arcana.tower',
  Star: 'arcana.star',
  Moon: 'arcana.moon',
  Sun: 'arcana.sun',
  Judgement: 'arcana.judgement',
  World: 'arcana.world',
}

export type P5UiKind =
  | 'velvetBg'
  | 'velvetAttendant'
  | 'mementosBg'
  | 'onboarding'
  | 'rankUp'
  | 'allOut'
  | 'callingCard'
  | 'empty'

/** Official P5 art only appears on the Persona 5 theme. */
export function p5ArtEnabled(themeId: ThemeId | string | null | undefined): boolean {
  return !themeId || themeId === DEFAULT_THEME_ID || themeId === 'persona-5'
}

/** Build a URL for a public/ asset, honouring Vite BASE_URL. */
export function publicAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/'
  const trimmed = relativePath.replace(/^\/+/, '')
  return `${base.endsWith('/') ? base : `${base}/`}${trimmed}`
}

/** Resolve a curated slot to a public URL, or null when that art was not pulled. */
export function resolveArtSlot(slot: P5ArtSlot | null | undefined): string | null {
  if (!slot) return null
  const path = P5_ART_INDEX[slot]
  if (!path) return null
  return publicAssetUrl(path)
}

export function arcanaArtSlot(arcana: string | undefined | null): P5ArtSlot | null {
  if (!arcana) return null
  return ARCANA_TO_SLOT[arcana] ?? null
}

export function resolveArcanaArt(
  arcana: string | undefined | null,
  themeId?: ThemeId | string | null,
): string | null {
  if (!p5ArtEnabled(themeId)) return null
  return resolveArtSlot(arcanaArtSlot(arcana))
}

export function resolveUiArt(
  kind: P5UiKind,
  themeId?: ThemeId | string | null,
): string | null {
  if (!p5ArtEnabled(themeId)) return null
  return resolveArtSlot(`ui.${kind}` as P5ArtSlot)
}
