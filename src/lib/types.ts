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

/** What a stat rank unlocks. Rank 1 is where everyone starts. The unlock
 *  is copy on the rank-up screen plus the real mechanic named in it:
 *  every rank opens Confidant gates that need that stat at that rank. */
export const STAT_UNLOCKS: Record<StatKey, Record<number, string>> = {
  knowledge: {
    2: 'You can follow a difficult book or course without getting lost.',
    3: 'Confidants who need Knowledge 3 can now rank up with you.',
    4: 'Hard Knowledge tasks feel like normal ones — you have done the reading.',
    5: 'MAX RANK — you are the person people ask when they need to know something.',
  },
  guts: {
    2: 'Cold calls and hard conversations stop feeling impossible.',
    3: 'Confidants who need Guts 3 can now rank up with you.',
    4: 'You can say no to something big without apologising for it.',
    5: 'MAX RANK — fear still shows up, but it no longer decides for you.',
  },
  charm: {
    2: 'First impressions land. People remember your name.',
    3: 'Confidants who need Charm 3 can now rank up with you.',
    4: 'You can walk into a room full of strangers and find your people.',
    5: 'MAX RANK — you light up a room just by being in it.',
  },
  kindness: {
    2: 'People start coming to you when they need help.',
    3: 'Confidants who need Kindness 3 can now rank up with you.',
    4: 'Your help changes the shape of someone else’s week.',
    5: 'MAX RANK — kindness is not a mood for you any more, it is a habit.',
  },
  proficiency: {
    2: 'Tools stop fighting you. Your hands know what to do.',
    3: 'Confidants who need Proficiency 3 can now rank up with you.',
    4: 'You can finish a project you would once have abandoned.',
    5: 'MAX RANK — you make things, and you finish them.',
  },
}

/** Per-item email reminder. Stored in `item_reminders`, not on AppState.
 *  Absent means off. Nothing is opted in by default. */
export type ReminderSetting = 'off' | 'morning-of' | 'night-before'

/** Which AppState list an item reminder points at. */
export type ReminderItemKind = 'task' | 'deadline'

export type Slot = 'morning' | 'afternoon' | 'evening'
export const SLOTS: { key: Slot; label: string }[] = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
]

/** Optional adult-life framing. Absent on old saves and for users who
 *  have not picked one yet, so their labels and behaviour do not change. */
export type LifeStage = 'student' | 'nine-to-five' | 'shift-work' | 'freelance' | 'carer-other'

export const LIFE_STAGES: { key: LifeStage; label: string; blurb: string }[] = [
  { key: 'student', label: 'Student', blurb: 'Classes shape the middle of the day.' },
  { key: 'nine-to-five', label: '9–5 worker', blurb: 'Before work, work + lunch, then after work.' },
  { key: 'shift-work', label: 'Shift work', blurb: 'Variable hours, shaped around your shifts.' },
  { key: 'freelance', label: 'Freelance / self-employed', blurb: 'Variable hours, shaped by the work you choose.' },
  { key: 'carer-other', label: 'Carer / other', blurb: 'A different rhythm — the day is still yours to shape.' },
]

export const DEFAULT_WORKDAYS = [1, 2, 3, 4, 5] // ISO weekdays: Monday=1 … Sunday=7

export type Difficulty = 'normal' | 'hard'

/** Weather for a day. Sunny is the default. Rain changes what works:
 *  outdoor tasks are blocked, indoor tasks earn a +1 rain bonus. */
export type Weather = 'sunny' | 'cloudy' | 'rainy'
export const WEATHERS: { key: Weather; label: string; icon: string; blurb: string }[] = [
  { key: 'sunny', label: 'Sunny', icon: '☀', blurb: 'A clear day. Anything goes.' },
  { key: 'cloudy', label: 'Cloudy', icon: '☁', blurb: 'Grey, but fine. Anything goes.' },
  { key: 'rainy', label: 'Rainy', icon: '☂', blurb: 'Rain day: outdoor tasks are off, indoor tasks earn +1 XP.' },
]

