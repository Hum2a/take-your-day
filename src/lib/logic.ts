// The only maths that can break: stat XP / ranks, Confidant points,
// weather, stat gates, Confidant abilities, recurring-task rollover and
// Mementos floors. Everything here is pure and covered by tests in
// src/lib/logic.test.ts.
//
// Rules (from the plan):
// - 10 XP per stat rank, ranks 1-5; a normal task is +1 XP, a hard task
//   is +2 XP, per tagged stat.
// - A completed task tagged with a Confidant gives that Confidant +1 point
//   (hard tasks count double, +2). A Confidant ranks up at 3 points per
//   rank, capped at rank 10.
// - Weather: on a rainy day outdoor tasks are blocked and indoor tasks
//   earn +1 bonus XP.
// - Arcana affinity: every Arcana maps to one stat. A task tagged with a
//   Confidant whose Arcana stat is one of the task's stats earns +1 bond
//   point (affinity bonus).
// - Confidant abilities (real perks, not badges):
//   Rank 3 "Training Partner" — tasks with this Confidant that train the
//     Arcana stat give +1 extra XP in that stat.
//   Rank 6 "Deep Bond" — tasks with this Confidant give +1 extra bond point.
//   Rank 9 "Kindred" — completing any task with this Confidant also gives
//     +1 XP in the Arcana stat, even if the task is not tagged with it.
// - Stat gates: a Confidant rank-up can require a stat rank first. While a
//   gate is unmet, bond points stop at the threshold (3 points) and the
//   rank-up waits — never a surprise, the card shows the requirement.
// - Mementos depths: recurring tasks repeat. Every 5 recurring-task
//   completions in one week clears a floor and grants +2 Proficiency XP,
//   once per floor per week.

import type {
  AppState,
  Confidant,
  DayLog,
  Deadline,
  Difficulty,
  CurrencyPreset,
  Job,
  JobException,
  LifeStage,
  Location,
  PlannedEvent,
  Presets,
  Season,
  Slot,
  StatGate,
  StatKey,
  Target,
  TargetStep,
  Task,
  Weather,
} from './types'
import { addDaysISO, DEFAULT_LOCATIONS, DEFAULT_PRESETS, DEFAULT_WORKDAYS, LIFE_STAGES, SLOTS, uid } from './types'

export const XP_PER_RANK = 10
export const MAX_STAT_RANK = 5
export const MAX_CONFIDANT_RANK = 10
/** Confidant points needed to go from one rank to the next. */
export const CONFIDANT_POINTS_PER_RANK = 3
/** Recurring-task completions in a week that clear one Mementos floor. */
export const FLOOR_COMPLETIONS = 5
/** XP granted when a Mementos floor is cleared (goes to Proficiency). */
export const FLOOR_BONUS_XP = 2
/** XP granted when a Calling Card target (Palace) is cleared. */
export const TARGET_CLEAR_XP = 3

export function xpForDifficulty(difficulty: Difficulty): number {
  return difficulty === 'hard' ? 2 : 1
}

export function statRank(xp: number): number {
  if (xp <= 0) return 1
  return Math.min(MAX_STAT_RANK, Math.floor(xp / XP_PER_RANK) + 1)
}

/** XP still needed to reach the next stat rank, or 0 at max rank. */
export function xpToNextRank(xp: number): number {
  const rank = statRank(xp)
  if (rank >= MAX_STAT_RANK) return 0
  return rank * XP_PER_RANK - xp
}

/* ---------------- Arcana affinity ---------------- */

/** Each Arcana maps to the stat it is tied to. Used for the affinity
 *  bonus and for the Training Partner / Kindred abilities. */
export const ARCANA_STATS: Record<string, StatKey> = {
  Fool: 'proficiency',
  Magician: 'knowledge',
  Priestess: 'knowledge',
  Empress: 'charm',
  Emperor: 'proficiency',
  Hierophant: 'kindness',
  Lovers: 'charm',
  Chariot: 'guts',
  Strength: 'guts',
  Hermit: 'knowledge',
  Fortune: 'proficiency',
  Justice: 'kindness',
  'Hanged Man': 'guts',
  Death: 'guts',
  Temperance: 'kindness',
  Devil: 'charm',
  Tower: 'proficiency',
  Star: 'charm',
  Moon: 'knowledge',
  Sun: 'charm',
  Judgement: 'proficiency',
  World: 'kindness',
}

/** The stat an Arcana is tied to. Unknown/free-text Arcana default to
 *  Proficiency so the affinity never silently disappears. */
export function arcanaStat(arcana: string): StatKey {
  return ARCANA_STATS[arcana] ?? 'proficiency'
}

/** Does this task train the Confidant's Arcana stat? */
export function hasAffinity(task: Pick<Task, 'stats'>, confidant: Pick<Confidant, 'arcana'>): boolean {
  return task.stats.includes(arcanaStat(confidant.arcana))
}

/* ---------------- Weather ---------------- */

/** True when the task cannot be done in this weather. Only outdoor tasks
 *  on rainy days are blocked. */
export function isOutdoorBlocked(task: Pick<Task, 'setting'>, weather?: Weather): boolean {
  return weather === 'rainy' && task.setting === 'outdoor'
}

/** True when the task earns the rain bonus: an indoor task on a rainy day. */
export function hasRainBonus(task: Pick<Task, 'setting'>, weather?: Weather): boolean {
  return weather === 'rainy' && task.setting === 'indoor'
}

/* ---------------- Task XP ---------------- */

export interface TaskXpOptions {
  /** Weather of the day the task is completed on. */
  weather?: Weather
  /** The Confidant the task is tagged with, if any. Needed for the
   *  Training Partner (rank 3) and Kindred (rank 9) abilities. */
  confidant?: Confidant
}

/**
 * XP earned towards each stat by completing a task.
 * Base: +1 normal / +2 hard per tagged stat. Rainy-day indoor tasks get
 * +1. Training Partner (Confidant rank 3+): +1 extra in the Arcana stat
 * when the task trains it. Kindred (rank 9+): +1 in the Arcana stat even
 * when the task does not train it.
 * With no options passed, this is exactly the MVP behaviour.
 */
export function taskXp(
  task: Pick<Task, 'stats' | 'difficulty' | 'setting'>,
  opts: TaskXpOptions = {},
): Partial<Record<StatKey, number>> {
  const gained = xpForDifficulty(task.difficulty)
  const out: Partial<Record<StatKey, number>> = {}
  for (const stat of task.stats) out[stat] = gained
  if (hasRainBonus(task, opts.weather)) {
    for (const stat of task.stats) out[stat] = (out[stat] ?? 0) + 1
  }
  const c = opts.confidant
  if (c) {
    const affinityStat = arcanaStat(c.arcana)
    if (c.rank >= 3 && task.stats.includes(affinityStat)) {
      // Training Partner: +1 extra XP in the Arcana stat.
      out[affinityStat] = (out[affinityStat] ?? 0) + 1
    }
    if (c.rank >= 9 && !task.stats.includes(affinityStat)) {
      // Kindred: +1 XP in the Arcana stat even when untagged.
      out[affinityStat] = (out[affinityStat] ?? 0) + 1
    }
  }
  return out
}

