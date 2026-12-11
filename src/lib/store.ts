// Persistence + sync groundwork.
// MVP rule: the app works fully offline on localStorage. The Hono API
// (server/) is optional. A production build with VITE_API_URL unset calls
// same-origin `/api`, because the Worker serves the SPA and the API together.
// A non-empty VITE_API_URL (for example the workers.dev origin) is used as
// an absolute base instead. Vite dev with the variable unset stays local-only.
// If the API is unreachable, everything keeps working locally and the UI says so.
// Nothing here throws when offline — a failed sync is a status, not an error.

import { emptyState, type AppState, type Confidant, type Task } from './types'

const STORAGE_KEY = 'take-your-day:v1'

/**
 * API base URL.
 * - Non-empty `VITE_API_URL`: that origin, no trailing slash.
 * - Production build with it unset or blank: `''`, so fetches go to `/api/...`.
 * - Dev with it unset or blank: `undefined` (local mode, no network).
 */
export function resolveApiBase(raw: string | undefined, prod: boolean): string | undefined {
  const trimmed = (raw ?? '').trim().replace(/\/+$/, '')
  if (trimmed) return trimmed
  return prod ? '' : undefined
}

export const API_URL = resolveApiBase(
  import.meta.env.VITE_API_URL as string | undefined,
  import.meta.env.PROD,
)

export function loadLocal(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as Partial<AppState>
    return { ...emptyState(), ...parsed }
  } catch {
    return emptyState()
  }
}

export function saveLocal(state: AppState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Storage full / private mode: the in-memory state still works.
  }
}

export function exportJSON(state: AppState): string {
  return JSON.stringify(state, null, 2)
}

/** Validate an imported JSON blob before it replaces the user's data.
 *  Returns a full AppState (merged over emptyState, so old exports still
 *  load) or null when the shape is not Take Your Day data at all. */
export function validateImport(raw: unknown): AppState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const p = raw as Partial<AppState>
  if (!Array.isArray(p.tasks) || !Array.isArray(p.confidants)) return null
  if (!p.xp || typeof p.xp !== 'object') return null
  for (const key of ['knowledge', 'guts', 'charm', 'kindness', 'proficiency'] as const) {
    if (typeof p.xp[key] !== 'number' || !Number.isFinite(p.xp[key])) return null
  }
  if (p.tasks.some((t) => !t || typeof t !== 'object' || typeof (t as Task).id !== 'string' || typeof (t as Task).title !== 'string')) return null
  if (p.confidants.some((c) => !c || typeof c !== 'object' || typeof (c as Confidant).id !== 'string')) return null
  return { ...emptyState(), ...p }
}

/** First-run onboarding flag. Kept in a separate localStorage key on
 *  purpose — it is device UI state, not part of the synced AppState blob. */
const ONBOARDED_KEY = 'take-your-day:onboarded'

export function isOnboarded(): boolean {
  try {
    return localStorage.getItem(ONBOARDED_KEY) === 'yes'
  } catch {
    return false
  }
}

export function markOnboarded(): void {
  try {
    localStorage.setItem(ONBOARDED_KEY, 'yes')
  } catch {
    // Private mode: onboarding just shows again next time.
  }
}

export function clearOnboardedForTest(): void {
  try {
    localStorage.removeItem(ONBOARDED_KEY)
  } catch {
    // Ignore.
  }
}

/** 'local' = Vite dev with no API URL, 'synced' = health returned ok, 'offline' = API configured but unreachable. */
export type SyncStatus = 'local' | 'synced' | 'offline'

export async function checkApi(): Promise<SyncStatus> {
  if (API_URL === undefined) return 'local'
  try {
    const res = await fetch(`${API_URL}/api/health`, { signal: AbortSignal.timeout(3000) })
    return res.ok ? 'synced' : 'offline'
  } catch {
    return 'offline'
  }
}

export async function pushToApi(state: AppState): Promise<boolean> {
  if (API_URL === undefined) return false
  try {
    const res = await fetch(`${API_URL}/api/state`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(state),
      signal: AbortSignal.timeout(5000),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function pullFromApi(): Promise<AppState | null> {
  if (API_URL === undefined) return null
  try {
    const res = await fetch(`${API_URL}/api/state`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return null
    return (await res.json()) as AppState
  } catch {
    return null
  }
}
