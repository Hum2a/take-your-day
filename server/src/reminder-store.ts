// Reminder rows. Item titles and due dates stay in the user's AppState JSON.
// With no DATABASE_URL this is an in-memory stub, same as user_state.
// With a binding, writes go through the Neon HTTP driver via getDb().
// The sent_reminders insert is ON CONFLICT DO NOTHING so two cron runs
// can claim the same reminder and only one of them gets a row back.

import { eq } from 'drizzle-orm'
import type { AppState } from '../../src/lib/types.ts'
import type { ReminderItemKind, ReminderSetting } from '../../src/lib/types.ts'
import { listMemoryAuthUsers } from './auth.ts'
import { getDb } from './db.ts'
import { userState } from './db/schema.ts'
import { readMemoryState } from './state-store.ts'

export interface StoredSettings {
  emailEnabled: boolean
  email: string | null
  timezone: string | null
  morningTime: string
  eveningTime: string
}

export interface ItemReminderRow {
  userId: string
  itemKind: ReminderItemKind
  itemId: string
  reminder: ReminderSetting
}

export interface SendKey {
  userId: string
  itemKind: ReminderItemKind
  itemId: string
  reminderKind: 'morning-of' | 'night-before'
  dueDate: string
}

export interface DueCandidate {
  userId: string
  accountEmail: string
  settings: StoredSettings
  state: AppState
  reminders: ItemReminderRow[]
}

export interface ReminderStore {
  getSettings(userId: string): Promise<StoredSettings>
  saveSettings(userId: string, settings: StoredSettings): Promise<void>
  listItemReminders(userId: string): Promise<ItemReminderRow[]>
  setItemReminder(
    userId: string,
    kind: ReminderItemKind,
    itemId: string,
    reminder: ReminderSetting,
  ): Promise<void>
  claimSend(key: SendKey): Promise<boolean>
  markSent(key: SendKey): Promise<void>
  markFailed(key: SendKey): Promise<void>
  takeTestSlot(userId: string, now: Date): Promise<boolean>
  listDueCandidates(now: Date): Promise<DueCandidate[]>
  listClaimed(userIds: string[], now: Date): Promise<SendKey[]>
}

export type SqlQuery = (text: string, params: unknown[]) => Promise<Record<string, unknown>[]>

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

export function defaultSettings(): StoredSettings {
  return {
    emailEnabled: false,
    email: null,
    timezone: null,
    morningTime: '08:00',
    eveningTime: '20:00',
  }
}

export const CLAIM_SQL = `INSERT INTO sent_reminders
  (user_id, item_kind, item_id, reminder_kind, due_date, status)
VALUES ($1, $2, $3, $4, $5, 'claimed')
ON CONFLICT (user_id, item_kind, item_id, reminder_kind, due_date) DO NOTHING
RETURNING user_id`

export const TEST_SLOT_UPDATE_SQL = `UPDATE notification_settings
SET last_test_at = $2::timestamptz
WHERE user_id = $1
  AND (last_test_at IS NULL OR last_test_at <= $2::timestamptz - interval '1 minute')
RETURNING user_id`

const TEST_SLOT_INSERT_SQL = `INSERT INTO notification_settings (user_id, email_enabled, last_test_at)
VALUES ($1, false, $2::timestamptz)
ON CONFLICT (user_id) DO NOTHING
RETURNING user_id`

/**
 * Users with a reminder already inside the send window who are started on one tick.
 * Applied after window filtering, so a user with nothing to send does not take a slot.
 * Sized as a budget for the Workers Free cron (10 ms CPU, 50 subrequests). Not measured on an isolate.
 */
export const DUE_USER_BATCH = 8

/** ISO due dates a tick can still send. Wider than one local day so every zone fits. */
export function claimedDueRange(now: Date): { from: string; to: string } {
  const [year, month, day] = now.toISOString().slice(0, 10).split('-').map(Number)
  const shift = (delta: number) => new Date(Date.UTC(year, (month ?? 1) - 1, (day ?? 1) + delta)).toISOString().slice(0, 10)
  return { from: shift(-2), to: shift(2) }
}

export function dueBatchSlot(now: Date): string {
  return String(Math.floor(now.getTime() / (15 * 60 * 1000)))
}

