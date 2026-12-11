// Weekly review + trophies: pure aggregation over AppState, no React,
// no storage. Everything derives from the history the app already
// keeps (day logs, doneDates, clearedDates, lastSeenDate) plus the
// dated `moments` recorded from this batch onward. Where history
// cannot answer (e.g. Confidant rank-ups before moments existed) the
// review says so through its shape rather than inventing numbers.
//
// Guardrails: trophies celebrate only. No streak resets, no guilt
// copy, no leaderboards. A missed day pauses a chain; it never
// breaks one.

import { isAllOutAttack, statRank, TARGET_CLEAR_XP, taskXp } from './logic'
import {
  addDaysISO,
  STATS,
  type AppState,
  type Moment,
  type MomentKind,
  type Slot,
  type StatKey,
} from './types'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export function isISODate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value)
}

const MOMENT_KINDS: MomentKind[] = [
  'all-out-attack',
  'fusion',
  'confidant-rank-up',
  'calling-card-sent',
  'midnight-egg',
]

/** Keep only well-formed moments; anything else in an old/imported
 *  blob is dropped rather than crashing the review. Capped so the
 *  synced blob cannot grow without bound. */
export function normalizeMoments(value: unknown): Moment[] {
  if (!Array.isArray(value)) return []
  const out: Moment[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const { date, kind } = entry as { date?: unknown; kind?: unknown }
    if (isISODate(date) && MOMENT_KINDS.includes(kind as MomentKind)) {
      out.push({ date, kind: kind as MomentKind })
    }
  }
  return out.slice(-500)
}

export function withMoment(state: AppState, kind: MomentKind, date: string): Moment[] {
  return normalizeMoments([...(state.moments ?? []), { date, kind }])
}

/** Earned trophies map, or undefined when the save predates trophies
 *  (the backfill signal). Unknown ids are kept — a future trophy id
 *  in a synced blob must not be silently deleted by an older build. */
export function normalizeTrophies(value: unknown): Record<string, string> | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const out: Record<string, string> = {}
  for (const [id, date] of Object.entries(value as Record<string, unknown>)) {
    if (id && isISODate(date)) out[id] = date
  }
  return out
}

/* ---------------- shared history helpers ---------------- */

interface Completion {
  date: string
  taskId: string
}

/** Every recorded task completion, oldest first, from the day logs.
 *  Deleted tasks still count as completions (they happened); they
 *  just cannot be priced for XP any more. */