/** Where a task happens. 'any' is the default; 'outdoor' tasks are blocked
 *  on rainy days, 'indoor' tasks earn the rain bonus. */
export type TaskSetting = 'any' | 'indoor' | 'outdoor'

export type Recurrence = 'none' | 'daily' | 'weekly'

/** A part-time job (Later tier): a recurring slot activity that pays
 *  fake yen and trains stats, like working at a shop in P5. Yen is
 *  flavour / a score only — it buys nothing yet. */
export type JobKind = 'part-time' | 'full-time'

/** A per-date exception on a full-time job: annual leave removes that
 *  day's auto shift; a half day moves it to the morning or afternoon
 *  (and pays half). Completed shifts are never touched. */
export interface JobException {
  id: string
  date: string // ISO date
  kind: 'annual-leave' | 'half-day'
  /** Which half is worked, for half days. */
  half?: 'morning' | 'afternoon'
}

export interface Job {
  id: string
  /** Display name; for new jobs this is the role. Kept as `title` so old
   *  saves and shift titles keep working unchanged. */
  title: string
  workplace: string
  /** Role, picked from presets. Absent on old saves (title was the role). */
  role?: string
  /** Absent on old saves = part-time, exactly as before. */
  kind?: JobKind
  /** Currency code (e.g. GBP). Absent on old saves = JPY (yen). */
  currency?: string
  /** Pay earned per shift / per workday, in the job's currency. The field
   *  keeps its old name so old saves and mechanics are untouched. */
  yenPerShift: number
  /** Stats a shift trains (1-2). */
  stats: StatKey[]
  /** Full-time only: ISO weekdays worked. Default Mon–Fri. */
  workdays?: number[]
  /** Full-time only: slot the auto shift lands in. Default afternoon. */
  slot?: Slot
  /** Full-time only: annual leave / half-day exceptions by date. */
  exceptions?: JobException[]
  createdAt: string
}

/** One currency the user can pick for a job's pay. */
export interface CurrencyPreset {
  code: string // e.g. GBP
  symbol: string // e.g. £
}

/** User-written preset lists (Settings → Presets), so adding a job is
 *  picking, not typing. Structured by category so more can be added
 *  later without reshaping saved data. */
export interface Presets {
  workplaces: string[]
  roles: string[]
  currencies: CurrencyPreset[]
}

export const DEFAULT_PRESETS: Presets = {
  workplaces: [],
  roles: [],
  currencies: [
    { code: 'GBP', symbol: '£' },
    { code: 'USD', symbol: '$' },
    { code: 'EUR', symbol: '€' },
    { code: 'JPY', symbol: '¥' },
  ],
}

/** A season of the year, derived from the date. Used for seasonal
 *  flavour on the calendar (spring = new routines, autumn = focus weeks). */
export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export const SEASON_INFO: Record<Season, { label: string; blurb: string }> = {
  spring: { label: 'Spring', blurb: 'New routines. Plant something — a habit, a plan, a seed.' },
  summer: { label: 'Summer', blurb: 'Long days. Do the big, bright things while the light lasts.' },
  autumn: { label: 'Autumn', blurb: 'Focus weeks. Shorter days, sharper work.' },
  winter: { label: 'Winter', blurb: 'Slow and steady. Small tasks, warm rooms, kept promises.' },
}

/** A planned big personal event day (P5 "school festival" style): a day
 *  to look forward to and plan for, with a countdown. Unlike a
 *  deadline, an event is something good — not something due. */
export interface PlannedEvent {
  id: string
  title: string
  date: string // ISO date
  note?: string
  createdAt: string
}

/** A real local spot (gym, library, café, park, home…): a place where
 *  tasks happen. Tapping a spot filters tasks to things you can do there. */
export interface Location {
  id: string
  name: string
  icon: string
  blurb: string
}