/* ---------------- Confidant points ---------------- */

/**
 * Confidant points earned by completing a task (0 if not tagged).
 * Base: +1 normal / +2 hard. Affinity bonus: +1 when the task trains the
 * Confidant's Arcana stat. Deep Bond (rank 6+): +1 extra point.
 * With no Confidant passed, this is exactly the MVP behaviour.
 */
export function confidantPointsFor(
  task: Pick<Task, 'stats' | 'difficulty' | 'confidantId'>,
  confidant?: Confidant,
): number {
  if (!task.confidantId) return 0
  let points = task.difficulty === 'hard' ? 2 : 1
  if (confidant) {
    if (hasAffinity(task, confidant)) points += 1
    if (confidant.rank >= 6) points += 1 // Deep Bond
  }
  return points
}

/**
 * Apply earned Confidant points. Returns the updated Confidant plus
 * whether it ranked up (and the new rank). Points beyond a rank-up carry
 * over; at rank 10 points stop accumulating.
 */
export function applyConfidantPoints(
  confidant: Confidant,
  points: number,
): { confidant: Confidant; rankedUp: boolean } {
  let { rank, points: current } = confidant
  let rankedUp = false
  current += points
  while (rank < MAX_CONFIDANT_RANK && current >= CONFIDANT_POINTS_PER_RANK) {
    current -= CONFIDANT_POINTS_PER_RANK
    rank += 1
    rankedUp = true
  }
  if (rank >= MAX_CONFIDANT_RANK) current = 0
  return { confidant: { ...confidant, rank, points: current }, rankedUp }
}

/** The gate, if any, for unlocking `targetRank` on this Confidant. */
export function gateForRank(confidant: Confidant, targetRank: number): StatGate | undefined {
  return (confidant.gates ?? []).find((g) => g.rank === targetRank)
}

/**
 * Apply Confidant points with stat gates enforced. If the next rank-up is
 * gated and the user's stat rank is too low, points stop at the threshold
 * (CONFIDANT_POINTS_PER_RANK) and `blockedByGate` names the gate — the
 * rank-up waits until the stat catches up. Points are never lost: once
 * the gate is met, the held points rank the Confidant up immediately.
 */
export function applyConfidantPointsWithGates(
  confidant: Confidant,
  points: number,
  statRanks: Record<StatKey, number>,
): { confidant: Confidant; rankedUp: boolean; blockedByGate: StatGate | null } {
  let current = { ...confidant, points: confidant.points + points }
  let rankedUp = false
  let blockedByGate: StatGate | null = null
  // Loop, but stop at the first gated rank-up that is not yet allowed.
  while (current.rank < MAX_CONFIDANT_RANK && current.points >= CONFIDANT_POINTS_PER_RANK) {
    const nextRank = current.rank + 1
    const gate = gateForRank(current, nextRank)
    if (gate && (statRanks[gate.stat] ?? 1) < gate.statRank) {
      current = { ...current, points: CONFIDANT_POINTS_PER_RANK }
      blockedByGate = gate
      break
    }
    current = { ...current, rank: nextRank, points: current.points - CONFIDANT_POINTS_PER_RANK }
    rankedUp = true
  }
  if (current.rank >= MAX_CONFIDANT_RANK) current = { ...current, points: 0 }
  return { confidant: current, rankedUp, blockedByGate }
}

/** Stat ranks before/after applying a set of XP gains. */
export function rankUpsFromXp(
  before: Record<StatKey, number>,
  gains: Partial<Record<StatKey, number>>,
): { key: StatKey; rank: number }[] {
  const ups: { key: StatKey; rank: number }[] = []
  for (const [key, gain] of Object.entries(gains)) {
    const stat = key as StatKey
    const oldRank = statRank(before[stat])
    const newRank = statRank(before[stat] + (gain ?? 0))
    if (newRank > oldRank) ups.push({ key: stat, rank: newRank })
  }
  return ups
}

/** Human-readable list of the abilities a Confidant currently has. */
export function confidantAbilities(confidant: Confidant): string[] {
  const stat = arcanaStat(confidant.arcana)
  const statLabel = stat.charAt(0).toUpperCase() + stat.slice(1)
  const out: string[] = []
  if (confidant.rank >= 3) {
    out.push(`Training Partner (Rank 3): tasks with ${confidant.name} that train ${statLabel} give +1 extra XP.`)
  }
  if (confidant.rank >= 6) {
    out.push(`Deep Bond (Rank 6): tasks with ${confidant.name} give +1 extra bond point.`)
  }
  if (confidant.rank >= 9) {
    out.push(`Kindred (Rank 9): any task with ${confidant.name} also gives +1 ${statLabel} XP.`)
  }
  return out
}

/* ---------------- Recurring tasks & Mementos depths ---------------- */

/**
 * Roll recurring tasks forward: a daily task completed before today
 * becomes open again; a weekly task completed before this week's Monday
 * becomes open again. One-off tasks are untouched. Pure — call it when
 * the app loads and when the date changes.
 */
export function rolloverRecurring(tasks: Task[], today: string, weekStart: string): Task[] {
  return tasks.map((t) => {
    if (!t.done || !t.doneDate) return t
    if (t.recurring === 'daily' && t.doneDate < today) {
      return { ...t, done: false, doneDate: undefined }
    }
    if (t.recurring === 'weekly' && t.doneDate < weekStart) {
      return { ...t, done: false, doneDate: undefined }
    }
    return t
  })
}

/** How many recurring-task completions are recorded in the given week.
 *  Counts from the day logs, so rollover never erases the history. */
export function weeklyRecurringCompletions(
  days: Record<string, DayLog>,
  tasks: Task[],
  weekStart: string,
): number {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  let count = 0
  for (const [date, log] of Object.entries(days)) {
    if (date < weekStart) continue
    for (const id of log.completed) {
      const task = byId.get(id)
      if (task && task.recurring && task.recurring !== 'none') count += 1
    }
  }
  return count
}

/** Floors cleared from a completion count (5 completions = 1 floor). */
export function floorsCleared(completions: number): number {
  return Math.floor(completions / FLOOR_COMPLETIONS)
}

/* ---------------- Calling Card targets ---------------- */

/** True when every step of a target is done. */
export function targetIsComplete(steps: TargetStep[]): boolean {
  return steps.length > 0 && steps.every((s) => s.done)
}

/* ---------------- Later tier: seasons, jobs, dimming, compendium,
   All-Out Attack, New Game+ ---------------- */

