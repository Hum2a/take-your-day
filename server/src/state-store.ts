// In-memory user_state for the Worker when DATABASE_URL is unset.
// One AppState per user id, including the unclaimed legacy id.
// Tests and the Better Auth session hook share this map.

import type { AppState } from '../../src/lib/types.ts'
import { FIXED_USER_ID } from './claim.ts'

const memoryStates = new Map<string, AppState>()

export function resetMemoryStates(): void {
  memoryStates.clear()
}

export function readMemoryState(userId: string): AppState | null {
  return memoryStates.get(userId) ?? null
}

export function writeMemoryState(userId: string, state: AppState): void {
  memoryStates.set(userId, state)
}

/** Test hook. Plants the pre-auth row. It is not readable through /api/state. */
export function seedLegacyMemoryState(state: AppState): void {
  memoryStates.set(FIXED_USER_ID, state)
}

/**
 * Re-key the legacy row onto userId.
 * Returns false when this user already has a row, or there is nothing to claim.
 * A second call does not move a newly seeded legacy row over an existing one.
 */
export function claimLegacyMemory(userId: string): boolean {
  if (!userId || userId === FIXED_USER_ID) return false
  if (memoryStates.has(userId)) return false
  const legacy = memoryStates.get(FIXED_USER_ID)
  if (!legacy) return false
  memoryStates.set(userId, legacy)
  memoryStates.delete(FIXED_USER_ID)
  return true
}
