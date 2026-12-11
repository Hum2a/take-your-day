// Persistence + sync groundwork.
// MVP rule: the app works fully offline on localStorage. The Hono API
// (server/) is optional. A production build with VITE_API_URL unset calls
// same-origin `/api`, because the Worker serves the SPA and the API together.
// A non-empty VITE_API_URL (for example the workers.dev origin) is used as
// an absolute base instead. Vite dev with the variable unset stays local-only.
// If the API is unreachable, everything keeps working locally and the UI says so.
// Nothing here throws when offline — a failed sync is a status, not an error.

import { isLifeStage, normalizePresets, normalizeWorkdays } from './logic'
import { normalizeMoments, normalizeTrophies } from './review'
import {
  normalizeNotificationSettings,
  normalizeReminderItems,
  type NotificationSettings,
  type ReminderChoice,
  type ReminderKind,
} from './reminders'

import { DEFAULT_LOCATIONS, DEFAULT_WORKDAYS, emptyState, type AppState, type Confidant, type Task } from './types'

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

export function normalizeState(state: AppState): AppState {
  const balances: Record<string, number> = {}
  if (state.balances && typeof state.balances === 'object' && !Array.isArray(state.balances)) {
    for (const [code, amount] of Object.entries(state.balances)) {
      const clean = code.trim().toUpperCase()
      if (/^[A-Z]{3}$/.test(clean) && typeof amount === 'number' && Number.isFinite(amount) && amount !== 0) {
        balances[clean] = amount
      }
    }
  }
  return {
    ...emptyState(),
    ...state,
    lifeStage: isLifeStage(state.lifeStage) ? state.lifeStage : undefined,
    workdays: normalizeWorkdays(state.workdays),
    presets: normalizePresets(state.presets),
    balances,
    // Absent trophies = pre-trophies save; keep it absent (not {}) so
    // the App knows to backfill silently instead of celebrating.
    trophies: normalizeTrophies(state.trophies),
    moments: normalizeMoments(state.moments),
  }
}

export function loadLocal(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return emptyState()
    const parsed = JSON.parse(raw) as Partial<AppState>
    return normalizeState({ ...emptyState(), ...parsed })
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
  return normalizeState({ ...emptyState(), ...p })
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

const credentials = { credentials: 'include' as const }

export type AuthUser = { id: string; email: string; name: string }

export type RemoteState =
  | { kind: 'missing' }
  | { kind: 'ok'; state: AppState }
  | { kind: 'unavailable' }

const DEFAULT_LOCATION_IDS = new Set(DEFAULT_LOCATIONS.map((location) => location.id))

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue)
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, sortValue(record[key])]))
  }
  return value
}

/** Key order does not count as a difference. Postgres jsonb may reorder keys. */
export function sameState(a: AppState, b: AppState): boolean {
  return JSON.stringify(sortValue(a)) === JSON.stringify(sortValue(b))
}

/** True when this device has something worth asking about before upload. */
export function hasUserData(state: AppState): boolean {
  const xpAny = Object.values(state.xp).some((value) => value !== 0)
  const customLocation = (state.locations ?? []).some((location) => !DEFAULT_LOCATION_IDS.has(location.id))
  return (
    state.tasks.length > 0 ||
    state.confidants.length > 0 ||
    state.deadlines.length > 0 ||
    state.targets.length > 0 ||
    state.targetSteps.length > 0 ||
    state.downtime.length > 0 ||
    (state.jobs?.length ?? 0) > 0 ||
    (state.events?.length ?? 0) > 0 ||
    (state.yen ?? 0) > 0 ||
    (state.seasonsCompleted ?? 0) > 0 ||
    Object.keys(state.trophies ?? {}).length > 0 ||
    (state.moments?.length ?? 0) > 0 ||
    Object.keys(state.days).length > 0 ||
    customLocation ||
    xpAny ||
    !!state.lifeStage ||
    (state.presets?.workplaces.length ?? 0) > 0 ||
    (state.presets?.roles.length ?? 0) > 0 ||
    Object.keys(state.balances ?? {}).length > 0 ||
    JSON.stringify(normalizeWorkdays(state.workdays)) !== JSON.stringify(DEFAULT_WORKDAYS)
  )
}

export async function checkApi(): Promise<SyncStatus> {
  if (API_URL === undefined) return 'local'
  try {
    const res = await fetch(`${API_URL}/api/health`, { ...credentials, signal: AbortSignal.timeout(3000) })
    if (!res.ok) return 'offline'
    const body = (await res.json()) as { ok?: boolean; service?: string }
    return body.ok === true && body.service === 'take-your-day' ? 'synced' : 'offline'
  } catch {
    return 'offline'
  }
}

export async function fetchAuthConfig(): Promise<{ magicLink: boolean; google: boolean }> {
  if (API_URL === undefined) return { magicLink: false, google: false }
  try {
    const res = await fetch(`${API_URL}/api/auth/config`, { ...credentials, signal: AbortSignal.timeout(3000) })
    if (!res.ok) return { magicLink: false, google: false }
    const body = (await res.json()) as { magicLink?: boolean; google?: boolean }
    return { magicLink: body.magicLink !== false, google: body.google === true }
  } catch {
    return { magicLink: false, google: false }
  }
}