/** Days of neglect after which a Confidant's card dims ("it's been a
 *  while"). No punishment, no rank loss — just a nudge. */
export const STALE_AFTER_DAYS = 14
/** Fake yen head start per stat when a new season begins. */
export const NG_PLUS_HEAD_START_XP = 5
/** Max XP a stat can hold after a New Game+ head start (so the bonus
 *  never pushes a stat past rank 2 on its own). */
export const NG_PLUS_MAX_XP = 15

/** Season for an ISO date (northern hemisphere, calendar seasons). */
export function seasonForDate(iso: string): Season {
  const month = Number(iso.slice(5, 7))
  if (month >= 3 && month <= 5) return 'spring'
  if (month >= 6 && month <= 8) return 'summer'
  if (month >= 9 && month <= 11) return 'autumn'
  return 'winter'
}

/** Whole days since a Confidant was last seen, or null if never seen
 *  (a brand-new Confidant is never "stale"). */
export function daysSinceLastSeen(confidant: Pick<Confidant, 'lastSeenDate'>, today: string): number | null {
  if (!confidant.lastSeenDate) return null
  const a = new Date(`${confidant.lastSeenDate}T12:00:00`).getTime()
  const b = new Date(`${today}T12:00:00`).getTime()
  return Math.round((b - a) / 86_400_000)
}

/** True when a Confidant has not been seen for STALE_AFTER_DAYS or more.
 *  Never true for a Confidant with no last-seen date yet. */
export function isConfidantStale(confidant: Pick<Confidant, 'lastSeenDate'>, today: string): boolean {
  const days = daysSinceLastSeen(confidant, today)
  return days !== null && days >= STALE_AFTER_DAYS
}

/** XP + yen earned by working one shift of a job. A shift trains each of
 *  the job's stats (+1 XP each) and pays the job's yen. */
export function jobShiftRewards(job: Pick<Job, 'yenPerShift' | 'stats'>): {
  xp: Partial<Record<StatKey, number>>
  yen: number
} {
  const xp: Partial<Record<StatKey, number>> = {}
  for (const stat of job.stats) xp[stat] = 1
  return { xp, yen: job.yenPerShift }
}

/** True when every slotted task for the day is completed — an All-Out
 *  Attack day. Needs at least one slotted task, otherwise an empty day
 *  would "attack" itself. */
export function isAllOutAttack(log: Pick<DayLog, 'slots' | 'completed'>): boolean {
  const slotted = Object.values(log.slots).filter(Boolean)
  return slotted.length === 3 && slotted.every((id) => log.completed.includes(id as string))
}

/** A Compendium entry: one routine (a task shape) ever created, with how
 *  many times it was completed, so it can be summoned again. */
export interface CompendiumEntry {
  key: string
  title: string
  stats: StatKey[]
  difficulty: Difficulty
  setting?: Task['setting']
  recurring?: Task['recurring']
  location?: string
  completions: number
}

/**
 * Build the Compendium from all tasks ever created plus the day logs.
 * Groups by title + stats (case-insensitive title), counts completions
 * from the day logs (so rollover never erases history), and sorts most
 * completed first. Tasks never leave state, so the catalogue is complete.
 */
