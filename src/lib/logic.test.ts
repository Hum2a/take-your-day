import { describe, expect, it } from 'vitest'
import {
  ADULT_TEMPLATES,
  applyConfidantPoints,
  applyConfidantPointsWithGates,
  arcanaStat,
  buildCompendium,
  addPresetValue,
  clampStep,
  creditPay,
  ensureFullTimeShifts,
  formatMoney,
  fullTimeShiftFor,
  isFutureAutoShift,
  jobCurrency,
  nextShiftDate,
  normalizePresets,
  payBalances,
  captureConfidantDelete,
  captureTargetDelete,
  captureTaskDelete,
  confidantAbilities,
  confidantPointsFor,
  dateQuickOptions,
  dayFraming,
  daysSinceLastSeen,
  deleteConfidantFromState,
  deleteDeadlineFromState,
  deleteDowntimeFromState,
  deleteEventFromState,
  deleteJobFromState,
  deleteLocationFromState,
  deleteTargetFromState,
  deleteTaskFromState,
  fillMyDay,
  floorsCleared,
  hasRainBonus,
  isAllOutAttack,
  isConfidantStale,
  isLifeStage,
  isWorkday,
  isOutdoorBlocked,
  jobShiftRewards,
  newGamePlusXp,
  normalizeWorkdays,
  rankUpsFromXp,
  restoreConfidantFromState,
  restoreDeadlineFromState,
  restoreTargetFromState,
  restoreTaskFromState,
  rolloverRecurring,
  sampleDay,
  takenArcana,
  seasonForDate,
  slotLabel,
  statRank,
  targetIsComplete,
  taskInputFromTemplate,
  taskXp,
  tasksAtLocation,
  upcomingEvents,
  weeklyRecurringCompletions,
  withDefaultLocations,
  xpByDay,
  xpToNextRank,
} from './logic'
import type { AppState, Confidant, DayLog, Job, Task } from './types'
import { emptyState } from './types'

const baseXp = { knowledge: 0, guts: 0, charm: 0, kindness: 0, proficiency: 0 } as const

function confidant(over: Partial<Confidant> = {}): Confidant {
  return { id: 'c1', name: 'Test', arcana: 'Fool', colour: '#e60012', rank: 1, points: 0, note: '', ...over }
}

describe('stat ranks', () => {
  it('starts at rank 1 with 0 XP', () => {
    expect(statRank(0)).toBe(1)
  })
  it('ranks up every 10 XP', () => {
    expect(statRank(9)).toBe(1)
    expect(statRank(10)).toBe(2)
    expect(statRank(29)).toBe(3)
    expect(statRank(40)).toBe(5)
  })
  it('caps at rank 5', () => {
    expect(statRank(1000)).toBe(5)
    expect(xpToNextRank(1000)).toBe(0)
  })
  it('reports XP to the next rank', () => {
    expect(xpToNextRank(0)).toBe(10)
    expect(xpToNextRank(7)).toBe(3)
    expect(xpToNextRank(10)).toBe(10)
  })
})

describe('task XP', () => {
  it('gives +1 XP per tagged stat for a normal task', () => {
    expect(taskXp({ stats: ['knowledge', 'guts'], difficulty: 'normal' })).toEqual({
      knowledge: 1,
      guts: 1,
    })
  })
  it('gives +2 XP per tagged stat for a hard task', () => {
    expect(taskXp({ stats: ['charm'], difficulty: 'hard' })).toEqual({ charm: 2 })
  })
  it('detects a rank-up from a gain', () => {
    const before = { ...baseXp, knowledge: 9 }
    expect(rankUpsFromXp(before, { knowledge: 1 })).toEqual([{ key: 'knowledge', rank: 2 }])
    expect(rankUpsFromXp(before, { knowledge: 0 })).toEqual([])
  })
})

describe('Confidant points', () => {
  it('gives 0 points for an untagged task', () => {
    expect(confidantPointsFor({ stats: [], difficulty: 'normal' })).toBe(0)
  })
  it('gives +1 for a normal tagged task, +2 for hard', () => {
    expect(confidantPointsFor({ stats: [], difficulty: 'normal', confidantId: 'c1' })).toBe(1)
    expect(confidantPointsFor({ stats: [], difficulty: 'hard', confidantId: 'c1' })).toBe(2)
  })
  it('ranks up at 3 points and carries the remainder over', () => {
    const { confidant: next, rankedUp } = applyConfidantPoints(confidant({ points: 2 }), 2)
    expect(rankedUp).toBe(true)
    expect(next.rank).toBe(2)
    expect(next.points).toBe(1)
  })
  it('can rank up twice from a big gain', () => {
    const { confidant: next, rankedUp } = applyConfidantPoints(confidant(), 6)
    expect(rankedUp).toBe(true)
    expect(next.rank).toBe(3)
    expect(next.points).toBe(0)
  })
  it('caps at rank 10 and stops accumulating points', () => {
    const { confidant: next, rankedUp } = applyConfidantPoints(confidant({ rank: 10, points: 0 }), 5)
    expect(rankedUp).toBe(false)
    expect(next.rank).toBe(10)
    expect(next.points).toBe(0)
  })
})

describe('Arcana affinity', () => {
  it('maps Arcana to stats', () => {
    expect(arcanaStat('Strength')).toBe('guts')
    expect(arcanaStat('Lovers')).toBe('charm')
    expect(arcanaStat('Hierophant')).toBe('kindness')
    expect(arcanaStat('Magician')).toBe('knowledge')
  })
  it('defaults unknown Arcana to proficiency', () => {
    expect(arcanaStat('Something Made Up')).toBe('proficiency')
  })
  it('gives +1 affinity point when the task trains the Arcana stat', () => {
    const c = confidant({ arcana: 'Strength' })
    expect(confidantPointsFor({ stats: ['guts'], difficulty: 'normal', confidantId: 'c1' }, c)).toBe(2)
    expect(confidantPointsFor({ stats: ['knowledge'], difficulty: 'normal', confidantId: 'c1' }, c)).toBe(1)
  })
  it('gives +1 extra point from Deep Bond at rank 6', () => {
    const c = confidant({ arcana: 'Strength', rank: 6 })
    expect(confidantPointsFor({ stats: ['knowledge'], difficulty: 'normal', confidantId: 'c1' }, c)).toBe(2)
  })
})