function mixHash(value: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** Stable cap for one tick. A later 15-minute slot reorders who is first. */
export function selectDueUserIds(userIds: string[], now: Date, limit = DUE_USER_BATCH): string[] {
  const slot = dueBatchSlot(now)
  return [...userIds]
    .sort((left, right) => {
      const byHash = mixHash(`${left}\n${slot}`) - mixHash(`${right}\n${slot}`)
      if (byHash !== 0) return byHash
      return left < right ? -1 : left > right ? 1 : 0
    })
    .slice(0, limit)
}

const DUE_SQL = `SELECT
  ns.user_id,
  ns.email AS settings_email,
  ns.timezone,
  ns.morning_time,
  ns.evening_time,
  u.email AS account_email,
  us.state AS state,
  json_agg(json_build_object(
    'item_kind', ir.item_kind,
    'item_id', ir.item_id,
    'reminder', ir.reminder
  )) AS reminders
FROM notification_settings ns
JOIN "user" u ON u.id = ns.user_id
JOIN user_state us ON us.user_id = ns.user_id
JOIN item_reminders ir ON ir.user_id = ns.user_id
  AND ir.reminder IN ('morning-of', 'night-before')
WHERE ns.email_enabled = true
GROUP BY ns.user_id, ns.email, ns.timezone, ns.morning_time, ns.evening_time, u.email, us.state`

type MemorySettings = StoredSettings & { lastTestAt: number | null }

const settingsByUser = new Map<string, MemorySettings>()
const itemsByUser = new Map<string, Map<string, ItemReminderRow>>()
const sentKeys = new Map<string, 'claimed' | 'sent' | 'failed'>()

export function resetReminderMemory(): void {
  settingsByUser.clear()
  itemsByUser.clear()
  sentKeys.clear()
}

function memorySettings(userId: string): MemorySettings {
  return settingsByUser.get(userId) ?? { ...defaultSettings(), lastTestAt: null }
}

function sendKeyId(key: SendKey): string {
  return [key.userId, key.itemKind, key.itemId, key.reminderKind, key.dueDate].join('\n')
}

function asAppState(value: unknown): AppState | null {
  if (typeof value === 'string') {
    try {
      return asAppState(JSON.parse(value))
    } catch {
      return null
    }
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const body = value as AppState
  if (!Array.isArray(body.tasks) || !Array.isArray(body.confidants)) return null
  return body
}

function settingsFrom(row: MemorySettings): StoredSettings {
  return {
    emailEnabled: row.emailEnabled,
    email: row.email,
    timezone: row.timezone,
    morningTime: row.morningTime,
    eveningTime: row.eveningTime,
  }
}

const memoryStore: ReminderStore = {
  async getSettings(userId) {
    return settingsFrom(memorySettings(userId))
  },
  async saveSettings(userId, settings) {
    const prev = settingsByUser.get(userId)
    settingsByUser.set(userId, { ...settings, lastTestAt: prev?.lastTestAt ?? null })
  },
  async listItemReminders(userId) {
    return [...(itemsByUser.get(userId)?.values() ?? [])]
  },
  async setItemReminder(userId, kind, itemId, reminder) {
    let map = itemsByUser.get(userId)
    if (!map) {
      map = new Map()
      itemsByUser.set(userId, map)
    }
    map.set(`${kind}\n${itemId}`, { userId, itemKind: kind, itemId, reminder })
  },
  async claimSend(key) {
    const id = sendKeyId(key)
    if (sentKeys.has(id)) return false
    sentKeys.set(id, 'claimed')
    return true
  },
  async markSent(key) {
    const id = sendKeyId(key)
    if (!sentKeys.has(id)) return
    sentKeys.set(id, 'sent')
  },
  async markFailed(key) {
    const id = sendKeyId(key)
    if (!sentKeys.has(id)) return
    sentKeys.set(id, 'failed')
  },
  async takeTestSlot(userId, now) {
    const current = memorySettings(userId)
    if (current.lastTestAt !== null && now.getTime() - current.lastTestAt < 60_000) return false
    settingsByUser.set(userId, { ...current, lastTestAt: now.getTime() })
    return true
  },
  async listDueCandidates(_now) {
    const accounts = new Map(listMemoryAuthUsers().map((user) => [user.id, user.email]))
    const candidates: DueCandidate[] = []
    for (const [userId, settings] of settingsByUser) {
      if (!settings.emailEnabled) continue
      if (!accounts.has(userId) || !readMemoryState(userId)) continue
      const reminders = [...(itemsByUser.get(userId)?.values() ?? [])].filter(
        (row) => row.reminder === 'morning-of' || row.reminder === 'night-before',
      )
      if (reminders.length === 0) continue
      const accountEmail = accounts.get(userId)
      const state = readMemoryState(userId)
      if (!accountEmail || !state) continue
      candidates.push({
        userId,
        accountEmail,
        settings: settingsFrom(settings),
        state,
        reminders,
      })
    }
    return candidates
  },
  async listClaimed(userIds, now) {
    const wanted = new Set(userIds)
    const range = claimedDueRange(now)
    const keys: SendKey[] = []
    for (const id of sentKeys.keys()) {
      const [userId, itemKind, itemId, reminderKind, dueDate] = id.split('\n')
      if (!userId || !wanted.has(userId) || !dueDate) continue
      if (dueDate < range.from || dueDate > range.to) continue
      if (!isKind(itemKind) || !itemId || (reminderKind !== 'morning-of' && reminderKind !== 'night-before')) continue
      keys.push({ userId, itemKind, itemId, reminderKind, dueDate })
    }
    return keys
  },
}

function asBool(value: unknown): boolean {
  return value === true || value === 't' || value === 'true' || value === 1
}

function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function settingsFromRow(row: Record<string, unknown>): StoredSettings {
  const morning = textOrNull(row.morning_time)
  const evening = textOrNull(row.evening_time)
  return {
    emailEnabled: asBool(row.email_enabled),
    email: textOrNull(row.email),
    timezone: textOrNull(row.timezone),
    morningTime: morning && TIME_RE.test(morning) ? morning : '08:00',
    eveningTime: evening && TIME_RE.test(evening) ? evening : '20:00',
  }
}

function isKind(value: unknown): value is ReminderItemKind {
  return value === 'task' || value === 'deadline'
}

function isSetting(value: unknown): value is ReminderSetting {
  return value === 'off' || value === 'morning-of' || value === 'night-before'
}

function asReminderRows(value: unknown, userId: string): ItemReminderRow[] {
  let raw = value
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw)
    } catch {
      return []
    }
  }
  if (!Array.isArray(raw)) return []
  const items: ItemReminderRow[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const row = entry as { item_kind?: unknown; item_id?: unknown; reminder?: unknown }
    if (!isKind(row.item_kind) || typeof row.item_id !== 'string' || !isSetting(row.reminder)) continue
    if (row.reminder === 'off') continue
    items.push({ userId, itemKind: row.item_kind, itemId: row.item_id, reminder: row.reminder })
  }
  return items
}

