// The only maths that can break: stat XP / ranks and Confidant points.
// Everything here is pure and covered by tests in src/lib/logic.test.ts.
// Rules (from the plan): 10 XP per stat rank, ranks 1-5; a normal task is
// +1 XP, a hard task is +2 XP, per tagged stat. A completed task tagged
// with a Confidant gives that Confidant +1 point (hard tasks count double,
// +2). A Confidant ranks up at 3 points per rank (rank 1 -> 2 needs 3
// points, and so on), capped at rank 10.

import type { Confidant, Difficulty, StatKey, Task } from './types'

export const XP_PER_RANK = 10
export const MAX_STAT_RANK = 5
export const MAX_CONFIDANT_RANK = 10
/** Confidant points needed to go from one rank to the next. */
export const CONFIDANT_POINTS_PER_RANK = 3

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

/** XP earned towards each stat by completing a task. */
export function taskXp(task: Pick<Task, 'stats' | 'difficulty'>): Partial<Record<StatKey, number>> {
  const gained = xpForDifficulty(task.difficulty)
  const out: Partial<Record<StatKey, number>> = {}
  for (const stat of task.stats) out[stat] = gained
  return out
}

/** Confidant points earned by completing a task (0 if not tagged). */
export function confidantPointsFor(task: Pick<Task, 'difficulty' | 'confidantId'>): number {
  if (!task.confidantId) return 0
  return task.difficulty === 'hard' ? 2 : 1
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