export const DEFAULT_LOCATIONS: Location[] = [
  { id: 'loc-gym', name: 'Gym', icon: '🏋', blurb: 'Train, move, get strong.' },
  { id: 'loc-library', name: 'Library', icon: '📚', blurb: 'Read, study, think.' },
  { id: 'loc-cafe', name: 'Café', icon: '☕', blurb: 'Write, plan, meet someone.' },
  { id: 'loc-park', name: 'Park', icon: '🌳', blurb: 'Walk, run, clear your head.' },
  { id: 'loc-home', name: 'Home', icon: '🏠', blurb: 'Tidy, cook, rest, make things.' },
]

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
  /** Free actions never consume a time slot (a quick call, a 10-min tidy). */
  freeAction?: boolean
  setting?: TaskSetting
  /** Recurring tasks live in Mementos and repeat — they are never "done forever". */
  recurring?: Recurrence
  /** If this task is a sub-request of a Calling Card target. */
  targetId?: string
  /** Fusion: ids of the two tasks this one was fused from, if any. */
  fusedFrom?: string[]
  /** Part-time job this shift belongs to, if it is a job shift. */
  jobId?: string
  /** Pay this task pays when completed (job shifts), in `currency`.
   *  Field name kept from the yen-only days for save compatibility. */
  yen?: number
  /** Currency code for `yen`. Absent = JPY. */
  currency?: string
  /** True for shifts auto-created by a full-time job (future ones are
   *  hidden from request lists until their day arrives). */
  autoJobShift?: boolean
  /** Local spot this task happens at (a Location id), if any. */
  location?: string
}

/** A stat gate on a Confidant rank-up: to reach `rank`, the user must
 *  already hold `stat` at `statRank`. Shown upfront on the card, never a
 *  surprise. */
export interface StatGate {
  rank: number // confidant rank being unlocked
  stat: StatKey
  statRank: number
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
  /** Short memories written at rank-up moments. */
  memories?: string[]
  /** Optional stat gates for later ranks. */
  gates?: StatGate[]
  /** ISO date the Confidant was last seen / a task with them completed. */
  lastSeenDate?: string
}

/** A big goal with a Calling Card: a target, a date to "steal its heart",
 *  and sub-requests. Clearing it is a Palace clear. */
export interface Target {
  id: string
  title: string
  /** ISO date the target is to be cleared by. */
  date: string
  /** The stat the Palace-clear reward (+3 XP) goes to. */
  rewardStat: StatKey
  status: 'active' | 'cleared'
  clearedDate?: string
  createdAt: string
}

/** A sub-request of a Calling Card target. Kept separate from Task so a
 *  target's steps never clog the Mementos board. */
export interface TargetStep {
  id: string
  targetId: string
  title: string
  done: boolean
  doneDate?: string
}

/** A big real deadline (exam, launch, trip) shown on the calendar like a
 *  Palace deadline, with a countdown. */
export interface Deadline {
  id: string
  title: string
  date: string // ISO date
  note?: string
}

/** A downtime activity: a book, a film, a place to go. Completing one
 *  earns +1 XP in its stat. */
export type DowntimeKind = 'book' | 'film' | 'place'
export interface DowntimeItem {
  id: string
  title: string
  kind: DowntimeKind
  stat: StatKey
  done: boolean
  doneDate?: string
}

/** A day's record: which tasks filled which slots, what got done, and the weather. */
export interface DayLog {
  date: string // YYYY-MM-DD
  slots: Partial<Record<Slot, string>> // slot -> task id
  completed: string[] // task ids completed that day
  weather?: Weather
}

/** A dated celebration moment that cannot be reconstructed from the
 *  rest of AppState later (a Confidant rank-up, a fusion, an egg…).
 *  Recorded from the weekly-review batch onward; older saves simply
 *  have none, and review/trophy backfill derives what it can. */
export type MomentKind =
  | 'all-out-attack'
  | 'fusion'
  | 'confidant-rank-up'
  | 'calling-card-sent'
  | 'midnight-egg'