export async function fetchSession(): Promise<AuthUser | null> {
  if (API_URL === undefined) return null
  try {
    const res = await fetch(`${API_URL}/api/auth/get-session`, { ...credentials, signal: AbortSignal.timeout(5000) })
    if (!res.ok) return null
    const body = (await res.json()) as { user?: { id?: string; email?: string; name?: string } } | null
    if (!body?.user?.id || !body.user.email) return null
    return { id: body.user.id, email: body.user.email, name: body.user.name ?? '' }
  } catch {
    return null
  }
}

export async function requestMagicLink(email: string): Promise<boolean> {
  if (API_URL === undefined) return false
  try {
    const res = await fetch(`${API_URL}/api/auth/sign-in/magic-link`, {
      method: 'POST',
      ...credentials,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, callbackURL: '/' }),
      signal: AbortSignal.timeout(8000),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function startGoogleSignIn(): Promise<boolean> {
  if (API_URL === undefined) return false
  try {
    const res = await fetch(`${API_URL}/api/auth/sign-in/social`, {
      method: 'POST',
      ...credentials,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'google', callbackURL: '/' }),
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return false
    const body = (await res.json()) as { url?: string }
    if (!body.url) return false
    window.location.assign(body.url)
    return true
  } catch {
    return false
  }
}

export async function signOutAccount(): Promise<void> {
  if (API_URL === undefined) return
  try {
    await fetch(`${API_URL}/api/auth/sign-out`, {
      method: 'POST',
      ...credentials,
      headers: { 'content-type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(5000),
    })
  } catch {
    // The local session indicator still clears.
  }
}

export async function pushToApi(state: AppState): Promise<boolean> {
  if (API_URL === undefined) return false
  try {
    const res = await fetch(`${API_URL}/api/state`, {
      method: 'PUT',
      ...credentials,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(state),
      signal: AbortSignal.timeout(5000),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function pullFromApi(): Promise<RemoteState> {
  if (API_URL === undefined) return { kind: 'unavailable' }
  try {
    const res = await fetch(`${API_URL}/api/state`, { ...credentials, signal: AbortSignal.timeout(5000) })
    if (res.status === 404) return { kind: 'missing' }
    if (!res.ok) return { kind: 'unavailable' }
    return { kind: 'ok', state: (await res.json()) as AppState }
  } catch {
    return { kind: 'unavailable' }
  }
}

// --- Email reminders (contract: AGENTS.md "Reminders") -----------------
// Same-origin /api routes with the session cookie. The per-item choice
// lives server-side in item_reminders — never in the AppState blob.

export type ReminderApiResult<T> =
  | { kind: 'ok'; value: T }
  | { kind: 'unauthorized' }
  | { kind: 'error'; status: number; error?: string }

async function reminderRequest<T>(
  path: string,
  init: RequestInit,
  parse: (body: unknown) => T | null,
): Promise<ReminderApiResult<T>> {
  if (API_URL === undefined) return { kind: 'error', status: 0 }
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...init,
      ...credentials,
      headers: { 'content-type': 'application/json', ...(init.headers ?? {}) },
      signal: AbortSignal.timeout(8000),
    })
    if (res.status === 401) return { kind: 'unauthorized' }
    const body: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const error =
        body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string'
          ? ((body as { error: string }).error)
          : undefined
      return { kind: 'error', status: res.status, error }
    }
    const value = parse(body)
    return value === null ? { kind: 'error', status: res.status } : { kind: 'ok', value }
  } catch {
    return { kind: 'error', status: 0 }
  }
}

export function fetchNotificationSettings(): Promise<ReminderApiResult<NotificationSettings>> {
  return reminderRequest('/api/notification-settings', { method: 'GET' }, normalizeNotificationSettings)
}

export type NotificationSettingsPatch = Partial<{
  emailEnabled: boolean
  email: string | null
  timezone: string | null
  morningTime: string
  eveningTime: string
}>

export function updateNotificationSettings(
  patch: NotificationSettingsPatch,
): Promise<ReminderApiResult<NotificationSettings>> {
  return reminderRequest(
    '/api/notification-settings',
    { method: 'PUT', body: JSON.stringify(patch) },
    normalizeNotificationSettings,
  )
}

export function fetchReminders(): Promise<
  ReminderApiResult<{ choices: Record<string, ReminderChoice>; dueDates: Record<string, string | null> }>
> {
  return reminderRequest('/api/reminders', { method: 'GET' }, normalizeReminderItems)
}

export function setItemReminder(
  kind: ReminderKind,
  id: string,
  reminder: ReminderChoice,
): Promise<ReminderApiResult<ReminderChoice>> {
  return reminderRequest(
    `/api/reminders/${kind}/${encodeURIComponent(id)}`,
    { method: 'PUT', body: JSON.stringify({ reminder }) },
    (body) => {
      if (!body || typeof body !== 'object') return null
      const value = (body as { reminder?: unknown }).reminder
      return value === 'off' || value === 'morning-of' || value === 'night-before' ? value : null
    },
  )
}

export function sendTestReminder(
  kind: ReminderKind,
  id: string,
): Promise<ReminderApiResult<true>> {
  return reminderRequest('/api/reminders/test', { method: 'POST', body: JSON.stringify({ kind, id }) }, (body) =>
    body && typeof body === 'object' && (body as { ok?: unknown }).ok === true ? true : null,
  )
}
