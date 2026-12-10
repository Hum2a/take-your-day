// Persistence + sync groundwork.
// MVP rule: the app works fully offline on localStorage. The Hono API
// (server/) is optional: if VITE_API_URL is set AND the API answers its
// /api/health check, state is also pushed to the server; if the API is
// unreachable, everything keeps working locally and the UI says so.
// Nothing here throws when offline — a failed sync is a status, not an error.

import { emptyState, type AppState } from './types'

const STORAGE_KEY = 'take-your-day:v1'
export const API_URL = import.meta.env.VITE_API_URL as string | undefined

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

/** 'local' = no API configured, 'synced' = API reachable, 'offline' = API configured but unreachable. */
export type SyncStatus = 'local' | 'synced' | 'offline'

export async function checkApi(): Promise<SyncStatus> {
  if (!API_URL) return 'local'
  try {
    const res = await fetch(`${API_URL}/api/health`, { signal: AbortSignal.timeout(3000) })
    return res.ok ? 'synced' : 'offline'
  } catch {
    return 'offline'
  }
}

export async function pushToApi(state: AppState): Promise<boolean> {
  if (!API_URL) return false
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
  if (!API_URL) return null
  try {
    const res = await fetch(`${API_URL}/api/state`, { signal: AbortSignal.timeout(5000) })
    if (!res.ok) return null
    return (await res.json()) as AppState
  } catch {
    return null
  }
}
