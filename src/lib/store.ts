// Persistence + sync groundwork.
// MVP rule: the app works fully offline on localStorage. The Hono API
// (server/) is optional. A production build with VITE_API_URL unset calls
// same-origin `/api`, because the Worker serves the SPA and the API together.
// A non-empty VITE_API_URL (for example the workers.dev origin) is used as
// an absolute base instead. Vite dev with the variable unset stays local-only.
// If the API is unreachable, everything keeps working locally and the UI says so.
// Nothing here throws when offline — a failed sync is a status, not an error.

import { emptyState, type AppState } from './types'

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