export interface Moment {
  date: string // ISO date it happened
  kind: MomentKind
}

export interface AppState {
  tasks: Task[]
  confidants: Confidant[]
  /** XP per stat, keyed by StatKey. */
  xp: Record<StatKey, number>
  days: Record<string, DayLog>
  deadlines: Deadline[]
  targets: Target[]
  targetSteps: TargetStep[]
  downtime: DowntimeItem[]
  /** Mementos floors cleared: every 5 recurring-task completions in a week
   *  clears a floor and grants +2 Proficiency XP (see logic.ts). */
  mementosFloors: number
  /** Floors already paid out, per ISO week-start date, so a floor is only
   *  ever rewarded once. */
  floorPaid: Record<string, number>
  createdAt: string
  /** Later tier: part-time jobs and the fake yen balance they earn. */
  jobs?: Job[]
  /** Yen balance (JPY pay). Other currencies live in `balances`. */
  yen?: number
  /** Pay balances per non-JPY currency code. No conversion, ever. */
  balances?: Record<string, number>
  /** User-written presets (workplaces, roles, currencies). */
  presets?: Presets
  /** Later tier: planned big event days (good things to look forward to). */
  events?: PlannedEvent[]
  /** Later tier: local spots. Defaults to DEFAULT_LOCATIONS when absent. */
  locations?: Location[]
  /** Later tier: New Game+ seasons. Starting a new season is explicit,
   *  never automatic: it adds a small XP head start to every stat and
   *  increments the season counter. Nothing is reset or lost. */
  seasonsCompleted?: number
  lastSeasonStart?: string // ISO date the current season began
  /** Adult-life framing chosen in onboarding/Settings. Optional so old
   *  saves keep the original Morning/Afternoon/Evening behaviour. */
  lifeStage?: LifeStage
  /** ISO weekdays (Monday=1 … Sunday=7) treated as work/class days. */
  workdays?: number[]
  /** Earned trophies: trophy id -> ISO date earned. Absent on saves
   *  from before trophies existed — that absence is the signal to
   *  backfill silently from existing progress on first load. */
  trophies?: Record<string, string>
  /** Dated celebration moments (see Moment). Optional on old saves. */
  moments?: Moment[]
}

export function emptyState(): AppState {
  return {
    tasks: [],
    confidants: [],
    xp: { knowledge: 0, guts: 0, charm: 0, kindness: 0, proficiency: 0 },
    days: {},
    deadlines: [],
    targets: [],
    targetSteps: [],
    downtime: [],
    mementosFloors: 0,
    floorPaid: {},
    createdAt: new Date().toISOString(),
    jobs: [],
    yen: 0,
    balances: {},
    presets: {
      workplaces: [...DEFAULT_PRESETS.workplaces],
      roles: [...DEFAULT_PRESETS.roles],
      currencies: DEFAULT_PRESETS.currencies.map((c) => ({ ...c })),
    },
    events: [],
    locations: [...DEFAULT_LOCATIONS],
    seasonsCompleted: 0,
    lastSeasonStart: todayISO(),
    workdays: [...DEFAULT_WORKDAYS],
    trophies: {},
    moments: [],
  }
}

export function todayISO(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function addDaysISO(iso: string, delta: number): string {
  const d = new Date(`${iso}T12:00:00`)
  d.setDate(d.getDate() + delta)
  return todayISO(d)
}

/** ISO date of the Monday starting the week that contains `iso`. */
export function weekStartISO(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  const offset = (d.getDay() + 6) % 7 // Monday-first
  d.setDate(d.getDate() - offset)
  return todayISO(d)
}

/** Whole days from `from` until `to` (negative if `to` is in the past). */
export function daysUntil(fromISO: string, toISO: string): number {
  const a = new Date(`${fromISO}T12:00:00`).getTime()
  const b = new Date(`${toISO}T12:00:00`).getTime()
  return Math.round((b - a) / 86_400_000)
}

export function uid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}
