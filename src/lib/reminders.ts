// Email reminder choices — pure helpers for the picker UI.
//
// The choice itself lives server-side in `item_reminders` (see the
// "Reminders (API contract for Turtwig)" section of AGENTS.md); it is
// deliberately NOT a field on Task/Deadline and never round-trips
// through PUT /api/state. These helpers only map, normalise and label
// what the API returns, so the UI can be honest about whether a
// reminder can actually send.

export type ReminderChoice = 'off' | 'morning-of' | 'night-before'
export type ReminderKind = 'task' | 'deadline'

export interface NotificationSettings {
  emailEnabled: boolean
  /** Override address; null = send to accountEmail. */
  email: string | null
  accountEmail: string
  /** Saved IANA zone; null = never saved. */
  timezone: string | null
  /** Zone the cron will use, or null when it will skip this user. */
  effectiveTimezone: string | null
  morningTime: string
  eveningTime: string
}

export interface ReminderItem {
  kind: ReminderKind
  id: string
  title: string
  dueDate: string | null
  reminder: ReminderChoice
  done: boolean
}

export const REMINDER_OPTIONS: { value: ReminderChoice; label: string; sub: string }[] = [
  { value: 'off', label: 'Off', sub: 'No email for this one' },
  { value: 'morning-of', label: 'Morning of', sub: 'Email on the day itself' },
  { value: 'night-before', label: 'Night before', sub: 'Email the evening before' },
]

export function isReminderChoice(value: unknown): value is ReminderChoice {
  return value === 'off' || value === 'morning-of' || value === 'night-before'
}

export function reminderKey(kind: ReminderKind, id: string): string {
  return `${kind}:${id}`
}

/** Toast copy for a saved choice. */
export function reminderSavedLabel(choice: ReminderChoice): string {
  if (choice === 'morning-of') return 'Reminder set — morning of'
  if (choice === 'night-before') return 'Reminder set — night before'
  return 'Reminder off'
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

function cleanTime(value: unknown, fallback: string): string {
  return typeof value === 'string' && TIME_RE.test(value) ? value : fallback
}

function cleanNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Normalise a settings payload from the API; null when it is not one. */
export function normalizeNotificationSettings(raw: unknown): NotificationSettings | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const r = raw as Record<string, unknown>
  if (typeof r.accountEmail !== 'string' || !r.accountEmail) return null
  return {
    emailEnabled: r.emailEnabled === true,
    email: cleanNullableString(r.email),
    accountEmail: r.accountEmail,
    timezone: cleanNullableString(r.timezone),
    effectiveTimezone: cleanNullableString(r.effectiveTimezone),
    morningTime: cleanTime(r.morningTime, '08:00'),
    eveningTime: cleanTime(r.eveningTime, '20:00'),
  }
}

/** Normalise the GET /api/reminders payload into a choice map + due dates. */
export function normalizeReminderItems(raw: unknown): {
  choices: Record<string, ReminderChoice>
  dueDates: Record<string, string | null>
} | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const items = (raw as Record<string, unknown>).items
  if (!Array.isArray(items)) return null
  const choices: Record<string, ReminderChoice> = {}
  const dueDates: Record<string, string | null> = {}
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const r = item as Record<string, unknown>
    if ((r.kind !== 'task' && r.kind !== 'deadline') || typeof r.id !== 'string') continue
    const key = reminderKey(r.kind, r.id)
    choices[key] = isReminderChoice(r.reminder) ? r.reminder : 'off'
    dueDates[key] = typeof r.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dueDate) ? r.dueDate : null
  }
  return { choices, dueDates }
}

export type ReminderLoadState = 'idle' | 'loading' | 'ready' | 'signed-out' | 'error'

/**
 * Honest one-line status under a picker: never call a reminder active
 * when it cannot send (signed out, master switch off, no timezone the
 * cron can use, no due day, already done, or the day has passed).
 */
export function reminderStatusLabel(input: {
  choice: ReminderChoice
  loadState: ReminderLoadState
  settings: NotificationSettings | null
  dueDate: string | null | undefined
  done?: boolean
  today: string
}): string {
  const { choice, loadState, settings, dueDate, done, today } = input
  if (loadState === 'signed-out') return 'Reminders need an account — sign in at the top of the app.'
  if (loadState === 'loading' || loadState === 'idle') return 'Checking your reminder settings…'
  if (loadState === 'error') return 'Could not reach the reminder service — nothing was saved.'
  if (choice === 'off') return 'No email reminder for this one.'
  if (done) return 'Set, but this is done — no email will send.'
  if (!settings?.emailEnabled) return "Reminders are off in Settings — this won't send yet."
  if (!settings.effectiveTimezone) return "Set your timezone in Settings → Reminders — this won't send yet."
  if (dueDate === null) return "Set, but this has no due day yet — slot it or date it and it will send."
  if (dueDate !== undefined && dueDate < today) return 'Set, but that day has passed — no email will send.'
  const when = choice === 'morning-of' ? `morning of ${dueDate ?? 'the day'}` : `night before ${dueDate ?? 'the day'}`
  return `Email reminder on — ${when}.`
}