describe('weather', () => {
  it('blocks outdoor tasks on rainy days only', () => {
    expect(isOutdoorBlocked({ setting: 'outdoor' }, 'rainy')).toBe(true)
    expect(isOutdoorBlocked({ setting: 'outdoor' }, 'sunny')).toBe(false)
    expect(isOutdoorBlocked({ setting: 'indoor' }, 'rainy')).toBe(false)
    expect(isOutdoorBlocked({}, 'rainy')).toBe(false)
  })
  it('gives indoor tasks a +1 rain bonus', () => {
    expect(hasRainBonus({ setting: 'indoor' }, 'rainy')).toBe(true)
    expect(hasRainBonus({ setting: 'outdoor' }, 'rainy')).toBe(false)
    expect(taskXp({ stats: ['knowledge'], difficulty: 'normal', setting: 'indoor' }, { weather: 'rainy' })).toEqual({
      knowledge: 2,
    })
    expect(taskXp({ stats: ['knowledge'], difficulty: 'normal', setting: 'outdoor' }, { weather: 'rainy' })).toEqual({
      knowledge: 1,
    })
  })
  it('keeps MVP XP unchanged with no weather passed', () => {
    expect(taskXp({ stats: ['knowledge'], difficulty: 'normal' })).toEqual({ knowledge: 1 })
  })
})

describe('Confidant abilities', () => {
  it('Training Partner gives +1 XP in the Arcana stat at rank 3', () => {
    const c = confidant({ arcana: 'Strength', rank: 3 })
    expect(
      taskXp({ stats: ['guts'], difficulty: 'normal' }, { confidant: c }),
    ).toEqual({ guts: 2 })
    expect(
      taskXp({ stats: ['knowledge'], difficulty: 'normal' }, { confidant: c }),
    ).toEqual({ knowledge: 1 })
  })
  it('Kindred gives +1 Arcana-stat XP on untagged tasks at rank 9', () => {
    const c = confidant({ arcana: 'Strength', rank: 9 })
    expect(
      taskXp({ stats: ['knowledge'], difficulty: 'normal' }, { confidant: c }),
    ).toEqual({ knowledge: 1, guts: 1 })
  })
  it('lists abilities by rank', () => {
    expect(confidantAbilities(confidant({ rank: 1 }))).toEqual([])
    expect(confidantAbilities(confidant({ rank: 3 }))).toHaveLength(1)
    expect(confidantAbilities(confidant({ rank: 6 }))).toHaveLength(2)
    expect(confidantAbilities(confidant({ rank: 9 }))).toHaveLength(3)
  })
})

describe('stat gates', () => {
  const gated = () =>
    confidant({
      rank: 3,
      points: 2,
      gates: [{ rank: 4, stat: 'charm', statRank: 3 }],
    })
  const ranks = { knowledge: 1, guts: 1, charm: 1, kindness: 1, proficiency: 1 } as const

  it('holds points at the threshold while the gate is unmet', () => {
    const { confidant: next, rankedUp, blockedByGate } = applyConfidantPointsWithGates(gated(), 1, ranks)
    expect(rankedUp).toBe(false)
    expect(next.rank).toBe(3)
    expect(next.points).toBe(3)
    expect(blockedByGate).toEqual({ rank: 4, stat: 'charm', statRank: 3 })
  })
  it('ranks up immediately once the gate stat is high enough', () => {
    const { confidant: next, rankedUp, blockedByGate } = applyConfidantPointsWithGates(gated(), 1, {
      ...ranks,
      charm: 3,
    })
    expect(rankedUp).toBe(true)
    expect(next.rank).toBe(4)
    expect(next.points).toBe(0)
    expect(blockedByGate).toBeNull()
  })
  it('does not gate rank-ups with no gate set', () => {
    const { confidant: next, rankedUp } = applyConfidantPointsWithGates(confidant({ points: 2 }), 1, ranks)
    expect(rankedUp).toBe(true)
    expect(next.rank).toBe(2)
  })
})

describe('recurring tasks and Mementos floors', () => {
  const recurring = (over: Partial<Task> = {}): Task => ({
    id: 't1',
    title: 'Tidy room',
    stats: ['proficiency'],
    difficulty: 'normal',
    done: true,
    doneDate: '2026-12-09',
    recurring: 'daily',
    ...over,
  })

  it('reopens daily tasks the next day, but not the same day', () => {
    expect(rolloverRecurring([recurring()], '2026-12-09', '2026-12-07')[0].done).toBe(true)
    expect(rolloverRecurring([recurring()], '2026-12-10', '2026-12-07')[0].done).toBe(false)
  })
  it('reopens weekly tasks only after the week turns', () => {
    // Done this week (Mon 7 Dec): still done on Thu 10 Dec.
    const thisWeek = recurring({ recurring: 'weekly', doneDate: '2026-12-08' })
    expect(rolloverRecurring([thisWeek], '2026-12-10', '2026-12-07')[0].done).toBe(true)
    // Done last week (Sun 6 Dec): open again in the new week.
    const lastWeek = recurring({ recurring: 'weekly', doneDate: '2026-12-06' })
    expect(rolloverRecurring([lastWeek], '2026-12-10', '2026-12-07')[0].done).toBe(false)
  })
  it('leaves one-off tasks alone', () => {
    const once = recurring({ recurring: 'none' })
    expect(rolloverRecurring([once], '2026-12-10', '2026-12-07')[0].done).toBe(true)
  })
  it('counts recurring completions from the day logs', () => {
    const days: Record<string, DayLog> = {
      '2026-12-07': { date: '2026-12-07', slots: {}, completed: ['t1'] },
      '2026-12-08': { date: '2026-12-08', slots: {}, completed: ['t1', 't2'] },
      '2026-12-06': { date: '2026-12-06', slots: {}, completed: ['t1'] },
    }
    const tasks = [recurring(), recurring({ id: 't2', recurring: 'none' })]
    expect(weeklyRecurringCompletions(days, tasks, '2026-12-07')).toBe(2)
    expect(floorsCleared(4)).toBe(0)
    expect(floorsCleared(5)).toBe(1)
    expect(floorsCleared(11)).toBe(2)
  })
})

