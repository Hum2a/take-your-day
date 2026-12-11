// Themes + app version.
//
// The app ships with one theme at a time. The current look — red/black
// slanted panels, halftone, starbursts, comic wipes — is formally the
// **Persona 5 theme**: it has an id here, the styling tokens in
// `src/index.css` / `src/components/persona/Persona.tsx` belong to it, and
// the footer shows its label. A future theme is a new entry in this registry
// plus its own token set, not a rewrite of the app.
//
// Planned, not built yet:
// - persona-3 — deep blue, moon, that clean melancholic P3 look.
// - persona-4 — yellow, TV static, small-town pop P4 look.
//
// Styling note: the theme is Persona-*inspired* original work. The app icon
// and OG image use the real Phantom Thieves logo (an Atlus asset) at Humza's
// explicit request for this personal project — see the logo PR.

export type ThemeId = 'persona-5'

export interface Theme {
  id: ThemeId
  /** Short label shown in the app, e.g. "Persona 5 theme". */
  label: string
  /** One-line description for a future theme picker. */
  blurb: string
}

export const THEMES: Record<ThemeId, Theme> = {
  'persona-5': {
    id: 'persona-5',
    label: 'Persona 5 theme',
    blurb: 'Red and black, slanted panels, halftone and starbursts.',
  },
}

/** The theme the app is running right now. */
export const CURRENT_THEME_ID: ThemeId = 'persona-5'

export const CURRENT_THEME: Theme = THEMES[CURRENT_THEME_ID]

/** Themes planned after Persona 5 — shown in Settings so the plan is
 *  visible, but not selectable yet. */
export const PLANNED_THEMES: { id: string; label: string; blurb: string }[] = [
  { id: 'persona-3', label: 'Persona 3 theme', blurb: 'Deep blue, moon, that clean melancholic P3 look.' },
  { id: 'persona-4', label: 'Persona 4 theme', blurb: 'Yellow, TV static, small-town pop P4 look.' },
]

/** App version. Keep in sync with `version` in package.json.
 *  0.0.1 while the app is still being built; 0.1.0 once the decided
 *  feature set is complete; semver after that (patch for fixes, minor
 *  for features). The Worker's /api/health version string is separate
 *  infra and is not this number. */
export const APP_VERSION = '0.0.1'