function asSendKey(row: Record<string, unknown>): SendKey | null {
  const userId = textOrNull(row.user_id)
  const dueDate = textOrNull(row.due_date)
  const itemId = textOrNull(row.item_id)
  if (!userId || !dueDate || !itemId || !isKind(row.item_kind)) return null
  if (row.reminder_kind !== 'morning-of' && row.reminder_kind !== 'night-before') return null
  return { userId, itemKind: row.item_kind, itemId, reminderKind: row.reminder_kind, dueDate }
}

export function reminderStoreFromQuery(query: SqlQuery): ReminderStore {
  return {
    async getSettings(userId) {
      const rows = await query(
        `SELECT email_enabled, email, timezone, morning_time, evening_time
         FROM notification_settings WHERE user_id = $1`,
        [userId],
      )
      const row = rows[0]
      if (!row) return defaultSettings()
      return settingsFromRow(row)
    },
    async saveSettings(userId, settings) {
      await query(
        `INSERT INTO notification_settings
           (user_id, email_enabled, email, timezone, morning_time, evening_time)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id) DO UPDATE SET
           email_enabled = EXCLUDED.email_enabled,
           email = EXCLUDED.email,
           timezone = EXCLUDED.timezone,
           morning_time = EXCLUDED.morning_time,
           evening_time = EXCLUDED.evening_time,
           updated_at = now()`,
        [
          userId,
          settings.emailEnabled,
          settings.email,
          settings.timezone,
          settings.morningTime,
          settings.eveningTime,
        ],
      )
    },
    async listItemReminders(userId) {
      const rows = await query(
        `SELECT item_kind, item_id, reminder FROM item_reminders WHERE user_id = $1`,
        [userId],
      )
      const items: ItemReminderRow[] = []
      for (const row of rows) {
        if (!isKind(row.item_kind) || typeof row.item_id !== 'string' || !isSetting(row.reminder)) continue
        items.push({ userId, itemKind: row.item_kind, itemId: row.item_id, reminder: row.reminder })
      }
      return items
    },
    async setItemReminder(userId, kind, itemId, reminder) {
      await query(
        `INSERT INTO item_reminders (user_id, item_kind, item_id, reminder)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, item_kind, item_id) DO UPDATE SET
           reminder = EXCLUDED.reminder,
           updated_at = now()`,
        [userId, kind, itemId, reminder],
      )
    },
    async claimSend(key) {
      const rows = await query(CLAIM_SQL, [key.userId, key.itemKind, key.itemId, key.reminderKind, key.dueDate])
      return rows.length > 0
    },
    async markSent(key) {
      await query(
        `UPDATE sent_reminders SET status = 'sent', sent_at = now()
         WHERE user_id = $1 AND item_kind = $2 AND item_id = $3
           AND reminder_kind = $4 AND due_date = $5`,
        [key.userId, key.itemKind, key.itemId, key.reminderKind, key.dueDate],
      )
    },
    async markFailed(key) {
      await query(
        `UPDATE sent_reminders SET status = 'failed'
         WHERE user_id = $1 AND item_kind = $2 AND item_id = $3
           AND reminder_kind = $4 AND due_date = $5`,
        [key.userId, key.itemKind, key.itemId, key.reminderKind, key.dueDate],
      )
    },
    async takeTestSlot(userId, now) {
      const stamp = now.toISOString()
      const updated = await query(TEST_SLOT_UPDATE_SQL, [userId, stamp])
      if (updated.length > 0) return true
      const inserted = await query(TEST_SLOT_INSERT_SQL, [userId, stamp])
      return inserted.length > 0
    },
    async listDueCandidates(_now) {
      const rows = await query(DUE_SQL, [])
      const candidates: DueCandidate[] = []
      for (const row of rows) {
        const userId = textOrNull(row.user_id)
        const accountEmail = textOrNull(row.account_email)
        if (!userId || !accountEmail) continue
        const state = asAppState(row.state)
        if (!state) continue
        const reminders = asReminderRows(row.reminders, userId)
        if (reminders.length === 0) continue
        candidates.push({
          userId,
          accountEmail,
          settings: settingsFromRow({
            email_enabled: true,
            email: row.settings_email,
            timezone: row.timezone,
            morning_time: row.morning_time,
            evening_time: row.evening_time,
          }),
          state,
          reminders,
        })
      }
      return candidates
    },
    async listClaimed(userIds, now) {
      if (userIds.length === 0) return []
      const range = claimedDueRange(now)
      const placeholders = userIds.map((_, index) => `$${index + 1}`).join(', ')
      const rows = await query(
        `SELECT user_id, item_kind, item_id, reminder_kind, due_date
         FROM sent_reminders
         WHERE user_id IN (${placeholders})
           AND due_date >= $${userIds.length + 1}
           AND due_date <= $${userIds.length + 2}`,
        [...userIds, range.from, range.to],
      )
      const keys: SendKey[] = []
      for (const row of rows) {
        const key = asSendKey(row)
        if (key) keys.push(key)
      }
      return keys
    },
  }
}

export function reminderStoreFor(env: { DATABASE_URL?: string } | undefined): ReminderStore {
  const raw = env?.DATABASE_URL
  const url = typeof raw === 'string' ? raw.trim() : ''
  if (!url) return memoryStore
  const client = getDb(url).$client
  return reminderStoreFromQuery(async (text, params) => {
    const result: unknown = await client.query(text, params as never[])
    if (Array.isArray(result)) return result as Record<string, unknown>[]
    if (result && typeof result === 'object' && 'rows' in result && Array.isArray(result.rows)) {
      return result.rows as Record<string, unknown>[]
    }
    return []
  })
}

/** Read one user's AppState. Null when they have no row. Throws if the database call fails. */
export async function readStoredAppState(env: { DATABASE_URL?: string } | undefined, userId: string): Promise<AppState | null> {
  const raw = env?.DATABASE_URL
  const url = typeof raw === 'string' ? raw.trim() : ''
  if (!url) return readMemoryState(userId)
  const db = getDb(url)
  const rows = await db.select().from(userState).where(eq(userState.userId, userId)).limit(1)
  const state = rows[0]?.state
  return asAppState(state)
}