describe('Calling Card targets', () => {
  it('is complete only when every step is done', () => {
    expect(targetIsComplete([])).toBe(false)
    expect(
      targetIsComplete([
        { id: 'a', targetId: 't', title: 'One', done: true },
        { id: 'b', targetId: 't', title: 'Two', done: false },
      ]),
    ).toBe(false)
    expect(
      targetIsComplete([
        { id: 'a', targetId: 't', title: 'One', done: true },
        { id: 'b', targetId: 't', title: 'Two', done: true },
      ]),
    ).toBe(true)
  })
})

describe('later tier: seasons', () => {
  it('maps months to calendar seasons', () => {
    expect(seasonForDate('2026-03-20')).toBe('spring')
    expect(seasonForDate('2026-07-01')).toBe('summer')
    expect(seasonForDate('2026-10-15')).toBe('autumn')
    expect(seasonForDate('2026-12-25')).toBe('winter')
    expect(seasonForDate('2027-01-10')).toBe('winter')
  })
})

describe('later tier: part-time jobs', () => {
  it('pays yen and trains the job stats', () => {
    const rewards = jobShiftRewards({ yenPerShift: 500, stats: ['proficiency', 'charm'] })
    expect(rewards).toEqual({ xp: { proficiency: 1, charm: 1 }, yen: 500 })
  })
  it('pays nothing for a job with no stats', () => {
    expect(jobShiftRewards({ yenPerShift: 0, stats: [] })).toEqual({ xp: {}, yen: 0 })
  })
})

describe('later tier: Confidant dimming', () => {
  it('counts whole days since last seen', () => {
    expect(daysSinceLastSeen({ lastSeenDate: '2026-12-01' }, '2026-12-10')).toBe(9)
    expect(daysSinceLastSeen({}, '2026-12-10')).toBeNull()
  })
  it('goes stale at 14 days, never for a brand-new Confidant', () => {
    expect(isConfidantStale({ lastSeenDate: '2026-11-26' }, '2026-12-10')).toBe(true)
    expect(isConfidantStale({ lastSeenDate: '2026-11-27' }, '2026-12-10')).toBe(false)
    expect(isConfidantStale({}, '2026-12-10')).toBe(false)
  })
})

describe('later tier: All-Out Attack', () => {
  it('triggers only when all three slots are filled and completed', () => {
    const log = { slots: { morning: 'a', afternoon: 'b', evening: 'c' }, completed: ['a', 'b', 'c'] }
    expect(isAllOutAttack(log)).toBe(true)
    expect(isAllOutAttack({ ...log, completed: ['a', 'b'] })).toBe(false)
    expect(isAllOutAttack({ slots: { morning: 'a' }, completed: ['a'] })).toBe(false)
    expect(isAllOutAttack({ slots: {}, completed: [] })).toBe(false)
  })
})

describe('later tier: Compendium', () => {
  it('groups routines by title + stats and counts completions from day logs', () => {
    const tasks: Task[] = [
      { id: 't1', title: 'Morning run', stats: ['guts'], difficulty: 'normal', done: false },
      { id: 't2', title: 'morning run', stats: ['guts'], difficulty: 'normal', done: false },
      { id: 't3', title: 'Read a book', stats: ['knowledge'], difficulty: 'normal', done: false },
    ]
    const days: Record<string, DayLog> = {
      '2026-12-09': { date: '2026-12-09', slots: {}, completed: ['t1', 't2'] },
      '2026-12-10': { date: '2026-12-10', slots: {}, completed: ['t1', 't3'] },
    }
    const entries = buildCompendium(tasks, days)
    expect(entries).toHaveLength(2)
    expect(entries[0].title).toBe('Morning run')
    expect(entries[0].completions).toBe(3)
    expect(entries[1].title).toBe('Read a book')
    expect(entries[1].completions).toBe(1)
  })
  it('is empty with no tasks', () => {
    expect(buildCompendium([], {})).toEqual([])
  })
})

describe('later tier: local spots', () => {
  const tasks: Task[] = [
    { id: 't1', title: 'Run', stats: ['guts'], difficulty: 'normal', done: false, location: 'loc-gym' },
    { id: 't2', title: 'Read', stats: ['knowledge'], difficulty: 'normal', done: false, location: 'loc-library' },
    { id: 't3', title: 'Call mum', stats: ['kindness'], difficulty: 'normal', done: false },
  ]
  it('filters tasks by spot, and returns all with no spot', () => {
    expect(tasksAtLocation(tasks, 'loc-gym').map((t) => t.id)).toEqual(['t1'])
    expect(tasksAtLocation(tasks, null)).toHaveLength(3)
    expect(tasksAtLocation(tasks, 'loc-park')).toEqual([])
  })
})

