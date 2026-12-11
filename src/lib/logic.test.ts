import { describe, expect, it } from 'vitest'
import {
  applyConfidantPoints,
  applyConfidantPointsWithGates,
  arcanaStat,
  buildCompendium,
  confidantAbilities,
  confidantPointsFor,
  daysSinceLastSeen,
  deleteConfidantFromState,
  deleteDeadlineFromState,
  deleteDowntimeFromState,
  deleteEventFromState,
  deleteJobFromState,
  deleteLocationFromState,
  deleteTargetFromState,
  deleteTaskFromState,
  floorsCleared,
  hasRainBonus,
  isAllOutAttack,
  isConfidantStale,
  isOutdoorBlocked,
  jobShiftRewards,
  newGamePlusXp,
  rankUpsFromXp,
  rolloverRecurring,
  sampleDay,
  seasonForDate,
  statRank,
  targetIsComplete,
  taskXp,
  tasksAtLocation,
  upcomingEvents,
  weeklyRecurringCompletions,
  withDefaultLocations,
  xpToNextRank,
} from './logic'
import type { AppState, Confidant, DayLog, Task } from './types'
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
