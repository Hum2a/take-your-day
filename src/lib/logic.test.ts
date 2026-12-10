import { describe, expect, it } from 'vitest'
import {
  applyConfidantPoints,
  confidantPointsFor,
  rankUpsFromXp,
  statRank,
  taskXp,
  xpToNextRank,
} from './logic'
import type { Confidant } from './types'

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
    expect(confidantPointsFor({ difficulty: 'normal' })).toBe(0)
  })
  it('gives +1 for a normal tagged task, +2 for hard', () => {
    expect(confidantPointsFor({ difficulty: 'normal', confidantId: 'c1' })).toBe(1)
    expect(confidantPointsFor({ difficulty: 'hard', confidantId: 'c1' })).toBe(2)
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