describe('later tier: New Game+', () => {
  it('adds the head start to every stat and caps it', () => {
    const before = { knowledge: 0, guts: 9, charm: 14, kindness: 40, proficiency: 2 }
    const { xp, bonus } = newGamePlusXp(before)
    expect(bonus).toBe(5)
    expect(xp).toEqual({ knowledge: 5, guts: 14, charm: 15, kindness: 40, proficiency: 7 })
  })
  it('never removes XP', () => {
    const before = { knowledge: 30, guts: 30, charm: 30, kindness: 30, proficiency: 30 }
    expect(newGamePlusXp(before).xp).toEqual(before)
  })
})

describe('later tier: planned events', () => {
  it('lists upcoming events nearest first and drops past ones', () => {
    const events = [
      { id: 'e1', title: 'Festival', date: '2026-12-20', createdAt: '' },
      { id: 'e2', title: 'Trip', date: '2026-12-12', createdAt: '' },
      { id: 'e3', title: 'Old', date: '2026-12-01', createdAt: '' },
    ]
    expect(upcomingEvents(events, '2026-12-10').map((e) => e.id)).toEqual(['e2', 'e1'])
  })
  it('fills in the default locations for old saves', () => {
    expect(withDefaultLocations(undefined).map((l) => l.name)).toContain('Gym')
    expect(withDefaultLocations([]).map((l) => l.name)).toContain('Library')
    const custom = [{ id: 'x', name: 'Beach', icon: '🏖', blurb: '' }]
    expect(withDefaultLocations(custom)).toEqual(custom)
  })
})