export function completions(state: AppState): Completion[] {
  const out: Completion[] = []
  for (const [date, log] of Object.entries(state.days)) {
    if (!isISODate(date) || !log || !Array.isArray(log.completed)) continue
    for (const taskId of new Set(log.completed)) out.push({ date, taskId })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Dates with any recorded activity: a completion, finished downtime
 *  or a cleared Calling Card. Rest days are simply absent. */
export function activeDates(state: AppState): string[] {
  const dates = new Set<string>()
  for (const c of completions(state)) dates.add(c.date)
  for (const d of state.downtime) if (d.done && isISODate(d.doneDate)) dates.add(d.doneDate)
  for (const t of state.targets) {
    if (t.status === 'cleared' && isISODate(t.clearedDate)) dates.add(t.clearedDate)
  }
  return [...dates].sort()
}

function xpByStatForRange(
  state: AppState,
  from: string,
  to: string,
): Record<StatKey, number> {
  const byId = new Map(state.tasks.map((t) => [t.id, t]))
  const out = Object.fromEntries(STATS.map((s) => [s.key, 0])) as Record<StatKey, number>
  for (const [date, log] of Object.entries(state.days)) {
    if (!isISODate(date) || date < from || date > to || !log) continue
    for (const id of new Set(log.completed ?? [])) {
      const task = byId.get(id)
      if (!task) continue
      const confidant = task.confidantId
        ? state.confidants.find((c) => c.id === task.confidantId)
        : undefined
      const gains = taskXp(task, { weather: log.weather, confidant })
      for (const [key, value] of Object.entries(gains)) {
        out[key as StatKey] += value ?? 0
      }
    }
  }
  for (const d of state.downtime) {
    if (d.done && isISODate(d.doneDate) && d.doneDate >= from && d.doneDate <= to) {
      out[d.stat] += 1
    }
  }
  for (const t of state.targets) {
    if (
      t.status === 'cleared' &&
      isISODate(t.clearedDate) &&
      t.clearedDate >= from &&
      t.clearedDate <= to
    ) {
      out[t.rewardStat] += TARGET_CLEAR_XP
    }
  }
  return out
}

/* ---------------- weekly review ---------------- */

export interface WeeklyReview {
  /** Inclusive ISO range: the last 7 days ending today. */
  from: string
  to: string
  tasksCompleted: number
  /** Same count for the 7 days before, for week-over-week deltas. */
  previousTasksCompleted: number
  xpByStat: Record<StatKey, number>
  previousXpTotal: number
  xpTotal: number
  /** Distinct Confidants with a tagged completion or a last-seen date
   *  inside the window. */
  confidantsSeen: number
  /** Recorded rank-up moments in the window (moments only exist from
   *  the trophies batch onward — older rank-ups are not invented). */
  confidantRankUps: number
  callingCardsSent: number
  callingCardsCleared: number
  jobsWorked: number
  /** Earnings per currency code. Never converted, never summed. */
  earnings: { code: string; amount: number }[]
  /** The day with the most XP (ties: most tasks, then earliest). */
  bestDay: { date: string; xp: number; tasks: number } | null
  allOutAttacks: number
  fusions: number
  activeDays: number
  /** True when nothing at all happened in the window. */
  isEmpty: boolean
}

function reviewWindow(state: AppState, from: string, to: string) {
  const byId = new Map(state.tasks.map((t) => [t.id, t]))
  const inRange = (date: string) => date >= from && date <= to
  const done = completions(state).filter((c) => inRange(c.date))
  const xpByStat = xpByStatForRange(state, from, to)
  const xpTotal = Object.values(xpByStat).reduce((sum, v) => sum + v, 0)

  const seen = new Set<string>()
  for (const c of done) {
    const task = byId.get(c.taskId)
    if (task?.confidantId) seen.add(task.confidantId)
  }
  for (const confidant of state.confidants) {
    if (isISODate(confidant.lastSeenDate) && inRange(confidant.lastSeenDate)) {
      seen.add(confidant.id)
    }
  }

  const moments = normalizeMoments(state.moments).filter((m) => inRange(m.date))
  const sentFromMoments = moments.filter((m) => m.kind === 'calling-card-sent').length
  const sentFromTargets = state.targets.filter(
    (t) => isISODate(t.createdAt?.slice(0, 10)) && inRange(t.createdAt.slice(0, 10)),
  ).length

  let jobsWorked = 0
  const earningsByCode = new Map<string, number>()
  for (const c of done) {
    const task = byId.get(c.taskId)
    if (!task?.jobId) continue
    jobsWorked += 1
    const amount = task.yen ?? 0
    if (amount > 0) {
      const code = (task.currency ?? 'JPY').toUpperCase()
      earningsByCode.set(code, (earningsByCode.get(code) ?? 0) + amount)
    }
  }

  let allOutAttacks = 0
  for (const [date, log] of Object.entries(state.days)) {
    if (isISODate(date) && inRange(date) && log && isAllOutAttack(log)) allOutAttacks += 1
  }

  const fusionsFromTasks = state.tasks.filter(
    (t) => (t.fusedFrom?.length ?? 0) > 0 && isISODate(t.date) && inRange(t.date),
  ).length
  const fusionsFromMoments = moments.filter((m) => m.kind === 'fusion').length

  // Best day by XP, using the same pricing as the XP chart.
  let bestDay: WeeklyReview['bestDay'] = null
  for (let i = 0; i < 7; i++) {
    const date = addDaysISO(from, i)
    if (date > to) break
    const dayXp = Object.values(xpByStatForRange(state, date, date)).reduce(
      (sum, v) => sum + v,
      0,
    )
    const dayTasks = done.filter((c) => c.date === date).length
    if (dayXp === 0 && dayTasks === 0) continue
    if (
      !bestDay ||
      dayXp > bestDay.xp ||
      (dayXp === bestDay.xp && dayTasks > bestDay.tasks)
    ) {
      bestDay = { date, xp: dayXp, tasks: dayTasks }
    }
  }

  return {
    tasksCompleted: done.length,
    xpByStat,
    xpTotal,
    confidantsSeen: seen.size,
    confidantRankUps: moments.filter((m) => m.kind === 'confidant-rank-up').length,
    // Moments and target createdAt describe the same sends once both
    // exist; take the larger rather than double-counting.
    callingCardsSent: Math.max(sentFromMoments, sentFromTargets),
    callingCardsCleared: state.targets.filter(
      (t) => t.status === 'cleared' && isISODate(t.clearedDate) && inRange(t.clearedDate),
    ).length,
    jobsWorked,
    earnings: [...earningsByCode.entries()]
      .map(([code, amount]) => ({ code, amount }))
      .sort((a, b) => a.code.localeCompare(b.code)),
    bestDay,
    allOutAttacks,
    fusions: Math.max(fusionsFromTasks, fusionsFromMoments),
    activeDays: activeDates(state).filter(inRange).length,
  }
}

/** The last 7 days ending `today`, with the previous 7 for deltas. */
export function weeklyReview(state: AppState, today: string): WeeklyReview {
  const from = addDaysISO(today, -6)
  const current = reviewWindow(state, from, today)
  const previous = reviewWindow(state, addDaysISO(today, -13), addDaysISO(today, -7))
  return {
    from,
    to: today,
    ...current,
    previousTasksCompleted: previous.tasksCompleted,
    previousXpTotal: previous.xpTotal,
    isEmpty:
      current.tasksCompleted === 0 &&
      current.xpTotal === 0 &&
      current.confidantsSeen === 0 &&
      current.callingCardsSent === 0 &&
      current.callingCardsCleared === 0 &&
      current.jobsWorked === 0 &&
      current.allOutAttacks === 0 &&
      current.fusions === 0,
  }
}

/* ---------------- trophies ---------------- */

export interface TrophyDef {
  id: string
  name: string
  condition: string
  icon: string
}

export const TROPHIES: TrophyDef[] = [
  { id: 'first-task', name: 'First Request', condition: 'Complete your first task.', icon: '★' },
  { id: 'tasks-10', name: 'Getting Going', condition: 'Complete 10 tasks.', icon: '✦' },
  { id: 'tasks-50', name: 'Request Regular', condition: 'Complete 50 tasks.', icon: '◆' },
  { id: 'tasks-100', name: 'Century of Requests', condition: 'Complete 100 tasks.', icon: '⬟' },
  { id: 'tasks-250', name: 'Mementos Legend', condition: 'Complete 250 tasks.', icon: '♛' },
  { id: 'all-out-attack', name: 'All-Out Attack', condition: 'Clear all three slots in one day.', icon: '⚔' },
  { id: 'first-fusion', name: 'First Fusion', condition: 'Fuse two routines in the Velvet Room.', icon: '☾' },
  { id: 'calling-card-sent', name: 'Calling Card Sent', condition: 'Send your first Calling Card.', icon: '✉' },
  { id: 'calling-card-cleared', name: 'Heart Stolen', condition: 'Clear a Calling Card target.', icon: '♥' },
  { id: 'confidant-rank-5', name: 'True Bond', condition: 'Reach Rank 5 with a Confidant.', icon: '♡' },
  { id: 'confidant-rank-10', name: 'Unbreakable Bond', condition: 'Reach Rank 10 with a Confidant.', icon: '❦' },
  { id: 'stat-rank-up', name: 'Rank Up', condition: 'Raise any social stat to Rank 2.', icon: '▲' },
  { id: 'stat-max', name: 'MAX RANK', condition: 'Raise any social stat to Rank 5.', icon: '♜' },
  { id: 'balanced-week', name: 'Balanced Week', condition: 'Gain XP in all five stats within one week.', icon: '✿' },
  { id: 'active-days-7', name: 'Seven-Day Chain', condition: 'Be active on 7 different days — rest days just pause the chain.', icon: '⛓' },
  { id: 'active-days-30', name: 'Thirty-Day Chain', condition: 'Be active on 30 different days, whenever they happen.', icon: '⚓' },
  { id: 'job-each-slot', name: 'Every Shift', condition: 'Work a job shift in each of the three slots.', icon: '⚒' },
  { id: 'first-pay', name: 'First Payday', condition: 'Earn pay from a job shift.', icon: '¥' },
  { id: 'mementos-floor', name: 'Depth Cleared', condition: 'Clear a Mementos floor.', icon: '▼' },
  { id: 'downtime-5', name: 'Well Rested', condition: 'Finish 5 downtime items.', icon: '☕' },
  { id: 'new-game-plus', name: 'New Game+', condition: 'Start a new season.', icon: '↻' },
  { id: 'midnight-egg', name: 'After Midnight', condition: 'Witness a midnight easter egg at the real midnight.', icon: '☀' },
]

export interface TrophyOptions {
  /** Date a midnight egg was witnessed outside AppState moments
   *  (the once-per-night localStorage marks), if any. */
  eggWitnessedDate?: string | null
}

/**
 * Which trophies the current state has earned, mapped to the earliest
 * evidence date we can prove (or `today` when the moment itself was
 * never dated, e.g. a stat rank reached before trophies existed).
 * Pure: the caller decides whether to award silently (backfill) or
 * celebrate (newly earned).
 */
export function earnedTrophies(
  state: AppState,
  today: string,
  opts: TrophyOptions = {},
): Record<string, string> {
  const out: Record<string, string> = {}
  const done = completions(state)
  const moments = normalizeMoments(state.moments)
  const momentDate = (kind: MomentKind) =>
    moments.filter((m) => m.kind === kind).map((m) => m.date).sort()[0]

  if (done.length >= 1) out['first-task'] = done[0].date
  for (const [id, count] of [
    ['tasks-10', 10],
    ['tasks-50', 50],
    ['tasks-100', 100],
    ['tasks-250', 250],
  ] as const) {
    if (done.length >= count) out[id] = done[count - 1].date
  }

  const aoaDates = Object.entries(state.days)
    .filter(([date, log]) => isISODate(date) && log && isAllOutAttack(log))
    .map(([date]) => date)
    .sort()
  const aoaDate = [aoaDates[0], momentDate('all-out-attack')].filter(Boolean).sort()[0]
  if (aoaDate) out['all-out-attack'] = aoaDate

  const fusedDates = state.tasks
    .filter((t) => (t.fusedFrom?.length ?? 0) > 0 && isISODate(t.date))
    .map((t) => t.date as string)
    .sort()
  const fusionDate = [fusedDates[0], momentDate('fusion')].filter(Boolean).sort()[0]
  if (fusionDate) out['first-fusion'] = fusionDate

  const sentDates = state.targets
    .map((t) => t.createdAt?.slice(0, 10))
    .filter(isISODate)
    .sort()
  const sentDate = [sentDates[0], momentDate('calling-card-sent')].filter(Boolean).sort()[0]
  if (sentDate) out['calling-card-sent'] = sentDate

  const clearedDates = state.targets
    .filter((t) => t.status === 'cleared' && isISODate(t.clearedDate))
    .map((t) => t.clearedDate as string)
    .sort()
  if (clearedDates[0]) out['calling-card-cleared'] = clearedDates[0]

  if (state.confidants.some((c) => c.rank >= 5)) out['confidant-rank-5'] = today
  if (state.confidants.some((c) => c.rank >= 10)) out['confidant-rank-10'] = today

  const ranks = STATS.map((s) => statRank(state.xp[s.key] ?? 0))
  if (ranks.some((r) => r >= 2)) out['stat-rank-up'] = today
  if (ranks.some((r) => r >= 5)) out['stat-max'] = today

  // Balanced week: any rolling 7-day window (ending on an active
  // date) with XP in every stat.
  for (const end of activeDates(state)) {
    const xp = xpByStatForRange(state, addDaysISO(end, -6), end)
    if (STATS.every((s) => xp[s.key] > 0)) {
      out['balanced-week'] = end
      break
    }
  }

  const active = activeDates(state)
  if (active.length >= 7) out['active-days-7'] = active[6]
  if (active.length >= 30) out['active-days-30'] = active[29]

  // Job shifts by slot: the day log's slot mapping is the record;
  // a completed shift's own slot field is the fallback.
  const byId = new Map(state.tasks.map((t) => [t.id, t]))
  const jobSlots = new Map<Slot, string>()
  let firstPayDate: string | undefined
  for (const [date, log] of Object.entries(state.days)) {
    if (!isISODate(date) || !log) continue
    for (const [slot, taskId] of Object.entries(log.slots ?? {})) {
      const task = taskId ? byId.get(taskId) : undefined
      if (task?.jobId && log.completed?.includes(task.id) && !jobSlots.has(slot as Slot)) {
        jobSlots.set(slot as Slot, date)
      }
    }
  }
  for (const c of done) {
    const task = byId.get(c.taskId)
    if (!task?.jobId) continue
    if (task.slot && !jobSlots.has(task.slot)) jobSlots.set(task.slot, c.date)
    if ((task.yen ?? 0) > 0 && !firstPayDate) firstPayDate = c.date
  }
  if (jobSlots.size >= 3) {
    out['job-each-slot'] = [...jobSlots.values()].sort().at(-1) as string
  }
  if (firstPayDate) out['first-pay'] = firstPayDate
  else if ((state.yen ?? 0) > 0 || Object.values(state.balances ?? {}).some((v) => v > 0)) {
    out['first-pay'] = today
  }

  if ((state.mementosFloors ?? 0) >= 1) out['mementos-floor'] = today

  const downtimeDates = state.downtime
    .filter((d) => d.done && isISODate(d.doneDate))
    .map((d) => d.doneDate as string)
    .sort()
  if (downtimeDates.length >= 5) out['downtime-5'] = downtimeDates[4]

  if ((state.seasonsCompleted ?? 0) >= 1) {
    out['new-game-plus'] = isISODate(state.lastSeasonStart) ? state.lastSeasonStart : today
  }

  const eggDate = [momentDate('midnight-egg'), opts.eggWitnessedDate ?? undefined]
    .filter(isISODate)
    .sort()[0]
  if (eggDate) out['midnight-egg'] = eggDate

  return out
}

/** Trophy ids earned by `state` but not yet recorded on it. */
export function newlyEarnedTrophies(
  state: AppState,
  today: string,
  opts: TrophyOptions = {},
): { id: string; date: string }[] {
  const recorded = state.trophies ?? {}
  return Object.entries(earnedTrophies(state, today, opts))
    .filter(([id]) => !recorded[id])
    .map(([id, date]) => ({ id, date }))
}
