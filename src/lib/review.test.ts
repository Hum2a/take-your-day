import { describe, expect, it } from 'vitest'
import {
  earnedTrophies,
  newlyEarnedTrophies,
  normalizeMoments,
  normalizeTrophies,
  TROPHIES,
  weeklyReview,
} from './review'
import { emptyState, type AppState, type Task } from './types'

function task(partial: Partial<Task> & { id: string }): Task {
  return {
    title: partial.id,
    stats: ['knowledge'],
    difficulty: 'normal',
    done: false,
    ...partial,
  }
}

function stateWith(partial: Partial<AppState>): AppState {
  return { ...emptyState(), ...partial }
}

describe('normalizeMoments / normalizeTrophies', () => {
  it('drops malformed moments and caps the list', () => {
    expect(normalizeMoments(undefined)).toEqual([])
    expect(
      normalizeMoments([
        { date: '2026-12-01', kind: 'fusion' },
        { date: 'nope', kind: 'fusion' },
        { date: '2026-12-02', kind: 'bogus' },
        'junk',
      ]),
    ).toEqual([{ date: '2026-12-01', kind: 'fusion' }])
  })

  it('treats an absent trophies map as the backfill signal', () => {
    expect(normalizeTrophies(undefined)).toBeUndefined()
    expect(normalizeTrophies({ 'first-task': '2026-12-01', bad: 3 })).toEqual({
      'first-task': '2026-12-01',
    })
  })
})

describe('weeklyReview', () => {
  it('is honestly empty for a new user', () => {
    const review = weeklyReview(emptyState(), '2026-12-11')
    expect(review.isEmpty).toBe(true)
    expect(review.tasksCompleted).toBe(0)
    expect(review.bestDay).toBeNull()
    expect(review.from).toBe('2026-12-05')
  })

  it('aggregates the last 7 days with previous-week deltas', () => {
    const state = stateWith({
      tasks: [
        task({ id: 'a', stats: ['knowledge'] }),
        task({ id: 'b', stats: ['guts'], difficulty: 'hard', confidantId: 'c1' }),
        task({ id: 'job', stats: ['proficiency'], jobId: 'j1', yen: 500, currency: 'GBP' }),
        task({ id: 'old', stats: ['charm'] }),
      ],
      confidants: [
        { id: 'c1', name: 'Maya', arcana: 'Lovers', colour: '#fff', rank: 2, points: 0, note: '' },
      ],
      days: {
        '2026-12-10': { date: '2026-12-10', slots: {}, completed: ['a', 'b'] },
        '2026-12-11': { date: '2026-12-11', slots: {}, completed: ['job'] },
        '2026-12-01': { date: '2026-12-01', slots: {}, completed: ['old'] },
      },
      targets: [
        {
          id: 't1',
          title: 'Target',
          date: '2026-12-20',
          rewardStat: 'kindness',
          status: 'cleared',
          clearedDate: '2026-12-10',
          createdAt: '2026-12-09T10:00:00.000Z',
        },
      ],
      moments: [{ date: '2026-12-10', kind: 'confidant-rank-up' }],
    })
    const review = weeklyReview(state, '2026-12-11')
    expect(review.tasksCompleted).toBe(3)
    expect(review.previousTasksCompleted).toBe(1)
    expect(review.xpByStat.knowledge).toBe(1)
    expect(review.xpByStat.guts).toBe(2)
    expect(review.xpByStat.kindness).toBe(3) // Calling Card clear
    expect(review.confidantsSeen).toBe(1)
    expect(review.confidantRankUps).toBe(1)
    expect(review.callingCardsSent).toBe(1)
    expect(review.callingCardsCleared).toBe(1)
    expect(review.jobsWorked).toBe(1)
    expect(review.earnings).toEqual([{ code: 'GBP', amount: 500 }])
    expect(review.bestDay?.date).toBe('2026-12-10')
    expect(review.activeDays).toBe(2)
    expect(review.isEmpty).toBe(false)
  })

  it('never sums earnings across currencies', () => {
    const state = stateWith({
      tasks: [
        task({ id: 'j1', jobId: 'a', yen: 1000, currency: 'JPY' }),
        task({ id: 'j2', jobId: 'b', yen: 50, currency: 'GBP' }),
      ],
      days: {
        '2026-12-11': { date: '2026-12-11', slots: {}, completed: ['j1', 'j2'] },
      },
    })
    expect(weeklyReview(state, '2026-12-11').earnings).toEqual([
      { code: 'GBP', amount: 50 },
      { code: 'JPY', amount: 1000 },
    ])
  })
})

describe('earnedTrophies', () => {
  it('backfills from existing progress with evidence dates', () => {
    const state = stateWith({
      trophies: undefined,
      tasks: [task({ id: 'a', fusedFrom: ['x', 'y'], date: '2026-11-20' })],
      days: {
        '2026-11-21': {
          date: '2026-11-21',
          slots: { morning: 'a', afternoon: 'b', evening: 'c' },
          completed: ['a', 'b', 'c'],
        },
      },
      xp: { knowledge: 45, guts: 0, charm: 0, kindness: 0, proficiency: 0 },
      confidants: [
        { id: 'c1', name: 'Maya', arcana: 'Lovers', colour: '#fff', rank: 10, points: 0, note: '' },
      ],
      seasonsCompleted: 1,
      lastSeasonStart: '2026-12-01',
    })
    const earned = earnedTrophies(state, '2026-12-11')
    expect(earned['first-task']).toBe('2026-11-21')
    expect(earned['all-out-attack']).toBe('2026-11-21')
    expect(earned['first-fusion']).toBe('2026-11-20')
    expect(earned['stat-max']).toBe('2026-12-11') // undated: backfill day
    expect(earned['confidant-rank-10']).toBe('2026-12-11')
    expect(earned['new-game-plus']).toBe('2026-12-01')
    expect(earned['tasks-50']).toBeUndefined()
  })

  it('counts active days kindly — rest days pause, never reset', () => {
    const days: AppState['days'] = {}
    // 7 active days spread over a month, gaps everywhere.
    for (const date of [
      '2026-11-01', '2026-11-05', '2026-11-09', '2026-11-14',
      '2026-11-20', '2026-11-25', '2026-12-01',
    ]) {
      days[date] = { date, slots: {}, completed: ['a'] }
    }
    const earned = earnedTrophies(stateWith({ days }), '2026-12-11')
    expect(earned['active-days-7']).toBe('2026-12-01')
  })

  it('awards the egg trophy from moments or the local mark', () => {
    const empty = emptyState()
    expect(earnedTrophies(empty, '2026-12-11')['midnight-egg']).toBeUndefined()
    expect(
      earnedTrophies(empty, '2026-12-11', { eggWitnessedDate: '2026-12-10' })['midnight-egg'],
    ).toBe('2026-12-10')
  })

  it('newlyEarnedTrophies excludes already-recorded trophies', () => {
    const state = stateWith({
      trophies: { 'first-task': '2026-12-01' },
      days: { '2026-12-01': { date: '2026-12-01', slots: {}, completed: ['a'] } },
    })
    expect(newlyEarnedTrophies(state, '2026-12-11')).toEqual([])
  })

  it('ships a full cabinet with visible conditions', () => {
    expect(TROPHIES.length).toBeGreaterThanOrEqual(18)
    expect(TROPHIES.length).toBeLessThanOrEqual(24)
    for (const trophy of TROPHIES) {
      expect(trophy.condition.length).toBeGreaterThan(0)
    }
    expect(new Set(TROPHIES.map((t) => t.id)).size).toBe(TROPHIES.length)
  })
})