describe('usability: sample day', () => {
  it('seeds three tasks, one per slot, plus one sample Confidant', () => {
    const { tasks, confidants } = sampleDay('2026-12-10')
    expect(tasks).toHaveLength(3)
    expect(tasks.map((t) => t.slot).sort()).toEqual(['afternoon', 'evening', 'morning'])
    expect(tasks.every((t) => !t.done && t.stats.length === 1)).toBe(true)
    expect(confidants).toHaveLength(1)
    expect(confidants[0].name).toBeTruthy()
    expect(confidants[0].rank).toBe(1)
    // The afternoon task is tagged with the sample Confidant.
    expect(tasks.find((t) => t.slot === 'afternoon')?.confidantId).toBe(confidants[0].id)
    // Every id is unique.
    const ids = [...tasks.map((t) => t.id), ...confidants.map((c) => c.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('usability: deletes', () => {
  const base = (): AppState => {
    const s = emptyState()
    s.tasks = [
      { id: 't1', title: 'Run', stats: ['guts'], difficulty: 'normal', slot: 'morning', done: true, doneDate: '2026-12-10', confidantId: 'c1' },
      { id: 't2', title: 'Read', stats: ['knowledge'], difficulty: 'normal', done: false, location: 'loc-gym' },
      { id: 't3', title: 'Shift', stats: ['proficiency'], difficulty: 'normal', slot: 'afternoon', done: false, jobId: 'j1', yen: 500 },
      { id: 't4', title: 'Old shift', stats: ['proficiency'], difficulty: 'normal', slot: 'evening', done: true, doneDate: '2026-12-10', jobId: 'j1', yen: 500 },
    ]
    s.days = {
      '2026-12-10': { date: '2026-12-10', slots: { morning: 't1', afternoon: 't3', evening: 't4' }, completed: ['t1', 't4'] },
    }
    s.confidants = [{ id: 'c1', name: 'Maya', arcana: 'Lovers', colour: '#ff4fa3', rank: 2, points: 1, note: '', memories: ['hi'] }]
    s.deadlines = [{ id: 'd1', title: 'Exam', date: '2026-12-20' }]
    s.events = [{ id: 'e1', title: 'Festival', date: '2026-12-20', createdAt: '' }]
    s.downtime = [{ id: 'w1', title: 'Book', kind: 'book', stat: 'knowledge', done: false }]
    s.jobs = [{ id: 'j1', title: 'Barista', workplace: 'Café', yenPerShift: 500, stats: ['proficiency'], createdAt: '' }]
    s.targets = [{ id: 'g1', title: 'Goal', date: '2026-12-20', rewardStat: 'guts', status: 'active', createdAt: '' }]
    s.targetSteps = [{ id: 's1', targetId: 'g1', title: 'Step', done: false }]
    s.xp = { knowledge: 5, guts: 0, charm: 0, kindness: 0, proficiency: 0 }
    s.yen = 500
    return s
  }

  it('deleting a task removes it from slots and completed lists, keeps XP', () => {
    const next = deleteTaskFromState(base(), 't1')
    expect(next.tasks.map((t) => t.id)).not.toContain('t1')
    expect(next.days['2026-12-10'].slots.morning).toBeUndefined()
    expect(next.days['2026-12-10'].completed).not.toContain('t1')
    expect(next.xp.knowledge).toBe(5)
  })

  it('deleting a Confidant clears their tag from tasks but keeps the tasks', () => {
    const next = deleteConfidantFromState(base(), 'c1')
    expect(next.confidants).toHaveLength(0)
    expect(next.tasks.find((t) => t.id === 't1')?.confidantId).toBeUndefined()
    expect(next.tasks).toHaveLength(4)
  })

  it('deleting a job removes uncompleted shifts and their slots, keeps done shifts', () => {
    const next = deleteJobFromState(base(), 'j1')
    expect(next.jobs).toHaveLength(0)
    expect(next.tasks.map((t) => t.id)).toEqual(['t1', 't2', 't4'])
    expect(next.days['2026-12-10'].slots.afternoon).toBeUndefined()
    expect(next.days['2026-12-10'].slots.evening).toBe('t4')
    expect(next.yen).toBe(500)
  })

  it('deleting a target removes its steps; deleting a spot clears task locations', () => {
    const next = deleteTargetFromState(base(), 'g1')
    expect(next.targets).toHaveLength(0)
    expect(next.targetSteps).toHaveLength(0)
    const next2 = deleteLocationFromState(next, 'loc-gym')
    expect(next2.tasks.find((t) => t.id === 't2')?.location).toBeUndefined()
    expect(next2.locations?.map((l) => l.id)).not.toContain('loc-gym')
  })

  it('deleting deadlines, events and downtime removes only that item', () => {
    const s = base()
    expect(deleteDeadlineFromState(s, 'd1').deadlines).toHaveLength(0)
    expect(deleteEventFromState(s, 'e1').events).toHaveLength(0)
    expect(deleteDowntimeFromState(s, 'w1').downtime).toHaveLength(0)
    expect(s.deadlines).toHaveLength(1) // originals untouched
  })
})

describe('batch 2: fill my day', () => {
  const base = (): AppState => {
    const s = emptyState()
    s.tasks = [
      { id: 't1', title: 'Run', stats: ['guts'], difficulty: 'normal', done: false, date: '2026-12-10' },
      { id: 't2', title: 'Read', stats: ['knowledge'], difficulty: 'normal', done: false },
      { id: 't3', title: 'Cook', stats: ['proficiency'], difficulty: 'normal', done: false, setting: 'outdoor' },
      { id: 't4', title: 'Done already', stats: ['charm'], difficulty: 'normal', done: true, doneDate: '2026-12-10' },
      { id: 't5', title: 'Free call', stats: ['kindness'], difficulty: 'normal', done: false, freeAction: true },
      { id: 't6', title: 'With Maya', stats: ['charm'], difficulty: 'normal', done: false, confidantId: 'c1' },
    ]
    s.confidants = [
      {
        id: 'c1',
        name: 'Maya',
        arcana: 'Lovers',
        colour: '#ff4fa3',
        rank: 2,
        points: 0,
        note: '',
        gates: [{ rank: 3, stat: 'charm', statRank: 3 }],
      },
    ]
    s.days = {
      '2026-12-10': { date: '2026-12-10', slots: { morning: 't1' }, completed: [] },
    }
    return s
  }

  it('fills only empty slots, never overwrites, and spreads stats', () => {
    const s = base()
    // Morning is taken by t1 (Guts). t6 is gate-blocked (Maya needs Charm
    // 3, the user is Charm 1), t4 is done, t5 is a free action.
    const res = fillMyDay(s, '2026-12-10', 'sunny')
    expect(res.filled).toEqual(['afternoon', 'evening'])
    expect(res.slots.morning).toBeUndefined()
    expect(res.slots.afternoon).toBe('t2') // Knowledge — a stat today has not trained yet
    expect(res.slots.evening).toBe('t3') // Proficiency — likewise, not Guts again
  })

  it('prefers dated tasks soonest', () => {
    const s = base()
    s.tasks.push(
      { id: 't7', title: 'Essay', stats: ['charm'], difficulty: 'normal', done: false, date: '2026-12-09' },
      { id: 't8', title: 'Later thing', stats: ['kindness'], difficulty: 'normal', done: false, date: '2026-12-15' },
    )
    const res = fillMyDay(s, '2026-12-10', 'sunny')
    expect(res.slots.afternoon).toBe('t7') // yesterday's date beats everything
    expect(res.slots.evening).toBe('t8') // next dated task, before the undated ones
  })

  it('skips outdoor tasks on a rainy day and gate-blocked Confidant tasks', () => {
    const s = base()
    const res = fillMyDay(s, '2026-12-10', 'rainy')
    const filled = Object.values(res.slots)
    expect(filled).not.toContain('t3') // outdoor, rained off
    expect(filled).not.toContain('t6') // Maya is gate-blocked
    expect(res.slots.afternoon).toBe('t2')
    expect(res.filled).toEqual(['afternoon']) // nothing else fits
  })

  it('never slots a task already planned for tomorrow', () => {
    const s = base()
    s.days['2026-12-11'] = { date: '2026-12-11', slots: { evening: 't2' }, completed: [] }
    const res = fillMyDay(s, '2026-12-10', 'sunny')
    expect(Object.values(res.slots)).not.toContain('t2')
    expect(res.slots.afternoon).toBe('t3')
  })

  it('returns nothing when every slot is full', () => {
    const s = base()
    s.days['2026-12-10'] = {
      date: '2026-12-10',
      slots: { morning: 't1', afternoon: 't2', evening: 't3' },
      completed: [],
    }
    expect(fillMyDay(s, '2026-12-10', 'sunny')).toEqual({ slots: {}, filled: [] })
  })
})

describe('batch 2: XP per day chart', () => {
  it('adds task XP, downtime and target clears per day, with empty days at 0', () => {
    const s = emptyState()
    s.tasks = [
      { id: 't1', title: 'Run', stats: ['guts'], difficulty: 'hard', done: true, doneDate: '2026-12-10' },
      { id: 't2', title: 'Read', stats: ['knowledge'], difficulty: 'normal', done: true, doneDate: '2026-12-09' },
    ]
    s.days = {
      '2026-12-10': { date: '2026-12-10', slots: {}, completed: ['t1'], weather: 'sunny' },
      '2026-12-09': { date: '2026-12-09', slots: {}, completed: ['t2'], weather: 'rainy' },
    }
    s.downtime = [{ id: 'w1', title: 'Book', kind: 'book', stat: 'knowledge', done: true, doneDate: '2026-12-10' }]
    s.targets = [
      { id: 'g1', title: 'Goal', date: '2026-12-10', rewardStat: 'guts', status: 'cleared', clearedDate: '2026-12-10', createdAt: '' },
    ]
    const out = xpByDay(s, 3, '2026-12-10')
    expect(out.map((d) => d.date)).toEqual(['2026-12-08', '2026-12-09', '2026-12-10'])
    expect(out[0]).toEqual({ date: '2026-12-08', xp: 0, tasks: 0 })
    expect(out[1]).toEqual({ date: '2026-12-09', xp: 1, tasks: 1 })
    // 2026-12-10: hard task +2, downtime +1, target clear +3 = 6 XP, 2 tasks.
    expect(out[2]).toEqual({ date: '2026-12-10', xp: 6, tasks: 2 })
  })
})

describe('batch 2: undo for deletes', () => {
  const base = (): AppState => {
    const s = emptyState()
    s.tasks = [
      { id: 't1', title: 'Run', stats: ['guts'], difficulty: 'normal', slot: 'morning', done: true, doneDate: '2026-12-10', confidantId: 'c1' },
      { id: 't2', title: 'Read', stats: ['knowledge'], difficulty: 'normal', done: false },
    ]
    s.days = {
      '2026-12-10': { date: '2026-12-10', slots: { morning: 't1' }, completed: ['t1'] },
    }
    s.confidants = [{ id: 'c1', name: 'Maya', arcana: 'Lovers', colour: '#ff4fa3', rank: 2, points: 1, note: '' }]
    s.deadlines = [{ id: 'd1', title: 'Exam', date: '2026-12-20' }]
    s.targets = [{ id: 'g1', title: 'Goal', date: '2026-12-20', rewardStat: 'guts', status: 'active', createdAt: '' }]
    s.targetSteps = [{ id: 's1', targetId: 'g1', title: 'Step', done: false }]
    return s
  }

  it('restores a deleted task with its slot and completion refs', () => {
    const s = base()
    const capture = captureTaskDelete(s, 't1')!
    const deleted = deleteTaskFromState(s, 't1')
    expect(deleted.days['2026-12-10'].slots.morning).toBeUndefined()
    const restored = restoreTaskFromState(deleted, capture)
    expect(restored.tasks.map((t) => t.id)).toEqual(['t1', 't2'])
    expect(restored.days['2026-12-10'].slots.morning).toBe('t1')
    expect(restored.days['2026-12-10'].completed).toContain('t1')
  })

  it('does not clobber a slot that filled up while the undo toast was showing', () => {
    const s = base()
    const capture = captureTaskDelete(s, 't1')!
    const deleted = deleteTaskFromState(s, 't1')
    const refilled: AppState = {
      ...deleted,
      days: {
        ...deleted.days,
        '2026-12-10': { ...deleted.days['2026-12-10'], slots: { morning: 't2' } },
      },
    }
    const restored = restoreTaskFromState(refilled, capture)
    expect(restored.tasks.map((t) => t.id)).toContain('t1')
    expect(restored.days['2026-12-10'].slots.morning).toBe('t2') // t2 keeps the slot
  })

  it('restores a Confidant and re-tags their tasks', () => {
    const s = base()
    const capture = captureConfidantDelete(s, 'c1')!
    const deleted = deleteConfidantFromState(s, 'c1')
    expect(deleted.tasks.find((t) => t.id === 't1')?.confidantId).toBeUndefined()
    const restored = restoreConfidantFromState(deleted, capture)
    expect(restored.confidants).toHaveLength(1)
    expect(restored.tasks.find((t) => t.id === 't1')?.confidantId).toBe('c1')
  })

  it('restores a target with its steps, and a deadline sorted by date', () => {
    const s = base()
    const capture = captureTargetDelete(s, 'g1')!
    const deleted = deleteTargetFromState(s, 'g1')
    expect(deleted.targetSteps).toHaveLength(0)
    const restored = restoreTargetFromState(deleted, capture)
    expect(restored.targets).toHaveLength(1)
    expect(restored.targetSteps).toHaveLength(1)
    const noDeadline = deleteDeadlineFromState(s, 'd1')
    const withLate = { ...noDeadline, deadlines: [{ id: 'd2', title: 'Later', date: '2026-12-25' }] }
    const restoredDl = restoreDeadlineFromState(withLate, { id: 'd1', title: 'Exam', date: '2026-12-20' })
    expect(restoredDl.deadlines.map((d) => d.id)).toEqual(['d1', 'd2'])
  })
})


describe('adult life: life stages and workdays', () => {
  it('labels slots per life stage and keeps original labels when unset', () => {
    expect(slotLabel('morning')).toBe('Morning')
    expect(slotLabel('afternoon')).toBe('Afternoon')
    expect(slotLabel('morning', 'nine-to-five')).toBe('Before work')
    expect(slotLabel('afternoon', 'nine-to-five')).toBe('Work + lunch')
    expect(slotLabel('evening', 'nine-to-five')).toBe('After work')
    expect(slotLabel('afternoon', 'student')).toBe('Classes')
    expect(slotLabel('morning', 'shift-work')).toBe('Morning')
    expect(isLifeStage('nine-to-five')).toBe(true)
    expect(isLifeStage('retired')).toBe(false)
  })

  it('normalises workdays and checks ISO weekdays', () => {
    expect(normalizeWorkdays(undefined)).toEqual([1, 2, 3, 4, 5])
    expect(normalizeWorkdays([5, 1, 1, 9, 'x'])).toEqual([1, 5])
    expect(normalizeWorkdays([])).toEqual([])
    expect(isWorkday('2026-12-11')).toBe(true) // Friday
    expect(isWorkday('2026-12-12')).toBe(false) // Saturday
    expect(isWorkday('2026-12-12', [6])).toBe(true)
  })

  it('frames workdays, days off and variable hours without punishing rest', () => {
    expect(dayFraming(undefined, '2026-12-11')).toBeNull()
    expect(dayFraming('nine-to-five', '2026-12-11')).toBe('Workday — small wins around the job.')
    expect(dayFraming('nine-to-five', '2026-12-12')).toBe('Day off — the day is yours.')
    expect(dayFraming('student', '2026-12-11')).toContain('Class day')
    expect(dayFraming('shift-work', '2026-12-11')).toContain('Variable hours')
    expect(dayFraming('freelance', '2026-12-12')).toContain('Variable hours')
  })

  it('seeds a 9-5 sample day and keeps the original sample when unset', () => {
    const work = sampleDay('2026-12-11', 'nine-to-five')
    expect(work.tasks.map((t) => t.title)).toEqual([
      'Gym before work',
      'Walk at lunch with Maya',
      'Cook something proper',
    ])
    expect(work.tasks.map((t) => t.slot)).toEqual(['morning', 'afternoon', 'evening'])
    expect(work.tasks[1].confidantId).toBe(work.confidants[0].id)
    expect(sampleDay('2026-12-11').tasks.map((t) => t.title)).toEqual([
      'Go for a morning run',
      'Read 20 pages with Maya',
      'Cook something new',
    ])
  })

  it('turns adult templates into ordinary request inputs', () => {
    expect(ADULT_TEMPLATES.map((t) => t.title)).toEqual([
      'Pay bills',
      'Grocery shop',
      'Laundry',
      'Book an appointment',
      'Clean the flat',
      'Call family',
      'Meal prep',
      'Admin hour',
    ])
    const call = ADULT_TEMPLATES.find((t) => t.id === 'call-family')!
    expect(taskInputFromTemplate(call)).toMatchObject({
      title: 'Call family',
      stats: ['kindness'],
      freeAction: true,
    })
  })

  it('shapes Fill my day around a 9-5 workday but not a day off', () => {
    const s = emptyState()
    s.tasks = [
      { id: 'hard', title: 'Hard project', stats: ['knowledge'], difficulty: 'hard', done: false },
      { id: 'lunch', title: 'Walk at lunch', stats: ['kindness'], difficulty: 'normal', done: false },
      { id: 'gym', title: 'Gym before work', stats: ['guts'], difficulty: 'normal', done: false },
      { id: 'cook', title: 'Cook something proper', stats: ['proficiency'], difficulty: 'normal', done: false, setting: 'indoor' },
    ]
    const workday = fillMyDay(s, '2026-12-11', 'sunny', { lifeStage: 'nine-to-five' })
    expect(workday.slots).toEqual({ morning: 'gym', afternoon: 'lunch', evening: 'cook' })
    const dayOff = fillMyDay(s, '2026-12-12', 'sunny', { lifeStage: 'nine-to-five' })
    expect(dayOff.slots).not.toEqual(workday.slots) // original stat-spread order wins
    const unset = fillMyDay(s, '2026-12-11', 'sunny')
    expect(unset.slots).toEqual(dayOff.slots)
  })
})

describe('picker helpers', () => {
  it('builds quick date chips relative to today', () => {
    expect(dateQuickOptions('2026-12-11')).toEqual([
      { key: 'today', label: 'Today', date: '2026-12-11' },
      { key: 'tomorrow', label: 'Tomorrow', date: '2026-12-12' },
      { key: 'plus-3', label: '+3 days', date: '2026-12-14' },
      { key: 'plus-7', label: '+7 days', date: '2026-12-18' },
    ])
    // Month boundary rolls over instead of producing a 32nd.
    expect(dateQuickOptions('2026-12-30')[3].date).toBe('2027-01-06')
  })

  it('lists taken Arcana once each, in Confidant order', () => {
    expect(takenArcana([])).toEqual([])
    expect(
      takenArcana([{ arcana: 'Lovers' }, { arcana: 'Fool' }, { arcana: 'Lovers' }]),
    ).toEqual(['Lovers', 'Fool'])
  })

  it('clamps stepper taps to the rank bounds', () => {
    expect(clampStep(4, 2, 10, 1)).toBe(5)
    expect(clampStep(10, 2, 10, 1)).toBe(10)
    expect(clampStep(2, 2, 10, -1)).toBe(2)
    expect(clampStep(3, 2, 5, -1)).toBe(2)
  })
})

describe('presets and currencies', () => {
  it('seeds currencies and empty lists for old saves', () => {
    const presets = normalizePresets(undefined)
    expect(presets.workplaces).toEqual([])
    expect(presets.roles).toEqual([])
    expect(presets.currencies.map((c) => c.code)).toEqual(['GBP', 'USD', 'EUR', 'JPY'])
  })

  it('trims, dedupes and drops malformed preset entries', () => {
    const presets = normalizePresets({
      workplaces: [' Office ', 'office', '', 42, 'Remote'],
      roles: ['Engineer', 'engineer'],
      currencies: [
        { code: 'gbp', symbol: '£' },
        { code: 'GBP', symbol: '£' },
        { code: 'XX', symbol: 'x' },
        { code: 'CHF', symbol: 'CHF ' },
        'nope',
      ],
    })
    expect(presets.workplaces).toEqual(['Office', 'Remote'])
    expect(presets.roles).toEqual(['Engineer'])
    expect(presets.currencies).toEqual([
      { code: 'GBP', symbol: '£' },
      { code: 'CHF', symbol: 'CHF' },
    ])
    // An explicitly emptied currency list stays empty.
    expect(normalizePresets({ workplaces: [], roles: [], currencies: [] }).currencies).toEqual([])
  })

  it('adds preset values once, case-insensitively', () => {
    expect(addPresetValue(['Office'], ' Remote ')).toEqual(['Office', 'Remote'])
    expect(addPresetValue(['Office'], 'office')).toEqual(['Office'])
    expect(addPresetValue(['Office'], '  ')).toEqual(['Office'])
  })

  it('formats money with the preset symbol and defaults old jobs to yen', () => {
    expect(formatMoney(500, 'GBP')).toBe('£500')
    expect(formatMoney(5000, 'JPY')).toBe('¥5,000')
    expect(formatMoney(500, 'CHF')).toBe('CHF 500')
    expect(jobCurrency({})).toBe('JPY')
    expect(jobCurrency({ currency: 'gbp' })).toBe('GBP')
  })

  it('keeps balances per currency and never sums across them', () => {
    const credited = creditPay({ yen: 1000, balances: { GBP: 50 } }, 200, 'GBP')
    expect(credited).toEqual({ yen: 1000, balances: { GBP: 250 } })
    expect(creditPay({ yen: 1000, balances: {} }, 500, 'JPY')).toEqual({ yen: 1500, balances: {} })
    expect(payBalances({ yen: 1000, balances: { GBP: 250, EUR: 0 } })).toEqual([
      { code: 'JPY', amount: 1000 },
      { code: 'GBP', amount: 250 },
    ])
  })
})

describe('full-time jobs', () => {
  const job: Job = {
    id: 'job-ft',
    title: 'Software engineer',
    role: 'Software engineer',
    workplace: 'Office',
    kind: 'full-time',
    currency: 'GBP',
    yenPerShift: 200,
    stats: ['proficiency'],
    workdays: [1, 2, 3, 4, 5],
    slot: 'afternoon',
    exceptions: [],
    createdAt: '2026-12-01T00:00:00.000Z',
  }
  // 2026-12-14 is a Monday; 2026-12-12/13 are the weekend.
  const monday = '2026-12-14'

  it('schedules Mon–Fri afternoons by default, nothing at weekends', () => {
    expect(fullTimeShiftFor(job, monday)).toEqual({ slot: 'afternoon', pay: 200 })
    expect(fullTimeShiftFor(job, '2026-12-12')).toBeNull()
    expect(fullTimeShiftFor({ ...job, kind: 'part-time' }, monday)).toBeNull()
  })

  it('annual leave removes the day; a half day moves it and halves pay', () => {
    const leave = { ...job, exceptions: [{ id: 'e1', date: monday, kind: 'annual-leave' as const }] }
    expect(fullTimeShiftFor(leave, monday)).toBeNull()
    const half = {
      ...job,
      exceptions: [{ id: 'e2', date: monday, kind: 'half-day' as const, half: 'morning' as const }],
    }
    expect(fullTimeShiftFor(half, monday)).toEqual({ slot: 'morning', pay: 100 })
  })

  it('auto-creates a rolling window of shifts and is idempotent', () => {
    const state: AppState = { ...emptyState(), jobs: [job] }
    const once = ensureFullTimeShifts(state, monday)
    const shifts = once.tasks.filter((t) => t.autoJobShift)
    expect(shifts.length).toBe(20) // 4 weeks of Mon–Fri
    expect(shifts[0]).toMatchObject({ date: monday, slot: 'afternoon', yen: 200, currency: 'GBP' })
    expect(once.days[monday].slots.afternoon).toBe(shifts[0].id)
    expect(nextShiftDate(once, job.id, monday)).toBe(monday)
    // Second run changes nothing — same object back.
    expect(ensureFullTimeShifts(once, monday)).toBe(once)
    expect(isFutureAutoShift(shifts[1], monday)).toBe(true)
    expect(isFutureAutoShift(shifts[0], monday)).toBe(false)
  })

  it('exceptions remove/move uncompleted shifts but never completed ones', () => {
    const state: AppState = { ...emptyState(), jobs: [job] }
    const withShifts = ensureFullTimeShifts(state, monday)
    const leaveJob = { ...job, exceptions: [{ id: 'e1', date: monday, kind: 'annual-leave' as const }] }
    const onLeave = ensureFullTimeShifts({ ...withShifts, jobs: [leaveJob] }, monday)
    expect(onLeave.tasks.some((t) => t.autoJobShift && t.date === monday)).toBe(false)
    expect(onLeave.days[monday].slots.afternoon).toBeUndefined()

    const halfJob = {
      ...job,
      exceptions: [{ id: 'e2', date: monday, kind: 'half-day' as const, half: 'morning' as const }],
    }
    const half = ensureFullTimeShifts({ ...withShifts, jobs: [halfJob] }, monday)
    const moved = half.tasks.find((t) => t.autoJobShift && t.date === monday)
    expect(moved).toMatchObject({ slot: 'morning', yen: 100 })
    expect(half.days[monday].slots.morning).toBe(moved?.id)
    expect(half.days[monday].slots.afternoon).toBeUndefined()

    // A completed shift survives an annual-leave exception untouched.
    const completed: AppState = {
      ...withShifts,
      jobs: [leaveJob],
      tasks: withShifts.tasks.map((t) =>
        t.autoJobShift && t.date === monday ? { ...t, done: true, doneDate: monday } : t,
      ),
    }
    const after = ensureFullTimeShifts(completed, monday)
    expect(after.tasks.some((t) => t.autoJobShift && t.date === monday && t.done)).toBe(true)
  })

  it('never steals a slot another task already holds', () => {
    const occupant: Task = {
      id: 'occupant',
      title: 'Dentist',
      stats: ['guts'],
      difficulty: 'normal',
      slot: 'afternoon',
      date: monday,
      done: false,
    }
    const state: AppState = {
      ...emptyState(),
      jobs: [job],
      tasks: [occupant],
      days: { [monday]: { date: monday, slots: { afternoon: 'occupant' }, completed: [] } },
    }
    const out = ensureFullTimeShifts(state, monday)
    expect(out.days[monday].slots.afternoon).toBe('occupant')
    expect(out.tasks.some((t) => t.autoJobShift && t.date === monday)).toBe(true)
  })
})