export function buildCompendium(tasks: Task[], days: Record<string, DayLog>): CompendiumEntry[] {
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const counts = new Map<string, number>()
  const byKey = new Map<string, CompendiumEntry>()
  for (const t of tasks) {
    const key = `${t.title.trim().toLowerCase()}|${[...t.stats].sort().join(',')}`
    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        title: t.title,
        stats: [...t.stats],
        difficulty: t.difficulty,
        setting: t.setting,
        recurring: t.recurring,
        location: t.location,
        completions: 0,
      })
    }
  }
  for (const log of Object.values(days)) {
    for (const id of log.completed) {
      const task = byId.get(id)
      if (!task) continue
      const key = `${task.title.trim().toLowerCase()}|${[...task.stats].sort().join(',')}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
  // Tasks completed today but whose completion was undone never enter a
  // log; count currently-done tasks not already in a log as one each.
  for (const t of tasks) {
    if (!t.done || !t.doneDate) continue
    const key = `${t.title.trim().toLowerCase()}|${[...t.stats].sort().join(',')}`
    const inLog = Object.values(days).some((log) => log.completed.includes(t.id))
    if (!inLog) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const [key, n] of counts) {
    const entry = byKey.get(key)
    if (entry) entry.completions = n
  }
  return [...byKey.values()].sort((a, b) => b.completions - a.completions || a.title.localeCompare(b.title))
}

/** Tasks that happen at a given local spot (or all tasks when no spot). */
export function tasksAtLocation(tasks: Task[], locationId: string | null): Task[] {
  if (!locationId) return tasks
  return tasks.filter((t) => t.location === locationId)
}

/**
 * New Game+ head start: starting a new season adds NG_PLUS_HEAD_START_XP
 * to every stat (capped at NG_PLUS_MAX_XP so the bonus alone never
 * pushes a stat past rank 2) and increments the season counter. Nothing
 * is reset or lost — the bonus is a head start, not a wipe.
 */
export function newGamePlusXp(
  xp: Record<StatKey, number>,
): { xp: Record<StatKey, number>; bonus: number } {
  const next = { ...xp }
  for (const key of Object.keys(next) as StatKey[]) {
    // A head start only ever adds: low stats rise towards the cap, high
    // stats are untouched. It can never take XP away.
    next[key] = Math.max(next[key], Math.min(NG_PLUS_MAX_XP, next[key] + NG_PLUS_HEAD_START_XP))
  }
  return { xp: next, bonus: NG_PLUS_HEAD_START_XP }
}

/** Planned events coming up, nearest first. */
export function upcomingEvents(events: PlannedEvent[], today: string): PlannedEvent[] {
  return events.filter((e) => e.date >= today).sort((a, b) => a.date.localeCompare(b.date))
}

/** A location list with the built-in defaults filled in for old saves
 *  that predate locations. */
export function withDefaultLocations(locations: Location[] | undefined): Location[] {
  if (!locations || locations.length === 0) return [...DEFAULT_LOCATIONS]
  return locations
}

/* ---------------- Adult life / life stages ---------------- */

const SLOT_LABELS: Record<LifeStage, Record<Slot, string>> = {
  student: { morning: 'Morning', afternoon: 'Classes', evening: 'Evening' },
  'nine-to-five': { morning: 'Before work', afternoon: 'Work + lunch', evening: 'After work' },
  'shift-work': { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' },
  freelance: { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' },
  'carer-other': { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' },
}

/** The one place slot ids become words. No life stage means the original
 *  labels, exactly as before this feature existed. */
export function slotLabel(slot: Slot, lifeStage?: LifeStage): string {
  if (!lifeStage) return SLOTS.find((s) => s.key === slot)?.label ?? slot
  return SLOT_LABELS[lifeStage][slot]
}

export function isLifeStage(value: unknown): value is LifeStage {
  return typeof value === 'string' && LIFE_STAGES.some((s) => s.key === value)
}

/** Keep only real ISO weekdays, de-duplicated and Monday-first. An absent
 *  or malformed value falls back to Monday–Friday; an intentionally empty
 *  list stays empty (someone may have no fixed workdays). */
export function normalizeWorkdays(value: unknown): number[] {
  if (!Array.isArray(value)) return [...DEFAULT_WORKDAYS]
  return [...new Set(value.filter((d): d is number => Number.isInteger(d) && d >= 1 && d <= 7))].sort(
    (a, b) => a - b,
  )
}

/** ISO weekday for a date: Monday=1 … Sunday=7. */
export function isoWeekday(iso: string): number {
  const day = new Date(`${iso}T12:00:00`).getDay()
  return day === 0 ? 7 : day
}

export function isWorkday(iso: string, workdays?: number[]): boolean {
  return normalizeWorkdays(workdays).includes(isoWeekday(iso))
}

/** Light-touch framing for Today. Null when no life stage has been picked,
 *  so existing users see no new banner. Shift/freelance copy acknowledges
 *  variable hours instead of pretending a fixed pattern. */
export function dayFraming(
  lifeStage: LifeStage | undefined,
  iso: string,
  workdays?: number[],
): string | null {
  if (!lifeStage) return null
  if (lifeStage === 'shift-work') return 'Variable hours — shape the day around your shift.'
  if (lifeStage === 'freelance') return 'Variable hours — shape the day around the work you choose.'
  const work = isWorkday(iso, workdays)
  if (lifeStage === 'student') {
    return work ? 'Class day — small wins around your classes.' : 'Day off — the day is yours.'
  }
  if (lifeStage === 'nine-to-five') {
    return work ? 'Workday — small wins around the job.' : 'Day off — the day is yours.'
  }
  return work ? 'A fuller day — small wins still count.' : 'Day off — the day is yours.'
}

/** One-tap adult-life admin. These are ordinary Mementos requests with
 *  sensible defaults — deliberately no new system behind them. */
export interface AdultTemplate {
  id: string
  title: string
  stats: StatKey[]
  difficulty: Difficulty
  setting?: Task['setting']
  recurring?: Task['recurring']
  freeAction?: boolean
  location?: string
  blurb: string
}

export const ADULT_TEMPLATES: AdultTemplate[] = [
  { id: 'pay-bills', title: 'Pay bills', stats: ['proficiency'], difficulty: 'normal', setting: 'indoor', recurring: 'weekly', location: 'loc-home', blurb: 'Money admin, handled.' },
  { id: 'grocery-shop', title: 'Grocery shop', stats: ['proficiency'], difficulty: 'normal', setting: 'outdoor', recurring: 'weekly', blurb: 'Food in, week sorted.' },
  { id: 'laundry', title: 'Laundry', stats: ['proficiency'], difficulty: 'normal', setting: 'indoor', recurring: 'weekly', location: 'loc-home', blurb: 'Clean clothes, clear head.' },
  { id: 'book-appointment', title: 'Book an appointment', stats: ['knowledge'], difficulty: 'normal', setting: 'indoor', blurb: 'The call you keep putting off.' },
  { id: 'clean-flat', title: 'Clean the flat', stats: ['proficiency'], difficulty: 'normal', setting: 'indoor', recurring: 'weekly', location: 'loc-home', blurb: 'A home that helps you rest.' },
  { id: 'call-family', title: 'Call family', stats: ['kindness'], difficulty: 'normal', setting: 'indoor', freeAction: true, blurb: 'Quick, and it never uses a slot.' },
  { id: 'meal-prep', title: 'Meal prep', stats: ['proficiency'], difficulty: 'normal', setting: 'indoor', recurring: 'weekly', location: 'loc-home', blurb: 'Future you says thanks.' },
  { id: 'admin-hour', title: 'Admin hour', stats: ['proficiency'], difficulty: 'normal', setting: 'indoor', recurring: 'weekly', location: 'loc-home', blurb: 'Inbox, forms and loose ends.' },
]

export function taskInputFromTemplate(template: AdultTemplate): {
  title: string
  stats: StatKey[]
  difficulty: Difficulty
  setting?: Task['setting']
  recurring?: Task['recurring']
  freeAction?: boolean
  location?: string
} {
  return {
    title: template.title,
    stats: [...template.stats],
    difficulty: template.difficulty,
    setting: template.setting,
    recurring: template.recurring,
    freeAction: template.freeAction,
    location: template.location,
  }
}

/* ---------------- Sample day (first-run onboarding) ---------------- */

/** Example content for "Try a sample day": three tasks, one per slot,
 *  plus one sample Confidant — all deletable, all ordinary data. The
 *  afternoon task is tagged with the sample Confidant so the bond loop
 *  is visible from the first screen. Pure: takes the day and life stage,
 *  returns the additions; the caller merges them into state. With no
 *  life stage this is exactly the original sample day. */
export function sampleDay(
  today: string,
  lifeStage?: LifeStage,
): { tasks: Task[]; confidants: Confidant[] } {
  const confidant: Confidant = {
    id: uid(),
    name: 'Maya',
    arcana: 'Lovers',
    colour: '#ff4fa3',
    rank: 1,
    points: 0,
    note:
      lifeStage === 'nine-to-five'
        ? 'Lunch walks and honest check-ins — she keeps me human during the week.'
        : 'Coffee on Saturdays — she keeps me honest.',
    memories: [],
    gates: [],
  }
  const byStage: Record<
    LifeStage | 'default',
    { title: string; stats: StatKey[]; slot: Slot; setting: Task['setting']; withConfidant?: boolean }[]
  > = {
    default: [
      { title: 'Go for a morning run', stats: ['guts'], slot: 'morning', setting: 'outdoor' },
      { title: 'Read 20 pages with Maya', stats: ['knowledge'], slot: 'afternoon', setting: 'indoor', withConfidant: true },
      { title: 'Cook something new', stats: ['proficiency'], slot: 'evening', setting: 'indoor' },
    ],
    student: [
      { title: 'Go for a morning run', stats: ['guts'], slot: 'morning', setting: 'outdoor' },
      { title: 'Revise with Maya', stats: ['knowledge'], slot: 'afternoon', setting: 'indoor', withConfidant: true },
      { title: 'Cook something new', stats: ['proficiency'], slot: 'evening', setting: 'indoor' },
    ],
    'nine-to-five': [
      { title: 'Gym before work', stats: ['guts'], slot: 'morning', setting: 'indoor' },
      { title: 'Walk at lunch with Maya', stats: ['kindness'], slot: 'afternoon', setting: 'outdoor', withConfidant: true },
      { title: 'Cook something proper', stats: ['proficiency'], slot: 'evening', setting: 'indoor' },
    ],
    'shift-work': [
      { title: 'Get outside before your shift', stats: ['guts'], slot: 'morning', setting: 'outdoor' },
      { title: 'Proper break — walk and eat with Maya', stats: ['kindness'], slot: 'afternoon', setting: 'outdoor', withConfidant: true },
      { title: 'Wind down after work', stats: ['proficiency'], slot: 'evening', setting: 'indoor' },
    ],
    freelance: [
      { title: 'Plan the day’s work', stats: ['proficiency'], slot: 'morning', setting: 'indoor' },
      { title: 'Deep-work block with Maya', stats: ['knowledge'], slot: 'afternoon', setting: 'indoor', withConfidant: true },
      { title: 'Log off and cook', stats: ['proficiency'], slot: 'evening', setting: 'indoor' },
    ],
    'carer-other': [
      { title: 'Go for a morning run', stats: ['guts'], slot: 'morning', setting: 'outdoor' },
      { title: 'Read 20 pages with Maya', stats: ['knowledge'], slot: 'afternoon', setting: 'indoor', withConfidant: true },
      { title: 'Cook something new', stats: ['proficiency'], slot: 'evening', setting: 'indoor' },
    ],
  }
  const tasks: Task[] = byStage[lifeStage ?? 'default'].map((item) => ({
    id: uid(),
    title: item.title,
    stats: item.stats,
    confidantId: item.withConfidant ? confidant.id : undefined,
    difficulty: 'normal',
    slot: item.slot,
    date: today,
    done: false,
    setting: item.setting,
  }))
  return { tasks, confidants: [confidant] }
}

/* ---------------- Deletes (pure state transitions) ---------------- */

/** Deleting is forgiving on purpose, like undo: earned XP and yen stay
 *  (real life does not take back a workout or a shift's pay). A deleted
 *  task is removed from every slot and completed list that references it. */
export function deleteTaskFromState(state: AppState, taskId: string): AppState {
  const days: Record<string, DayLog> = {}
  for (const [date, log] of Object.entries(state.days)) {
    const slots = { ...log.slots }
    for (const k of Object.keys(slots) as (keyof typeof slots)[]) {
      if (slots[k] === taskId) delete slots[k]
    }
    days[date] = { ...log, slots, completed: log.completed.filter((id) => id !== taskId) }
  }
  return { ...state, tasks: state.tasks.filter((t) => t.id !== taskId), days }
}

/** Deleting a Confidant clears the tag from their tasks (the tasks stay);
 *  memories and bond points go with the card. */
export function deleteConfidantFromState(state: AppState, confidantId: string): AppState {
  return {
    ...state,
    confidants: state.confidants.filter((c) => c.id !== confidantId),
    tasks: state.tasks.map((t) =>
      t.confidantId === confidantId ? { ...t, confidantId: undefined } : t,
    ),
  }
}

export function deleteDeadlineFromState(state: AppState, deadlineId: string): AppState {
  return { ...state, deadlines: state.deadlines.filter((d) => d.id !== deadlineId) }
}

export function deleteEventFromState(state: AppState, eventId: string): AppState {
  return { ...state, events: (state.events ?? []).filter((e) => e.id !== eventId) }
}

export function deleteDowntimeFromState(state: AppState, itemId: string): AppState {
  return { ...state, downtime: state.downtime.filter((d) => d.id !== itemId) }
}

/** Deleting a job removes the job and its uncompleted shifts (including
 *  their slot references). Completed shifts stay — they are history, and
 *  their yen was already earned. */
export function deleteJobFromState(state: AppState, jobId: string): AppState {
  const shiftIds = state.tasks.filter((t) => t.jobId === jobId && !t.done).map((t) => t.id)
  let next: AppState = {
    ...state,
    tasks: state.tasks.filter((t) => !shiftIds.includes(t.id)),
    jobs: (state.jobs ?? []).filter((j) => j.id !== jobId),
  }
  for (const id of shiftIds) next = deleteTaskFromState(next, id)
  return next
}

/** Deleting a Calling Card target removes its steps too. */
export function deleteTargetFromState(state: AppState, targetId: string): AppState {
  return {
    ...state,
    targets: state.targets.filter((t) => t.id !== targetId),
    targetSteps: state.targetSteps.filter((s) => s.targetId !== targetId),
  }
}

/** Deleting a local spot clears it from any task tagged with it. */
export function deleteLocationFromState(state: AppState, locationId: string): AppState {
  return {
    ...state,
    locations: withDefaultLocations(state.locations).filter((l) => l.id !== locationId),
    tasks: state.tasks.map((t) => (t.location === locationId ? { ...t, location: undefined } : t)),
  }
}

/* ---------------- Fill my day ---------------- */

/** What "Fill my day" decided: which task goes into which empty slot. */
export interface FillResult {
  slots: Partial<Record<Slot, string>>
  filled: Slot[]
}

/**
 * Fill today's empty slots with open requests, sensibly:
 * - Never overwrites a slot that already has a task.
 * - Only open, unslotted, non-free tasks; nothing planned for tomorrow
 *   (it is already decided), nothing blocked by today's rain.
 * - Respects stat gates: a task tagged with a Confidant whose next rank
 *   is gated by a stat the user has not reached yet is skipped — its
 *   bond points would only pile up at the threshold.
 * - Soonest first: tasks with a planned date come before undated ones,
 *   earliest date first.
 * - Stats are spread across the day: each slot prefers a task that trains
 *   a stat nothing else today trains yet.
 * - On a picked life stage's workday, slots also prefer work-shaped tasks:
 *   energising before work, light at lunch, home/admin after work. Days
 *   off (and no life stage) fill exactly as before.
 * Pure — the caller applies `slots` to the day log and the tasks.
 */
export interface FillMyDayOptions {
  lifeStage?: LifeStage
  workdays?: number[]
}

/** How well a task fits a workday slot. Deliberately simple keyword/stat
 *  heuristics, not a scheduling engine: energising before work, light at
 *  lunch, home/admin/people after work. */
function workdaySlotScore(task: Task, slot: Slot): number {
  const title = task.title.toLowerCase()
  const has = (...words: string[]) => words.some((w) => title.includes(w))
  let score = 0
  if (slot === 'morning') {
    if (has('gym', 'run', 'walk', 'commute', 'prep', 'plan', 'outside', 'exercise')) score += 3
    if (task.stats.includes('guts')) score += 1
    if (task.stats.includes('proficiency')) score += 1
  } else if (slot === 'afternoon') {
    if (has('lunch', 'walk', 'coffee', 'call', 'read', 'break', 'stretch')) score += 3
    if (task.difficulty === 'normal') score += 1
    if (task.difficulty === 'hard') score -= 3
    if (task.stats.includes('kindness') || task.stats.includes('charm')) score += 1
  } else {
    if (has('cook', 'clean', 'laundry', 'family', 'admin', 'bills', 'meal', 'home', 'wind down')) score += 3
    if (task.stats.includes('proficiency') || task.stats.includes('kindness')) score += 1
    if (task.setting === 'indoor') score += 1
  }
  return score
}

export function fillMyDay(
  state: AppState,
  today: string,
  weather?: Weather,
  options: FillMyDayOptions = {},
): FillResult {
  const log = state.days[today] ?? { date: today, slots: {}, completed: [] }
  const emptySlots = SLOTS.map((s) => s.key).filter((k) => !log.slots[k])
  if (emptySlots.length === 0) return { slots: {}, filled: [] }
  const tomorrowLog = state.days[addDaysISO(today, 1)]
  const slottedToday = new Set(Object.values(log.slots).filter(Boolean) as string[])
  const plannedTomorrow = new Set(Object.values(tomorrowLog?.slots ?? {}).filter(Boolean) as string[])

  const usedStats = new Set<StatKey>()
  for (const id of slottedToday) {
    state.tasks.find((t) => t.id === id)?.stats.forEach((s) => usedStats.add(s))
  }

  const isGateBlocked = (t: Task): boolean => {
    if (!t.confidantId) return false
    const c = state.confidants.find((x) => x.id === t.confidantId)
    if (!c) return false
    const gate = gateForRank(c, c.rank + 1)
    return !!gate && statRank(state.xp[gate.stat]) < gate.statRank
  }

  const candidates = state.tasks
    .filter(
      (t) =>
        !t.done &&
        !t.autoJobShift &&
        !t.freeAction &&
        !slottedToday.has(t.id) &&
        !plannedTomorrow.has(t.id) &&
        !isOutdoorBlocked(t, weather) &&
        !isGateBlocked(t),
    )
    .sort((a, b) => {
      // Dated tasks first, earliest date first; undated tasks last.
      if (a.date && b.date) return a.date.localeCompare(b.date)
      if (a.date) return -1
      if (b.date) return 1
      return 0
    })

  const slots: Partial<Record<Slot, string>> = {}
  const filled: Slot[] = []
  // Workday shaping only kicks in once a life stage has been picked, so
  // existing users keep the original Fill my day exactly. Shift work and
  // freelance hours vary too much for a fixed before/lunch/after shape.
  const shapeForWorkday =
    !!options.lifeStage &&
    options.lifeStage !== 'shift-work' &&
    options.lifeStage !== 'freelance' &&
    isWorkday(today, options.workdays)
  for (const slot of emptySlots) {
    let best: Task | undefined
    let bestScore = -Infinity
    for (const t of candidates) {
      if (Object.values(slots).includes(t.id)) continue
      const newStats = t.stats.filter((s) => !usedStats.has(s)).length
      const score = newStats * 2 + (shapeForWorkday ? workdaySlotScore(t, slot) : 0)
      if (score > bestScore) {
        best = t
        bestScore = score
      }
    }
    if (!best) break
    slots[slot] = best.id
    filled.push(slot)
    best.stats.forEach((s) => usedStats.add(s))
  }
  return { slots, filled }
}

/* ---------------- XP per day (weekly chart) ---------------- */

/** One day of the progress chart: XP earned and tasks finished. */
export interface DayXp {
  date: string // YYYY-MM-DD
  xp: number
  tasks: number
}

/**
 * XP earned on each of the last `days` days (oldest first), from the
 * completion history: day-log completions (task XP, with that day's
 * weather and the Confidant as they are now), finished downtime (+1
 * each), and cleared Calling Card targets (+3 each). Days with nothing
 * are 0 — a rest day, not a failure. Mementos floor bonuses are weekly,
 * not daily, so they are not attributed to a single day. Deleted tasks
 * cannot be priced any more, so their completions are skipped.
 */
export function xpByDay(state: AppState, days: number, today: string): DayXp[] {
  const byId = new Map(state.tasks.map((t) => [t.id, t]))
  const out: DayXp[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = addDaysISO(today, -i)
    const log = state.days[date]
    let xp = 0
    let tasks = 0
    if (log) {
      for (const id of log.completed) {
        const task = byId.get(id)
        if (!task) continue
        const confidant = task.confidantId
          ? state.confidants.find((c) => c.id === task.confidantId)
          : undefined
        const gains = taskXp(task, { weather: log.weather, confidant })
        xp += Object.values(gains).reduce((sum, v) => sum + (v ?? 0), 0)
        tasks += 1
      }
    }
    for (const d of state.downtime) {
      if (d.done && d.doneDate === date) {
        xp += 1
        tasks += 1
      }
    }
    for (const t of state.targets) {
      if (t.status === 'cleared' && t.clearedDate === date) xp += TARGET_CLEAR_XP
    }
    out.push({ date, xp, tasks })
  }
  return out
}

/* ---------------- Undo for deletes ---------------- */

/**
 * Undo is a restore, not a snapshot: each delete captures exactly what
 * it removed (the item, where it sat, and what referenced it), and the
 * restore puts only that back. Anything done in the meantime is left
 * alone — a slot that filled up while the toast was showing is never
 * clobbered, and a task that no longer exists is never re-created.
 */

export interface TaskDeleteCapture {
  task: Task
  index: number
  slotRefs: { date: string; slot: Slot }[]
  completedDates: string[]
}

export function captureTaskDelete(state: AppState, taskId: string): TaskDeleteCapture | null {
  const index = state.tasks.findIndex((t) => t.id === taskId)
  if (index < 0) return null
  const task = state.tasks[index]
  const slotRefs: { date: string; slot: Slot }[] = []
  const completedDates: string[] = []
  for (const [date, log] of Object.entries(state.days)) {
    for (const [slot, id] of Object.entries(log.slots)) {
      if (id === taskId) slotRefs.push({ date, slot: slot as Slot })
    }
    if (log.completed.includes(taskId)) completedDates.push(date)
  }
  return { task, index, slotRefs, completedDates }
}

export function restoreTaskFromState(state: AppState, capture: TaskDeleteCapture): AppState {
  if (state.tasks.some((t) => t.id === capture.task.id)) return state
  const tasks = [...state.tasks]
  tasks.splice(Math.min(capture.index, tasks.length), 0, capture.task)
  const days: Record<string, DayLog> = { ...state.days }
  for (const { date, slot } of capture.slotRefs) {
    const log = days[date]
    if (!log) continue
    if (log.slots[slot] && log.slots[slot] !== capture.task.id) continue
    days[date] = { ...log, slots: { ...log.slots, [slot]: capture.task.id } }
  }
  for (const date of capture.completedDates) {
    const log = days[date]
    if (!log || log.completed.includes(capture.task.id)) continue
    days[date] = { ...log, completed: [...log.completed, capture.task.id] }
  }
  return { ...state, tasks, days }
}

export interface ConfidantDeleteCapture {
  confidant: Confidant
  index: number
  taggedTaskIds: string[]
}

export function captureConfidantDelete(state: AppState, confidantId: string): ConfidantDeleteCapture | null {
  const index = state.confidants.findIndex((c) => c.id === confidantId)
  if (index < 0) return null
  return {
    confidant: state.confidants[index],
    index,
    taggedTaskIds: state.tasks.filter((t) => t.confidantId === confidantId).map((t) => t.id),
  }
}

export function restoreConfidantFromState(state: AppState, capture: ConfidantDeleteCapture): AppState {
  if (state.confidants.some((c) => c.id === capture.confidant.id)) return state
  const confidants = [...state.confidants]
  confidants.splice(Math.min(capture.index, confidants.length), 0, capture.confidant)
  return {
    ...state,
    confidants,
    tasks: state.tasks.map((t) =>
      capture.taggedTaskIds.includes(t.id) && !t.confidantId
        ? { ...t, confidantId: capture.confidant.id }
        : t,
    ),
  }
}

export interface TargetDeleteCapture {
  target: Target
  index: number
  steps: TargetStep[]
}

export function captureTargetDelete(state: AppState, targetId: string): TargetDeleteCapture | null {
  const index = state.targets.findIndex((t) => t.id === targetId)
  if (index < 0) return null
  return {
    target: state.targets[index],
    index,
    steps: state.targetSteps.filter((s) => s.targetId === targetId),
  }
}

export function restoreTargetFromState(state: AppState, capture: TargetDeleteCapture): AppState {
  if (state.targets.some((t) => t.id === capture.target.id)) return state
  const targets = [...state.targets]
  targets.splice(Math.min(capture.index, targets.length), 0, capture.target)
  return {
    ...state,
    targets,
    targetSteps: [
      ...state.targetSteps,
      ...capture.steps.filter((s) => !state.targetSteps.some((x) => x.id === s.id)),
    ],
  }
}

/** Deadlines carry no references, so the item itself is the capture:
 *  restore just puts it back, sorted by date. */
export function restoreDeadlineFromState(state: AppState, deadline: Deadline): AppState {
  if (state.deadlines.some((d) => d.id === deadline.id)) return state
  return { ...state, deadlines: [...state.deadlines, deadline].sort((a, b) => a.date.localeCompare(b.date)) }
}


/* ---------------- Picker helpers ----------------
 * Pure choices behind the Persona picker components (src/components/
 * Pickers.tsx): quick date chips, which Arcana are already taken, and
 * stepper clamping. No React, so they are unit-tested directly. */

export interface DateQuickOption {
  key: string
  label: string
  /** ISO date (YYYY-MM-DD) the chip selects. */
  date: string
}

/** Quick date choices relative to `today`: Today, Tomorrow, +3, +7. */
export function dateQuickOptions(today: string): DateQuickOption[] {
  return [
    { key: 'today', label: 'Today', date: today },
    { key: 'tomorrow', label: 'Tomorrow', date: addDaysISO(today, 1) },
    { key: 'plus-3', label: '+3 days', date: addDaysISO(today, 3) },
    { key: 'plus-7', label: '+7 days', date: addDaysISO(today, 7) },
  ]
}

/** Arcana already held by an existing Confidant, de-duplicated, in the
 *  order the Confidants appear. The Arcana grid marks these "Taken"
 *  but still allows picking one — the old dropdown allowed it too. */
export function takenArcana(confidants: Pick<Confidant, 'arcana'>[]): string[] {
  return [...new Set(confidants.map((c) => c.arcana))]
}

/** One stepper tap, clamped to [min, max] so a rank picker can never
 *  step outside the ranks that exist. */
export function clampStep(value: number, min: number, max: number, delta: number): number {
  return Math.min(max, Math.max(min, value + delta))
}

/* ---------------- Presets, currencies, full-time jobs ----------------
 * Presets make adding a job picking, not typing. Currencies are labels:
 * amounts keep their existing mechanics, balances are kept per currency,
 * and nothing is ever converted. Full-time jobs auto-create their shifts
 * (Mon–Fri, afternoon slot by default) over a rolling window, with
 * annual-leave / half-day exceptions per date. */

function normalizeStringPresets(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(trimmed)
  }
  return out
}

function normalizeCurrencyPresets(value: unknown): CurrencyPreset[] {
  if (!Array.isArray(value)) return DEFAULT_PRESETS.currencies.map((c) => ({ ...c }))
  const seen = new Set<string>()
  const out: CurrencyPreset[] = []
  for (const item of value) {
    if (!item || typeof item !== 'object') continue
    const { code, symbol } = item as Partial<CurrencyPreset>
    if (typeof code !== 'string' || typeof symbol !== 'string') continue
    const cleanCode = code.trim().toUpperCase()
    const cleanSymbol = symbol.trim()
    if (!/^[A-Z]{3}$/.test(cleanCode) || !cleanSymbol || seen.has(cleanCode)) continue
    seen.add(cleanCode)
    out.push({ code: cleanCode, symbol: cleanSymbol })
  }
  return out
}

/** Old saves have no presets at all: they get the seeded currencies and
 *  empty workplace/role lists. Malformed entries are dropped, duplicates
 *  (case-insensitive for names, by code for currencies) collapse. An
 *  explicitly emptied currency list stays empty — the job form falls
 *  back to yen. */
export function normalizePresets(value: unknown): Presets {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      workplaces: [],
      roles: [],
      currencies: DEFAULT_PRESETS.currencies.map((c) => ({ ...c })),
    }
  }
  const p = value as Partial<Presets>
  return {
    workplaces: normalizeStringPresets(p.workplaces),
    roles: normalizeStringPresets(p.roles),
    currencies: normalizeCurrencyPresets(p.currencies),
  }
}

/** Add a value to a preset list (trimmed, no case-insensitive dupes). */
export function addPresetValue(list: string[], value: string): string[] {
  const trimmed = value.trim()
  if (!trimmed) return list
  if (list.some((item) => item.toLowerCase() === trimmed.toLowerCase())) return list
  return [...list, trimmed]
}

/** The currency a job pays in. Old jobs have none: yen, as before. */
export function jobCurrency(job: Pick<Job, 'currency'>): string {
  return job.currency?.trim().toUpperCase() || 'JPY'
}

export function currencySymbol(code: string, presets?: Presets): string {
  const clean = code.trim().toUpperCase()
  const found =
    presets?.currencies.find((c) => c.code === clean) ??
    DEFAULT_PRESETS.currencies.find((c) => c.code === clean)
  return found?.symbol ?? `${clean} `
}

/** "£500", "¥5,000", "CHF 500" for a currency with no known symbol. */
export function formatMoney(amount: number, code: string, presets?: Presets): string {
  const shown = amount.toLocaleString('en-GB', { maximumFractionDigits: 2 })
  return `${currencySymbol(code, presets)}${shown}`
}

/** Pay balances by currency: the yen balance plus per-currency balances.
 *  Only positive balances, yen first. Never converted or summed across
 *  currencies — £500 + ¥5,000 is not a number. */
export function payBalances(state: Pick<AppState, 'yen' | 'balances'>): { code: string; amount: number }[] {
  const out: { code: string; amount: number }[] = []
  if ((state.yen ?? 0) > 0) out.push({ code: 'JPY', amount: state.yen ?? 0 })
  for (const [code, amount] of Object.entries(state.balances ?? {})) {
    const clean = code.trim().toUpperCase()
    if (clean === 'JPY' || typeof amount !== 'number' || !(amount > 0)) continue
    out.push({ code: clean, amount })
  }
  return out
}

/** Credit a completed shift's pay to the right balance. */
export function creditPay(
  state: Pick<AppState, 'yen' | 'balances'>,
  amount: number,
  code: string,
): { yen: number; balances: Record<string, number> } {
  const clean = code.trim().toUpperCase() || 'JPY'
  if (clean === 'JPY') return { yen: (state.yen ?? 0) + amount, balances: { ...(state.balances ?? {}) } }
  const balances = { ...(state.balances ?? {}) }
  balances[clean] = (balances[clean] ?? 0) + amount
  return { yen: state.yen ?? 0, balances }
}

/** How many days ahead full-time shifts are auto-created. Topped up on
 *  load, so the window rolls forward as days pass. */
export const FULL_TIME_WINDOW_DAYS = 28

export function jobExceptionFor(job: Pick<Job, 'exceptions'>, date: string): JobException | undefined {
  return (job.exceptions ?? []).find((e) => e.date === date)
}

/** The shift a full-time job should have on a date, or null for a
 *  non-workday / annual-leave day. Half days pay half (rounded). */
export function fullTimeShiftFor(
  job: Job,
  date: string,
): { slot: Slot; pay: number } | null {
  if (job.kind !== 'full-time') return null
  if (!normalizeWorkdays(job.workdays).includes(isoWeekday(date))) return null
  const exception = jobExceptionFor(job, date)
  if (exception?.kind === 'annual-leave') return null
  if (exception?.kind === 'half-day') {
    return { slot: exception.half ?? 'afternoon', pay: Math.round(job.yenPerShift / 2) }
  }
  return { slot: job.slot ?? 'afternoon', pay: job.yenPerShift }
}

function shiftTitle(job: Job, exception?: JobException): string {
  const base = `${job.title} workday`
  if (exception?.kind === 'half-day') return `${base} (half day)`
  return base
}

/**
 * Top up auto-created shifts for every full-time job over the next
 * FULL_TIME_WINDOW_DAYS days (today included). Idempotent: a date that
 * already has its shift is left alone unless an exception moved it, and
 * completed shifts are never touched (no clawing back pay or history).
 * Annual leave removes that date's uncompleted auto shift; a half day
 * moves it and halves its pay. If the target slot is already taken by
 * another task, the shift is still created for that date but does not
 * steal the slot. Returns the same state object when nothing changed,
 * so callers can run it on every load without churn.
 */
export function ensureFullTimeShifts(state: AppState, today: string): AppState {
  const jobs = (state.jobs ?? []).filter((j) => j.kind === 'full-time')
  if (jobs.length === 0) return state
  let tasks = state.tasks
  let days = state.days
  let changed = false

  const setSlotRef = (date: string, slot: Slot, taskId: string | null) => {
    const log = days[date] ?? { date, slots: {}, completed: [] }
    const slots = { ...log.slots }
    if (taskId === null) {
      if (slots[slot] === undefined) return
      delete slots[slot]
    } else {
      if (slots[slot] === taskId) return
      if (slots[slot]) return // never steal another task's slot
      slots[slot] = taskId
    }
    days = { ...days, [date]: { ...log, slots } }
    changed = true
  }

  for (const job of jobs) {
    for (let i = 0; i < FULL_TIME_WINDOW_DAYS; i++) {
      const date = addDaysISO(today, i)
      const wanted = fullTimeShiftFor(job, date)
      const existing = tasks.find((t) => t.jobId === job.id && t.date === date && t.autoJobShift)
      if (!wanted) {
        // Annual leave / non-workday: remove the uncompleted auto shift.
        if (existing && !existing.done) {
          tasks = tasks.filter((t) => t.id !== existing.id)
          changed = true
          const log = days[date]
          if (log) {
            for (const slot of Object.keys(log.slots) as Slot[]) {
              if (log.slots[slot] === existing.id) setSlotRef(date, slot, null)
            }
          }
        }
        continue
      }
      const exception = jobExceptionFor(job, date)
      if (!existing) {
        const task: Task = {
          id: uid(),
          title: shiftTitle(job, exception),
          stats: [...job.stats],
          difficulty: 'normal',
          slot: wanted.slot,
          date,
          done: false,
          jobId: job.id,
          yen: wanted.pay,
          currency: jobCurrency(job),
          autoJobShift: true,
        }
        tasks = [...tasks, task]
        changed = true
        setSlotRef(date, wanted.slot, task.id)
      } else if (!existing.done) {
        // Exception added/removed since creation: move + reprice it.
        if (
          existing.slot !== wanted.slot ||
          existing.yen !== wanted.pay ||
          existing.title !== shiftTitle(job, exception) ||
          existing.currency !== jobCurrency(job)
        ) {
          const oldSlot = existing.slot
          tasks = tasks.map((t) =>
            t.id === existing.id
              ? { ...t, slot: wanted.slot, yen: wanted.pay, title: shiftTitle(job, exception), currency: jobCurrency(job) }
              : t,
          )
          changed = true
          if (oldSlot && oldSlot !== wanted.slot) {
            const log = days[date]
            if (log?.slots[oldSlot] === existing.id) setSlotRef(date, oldSlot, null)
          }
          setSlotRef(date, wanted.slot, existing.id)
        } else {
          setSlotRef(date, wanted.slot, existing.id)
        }
      }
    }
  }
  if (!changed) return state
  return { ...state, tasks, days }
}

/** True for an auto-created full-time shift whose day has not arrived —
 *  hidden from request lists so 4 weeks of workdays don't flood them. */
export function isFutureAutoShift(task: Pick<Task, 'autoJobShift' | 'date'>, today: string): boolean {
  return !!task.autoJobShift && !!task.date && task.date > today
}

/** Next auto shift date for a full-time job (today or later), if any. */
export function nextShiftDate(state: Pick<AppState, 'tasks'>, jobId: string, today: string): string | null {
  const dates = state.tasks
    .filter((t) => t.jobId === jobId && t.autoJobShift && !t.done && t.date && t.date >= today)
    .map((t) => t.date as string)
    .sort()
  return dates[0] ?? null
}
