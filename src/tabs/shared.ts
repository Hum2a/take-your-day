// Shared tab constants, picker option builders and small helpers,
// moved out of App.tsx (MUD-248). Pure move, no behaviour change.
import {
  type PickerOption,
} from '../components/Pickers'
import {
  slotLabel,
} from '../lib/logic'
import {
  type NotificationSettings,
  type ReminderChoice,
  type ReminderKind,
  type ReminderLoadState,
} from '../lib/reminders'
import {
  SLOTS,
  STATS,
  type Confidant,
  type LifeStage,
  type Location,
  type Slot,
  type StatKey,
  type Task,
} from '../lib/types'

export type Tab = 'today' | 'mementos' | 'stats' | 'confidants' | 'calendar' | 'velvet' | 'hideout'

/** Everything a reminder picker needs, threaded from App to the cards. */
export interface ReminderUi {
  loadState: ReminderLoadState
  settings: NotificationSettings | null
  choices: Record<string, ReminderChoice>
  dueDates: Record<string, string | null>
  busyKey: string | null
  onChange: (kind: ReminderKind, id: string, choice: ReminderChoice) => void
}

export const TAB_WORDS: Record<Tab, string> = {
  today: 'TODAY',
  mementos: 'MEMENTOS',
  stats: 'STATS',
  confidants: 'CONFIDANTS',
  calendar: 'CALENDAR',
  velvet: 'VELVET',
  hideout: 'HIDEOUT',
}

export const ARCANAS = [
  'Fool', 'Magician', 'Priestess', 'Empress', 'Emperor', 'Hierophant', 'Lovers',
  'Chariot', 'Strength', 'Hermit', 'Fortune', 'Justice', 'Hanged Man', 'Death',
  'Temperance', 'Devil', 'Tower', 'Star', 'Moon', 'Sun', 'Judgement', 'World',
]

export const CONFIDANT_COLOURS = ['#e60012', '#ff7a00', '#ffd400', '#1fae5f', '#1f6fff', '#7a2fd6', '#ff4fa3', '#00b8c4']

export const VELVET_TIPS = [
  'A habit is a Persona you summon every day. Summon it on purpose.',
  'The bonds you forge will carry you further than any single task.',
  'Even a small request, finished, is a victory worth marking.',
  'The Velvet Room is quiet because the work is yours. That is the point.',
  'Fuse two routines and you do not lose either — you gain a third.',
  'A day has three slots. A life has many days. Choose well, and forgive the rest.',
  'A Confidant ignored is not a Confidant lost. It is only a letter unsent.',
]

export function dayLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function statLabel(key: StatKey): string {
  return STATS.find((s) => s.key === key)?.label ?? key
}

/* Picker option builders — every choice field draws from these so the
 * same stat / slot / Confidant / spot looks identical wherever it is
 * picked. Values are unchanged from the old native dropdowns. */
export const STAT_ACCENTS: Record<StatKey, string> = {
  knowledge: '#1f6fff',
  guts: '#e60012',
  charm: '#ff4fa3',
  kindness: '#1fae5f',
  proficiency: '#ff7a00',
}

export function statOptions(withBlurb = false): PickerOption<StatKey>[] {
  return STATS.map((s) => ({
    value: s.key,
    label: s.label,
    sub: withBlurb ? s.blurb : undefined,
    accent: STAT_ACCENTS[s.key],
  }))
}

export function slotOptions(lifeStage?: LifeStage): PickerOption<Slot>[] {
  return SLOTS.map((s) => ({ value: s.key, label: slotLabel(s.key, lifeStage) }))
}

export function confidantOptions(confidants: Confidant[]): PickerOption<string>[] {
  return [
    { value: '', label: 'No one', sub: 'Solo request — no bond points' },
    ...confidants.map((c) => ({
      value: c.id,
      label: c.name,
      sub: `${c.arcana} · Rank ${c.rank} · ${c.points}/3 to next`,
      accent: c.colour,
    })),
  ]
}

export function locationOptions(locations: Location[]): PickerOption<string>[] {
  return [
    { value: '', label: 'Anywhere', sub: 'No particular spot' },
    ...locations.map((l) => ({ value: l.id, label: l.name, icon: l.icon, sub: l.blurb })),
  ]
}

export function requestOptions(tasks: Task[], emptyLabel: string): PickerOption<string>[] {
  return [
    { value: '', label: emptyLabel },
    ...tasks.map((t) => ({
      value: t.id,
      label: t.title,
      sub: `${t.stats.map(statLabel).join(' + ')}${t.difficulty === 'hard' ? ' · Hard' : ''}${
        t.recurring && t.recurring !== 'none' ? ` · ${t.recurring}` : ''
      }`,
    })),
  ]
}
