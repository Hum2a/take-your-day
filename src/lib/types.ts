// Shared data model for Take Your Day.
// Keep this file free of React and of any storage code, so the same types
// and maths can be used by the web app, the Hono API and the tests.
// See ~/workspace/persona-habit-tracker-plan.md for the full plan.

export type StatKey =
  | 'knowledge'
  | 'guts'
  | 'charm'
  | 'kindness'
  | 'proficiency'

export const STATS: { key: StatKey; label: string; blurb: string }[] = [
  { key: 'knowledge', label: 'Knowledge', blurb: 'Read, study, learn something new.' },
  { key: 'guts', label: 'Guts', blurb: 'Do the scary thing. Say the hard thing.' },
  { key: 'charm', label: 'Charm', blurb: 'Show up well. Talk to people. Look after yourself.' },
  { key: 'kindness', label: 'Kindness', blurb: 'Help someone, even in a small way.' },
  { key: 'proficiency', label: 'Proficiency', blurb: 'Practise a skill. Make something. Get it done.' },
]

export type Slot = 'morning' | 'afternoon' | 'evening'
export const SLOTS: { key: Slot; label: string }[] = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
]

export type Difficulty = 'normal' | 'hard'

export interface Task {
  id: string
  title: string
  /** One or two stats this task trains. */
  stats: StatKey[]
  confidantId?: string
  difficulty: Difficulty
  slot?: Slot
  /** ISO date (YYYY-MM-DD) the task is planned for, if any. */
  date?: string
  done: boolean
  doneDate?: string // ISO date it was completed
}

export interface Confidant {
  id: string
  name: string
  /** Persona Arcana, e.g. Fool, Strength, Lovers, Hierophant. Free text. */
  arcana: string
  colour: string
  /** Rank 1-10. */
  rank: number
  /** Points towards the next rank. */
  points: number
  note: string
}

/** A day's record: which tasks filled which slots, and what got done. */
export interface DayLog {
  date: string // YYYY-MM-DD
  slots: Partial<Record<Slot, string>> // slot -> task id
  completed: string[] // task ids completed that day
}

export interface AppState {
  tasks: Task[]
  confidants: Confidant[]
  /** XP per stat, keyed by StatKey. */
  xp: Record<StatKey, number>
  days: Record<string, DayLog>
  createdAt: string
}

export function emptyState(): AppState {
  return {
    tasks: [],
    confidants: [],
    xp: { knowledge: 0, guts: 0, charm: 0, kindness: 0, proficiency: 0 },
    days: {},
    createdAt: new Date().toISOString(),
  }
}

export function todayISO(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
