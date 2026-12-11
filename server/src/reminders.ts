// Per-item email reminders.
//
// The choice (off | morning-of | night-before) lives in item_reminders,
// keyed by the signed-in user's id plus the task or deadline id from
// their AppState JSON. Due dates are read from that JSON at send time:
//
// - Deadline: deadline.date when it is YYYY-MM-DD.
// - Task: the earliest day-log date, today or later in the user's zone,
//   whose slots include the task id. addTask stamps task.date with the
//   day it was created, while Tomorrow's planner only fills a future
//   slot, so a slot day wins. With no slot day, task.date is the due day.
//   Slot days that are all in the past mean there is nothing to send.
//   A done task is skipped. A recurring task sends again on a new due date
//   because the sent_reminders key includes that date.
//
// night-before sends at or after evening time (default 20:00) on the local
// day before the due date, and never once that due date has started.
// morning-of sends at or after morning time (default 08:00) on the due
// date, and never on a later local date.
//
// email_enabled defaults to false. An opted-in item still does not send
// until the user turns the master switch on. The owner account, and only
// that account, falls back to Europe/London when timezone was never saved.

import type { AppState, Deadline, ReminderItemKind, ReminderSetting, Task } from '../../src/lib/types.ts'
import { STATS } from '../../src/lib/types.ts'
import type { AuthBindings, SessionUser } from './auth.ts'
import { emailsMatch } from './claim.ts'
import { DEFAULT_AUTH_EMAIL_FROM, sendResendEmail, type OutboundEmail } from './email.ts'
import {
  readStoredAppState,
  reminderStoreFor,
  selectDueUserIds,
  type DueCandidate,
  type ItemReminderRow,
  type ReminderStore,
  type SendKey,
  type StoredSettings,
} from './reminder-store.ts'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const OWNER_FALLBACK_TIMEZONE = 'Europe/London'
/** Emails started in one cron tick. Each one is a claim, a Resend call, and a status write. */
export const REMINDER_SEND_BATCH = 12

export function isCalendarDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false
  const year = Number(value.slice(0, 4))
  const month = Number(value.slice(5, 7))
  const day = Number(value.slice(8, 10))
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function isIanaTimeZone(timeZone: string): boolean {
  if (!timeZone || timeZone.length > 100 || timeZone.includes(' ')) return false
  try {
    Intl.DateTimeFormat('en-US', { timeZone }).format(0)
    return true
  } catch {
    return false
  }
}

export function shiftIsoDate(iso: string, delta: number): string {
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10)
}

export function zonedCalendar(now: Date, timeZone: string): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? ''
  let hour = read('hour')
  if (hour === '24') hour = '00'
  return {
    date: `${read('year')}-${read('month')}-${read('day')}`,
    minutes: Number(hour) * 60 + Number(read('minute')),
  }
}

function minutesOf(value: string, fallback: number): number {
  const match = TIME_RE.exec(value)
  if (!match) return fallback
  return Number(match[1]) * 60 + Number(match[2])
}

export type ReminderWindow = 'wait' | 'send' | 'missed'

export function reminderWindow(input: {
  now: Date
  timeZone: string
  morningTime: string
  eveningTime: string
  dueDate: string
  setting: 'morning-of' | 'night-before'
}): ReminderWindow {
  if (!isCalendarDate(input.dueDate)) return 'missed'
  const local = zonedCalendar(input.now, input.timeZone)
  if (input.setting === 'morning-of') {
    if (local.date < input.dueDate) return 'wait'
    if (local.date > input.dueDate) return 'missed'
    return local.minutes >= minutesOf(input.morningTime, 8 * 60) ? 'send' : 'wait'
  }
  const night = shiftIsoDate(input.dueDate, -1)
  if (local.date < night) return 'wait'
  if (local.date > night) return 'missed'
  return local.minutes >= minutesOf(input.eveningTime, 20 * 60) ? 'send' : 'wait'
}

/** Earliest open due day for a task, or null when it cannot be reminded. */
export function taskDueDate(task: Task, days: AppState['days'] | undefined, localToday: string): string | null {
  const slotDays = Object.entries(days ?? {})
    .filter(([date, log]) => isCalendarDate(date) && Object.values(log?.slots ?? {}).includes(task.id))
    .map(([date]) => date)
    .sort()
  if (slotDays.length > 0) {
    return slotDays.find((date) => date >= localToday) ?? null
  }
  if (task.date && isCalendarDate(task.date)) return task.date
  return null
}

export function effectiveTimezone(
  settings: StoredSettings,
  accountEmail: string,
  ownerEmail: string | undefined,
): string | null {
  if (settings.timezone && isIanaTimeZone(settings.timezone)) return settings.timezone
  if (emailsMatch(accountEmail, ownerEmail)) return OWNER_FALLBACK_TIMEZONE
  return null
}

export function reminderRecipient(settings: StoredSettings, accountEmail: string): string | null {
  const chosen = (settings.email ?? accountEmail).trim()
  if (!chosen || chosen.length > 320 || !EMAIL_RE.test(chosen)) return null
  return chosen
}

export function parseSettingsPatch(body: unknown, current: StoredSettings): StoredSettings | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const record = body as Record<string, unknown>
  const next: StoredSettings = { ...current }
  if ('emailEnabled' in record) {
    if (typeof record.emailEnabled !== 'boolean') return null
    next.emailEnabled = record.emailEnabled
  }
  if ('email' in record) {
    if (record.email === null || record.email === '') next.email = null
    else if (typeof record.email === 'string') {
      const email = record.email.trim()
      if (!email || email.length > 320 || !EMAIL_RE.test(email)) return null
      next.email = email
    } else return null
  }
  if ('timezone' in record) {
    if (record.timezone === null || record.timezone === '') next.timezone = null
    else if (typeof record.timezone === 'string' && isIanaTimeZone(record.timezone.trim())) {
      next.timezone = record.timezone.trim()
    } else return null
  }
  if ('morningTime' in record) {
    if (typeof record.morningTime !== 'string' || !TIME_RE.test(record.morningTime)) return null
    next.morningTime = record.morningTime
  }
  if ('eveningTime' in record) {
    if (typeof record.eveningTime !== 'string' || !TIME_RE.test(record.eveningTime)) return null
    next.eveningTime = record.eveningTime
  }
  return next
}

function trimmed(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const next = value.trim()
  return next.length > 0 ? next : undefined
}

export function appOrigin(env: AuthBindings | undefined): string {
  const raw = trimmed(env?.BETTER_AUTH_URL)
  if (!raw) return 'http://localhost:8787'
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'http://localhost:8787'
    return url.origin
  } catch {
    return 'http://localhost:8787'
  }
}

function b64url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function b64urlDecode(value: string): Uint8Array | null {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  try {
    const binary = atob(padded + pad)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  } catch {
    return null
  }
}

async function hmacSha256(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body))
  return b64url(new Uint8Array(signature))
}

function safeEqual(left: string, right: string): boolean {
  const a = new TextEncoder().encode(left)
  const b = new TextEncoder().encode(right)
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

interface UnsubscribePayload {
  u: string
  k: ReminderItemKind
  i: string
}

export async function signUnsubscribe(secret: string, payload: UnsubscribePayload): Promise<string> {
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)))
  const signature = await hmacSha256(secret, body)
  return `${body}.${signature}`
}

export async function readUnsubscribe(secret: string, token: string): Promise<UnsubscribePayload | null> {
  const dot = token.indexOf('.')
  if (dot <= 0 || dot !== token.lastIndexOf('.')) return null
  const body = token.slice(0, dot)
  const signature = token.slice(dot + 1)
  const expected = await hmacSha256(secret, body)
  if (!safeEqual(signature, expected)) return null
  const raw = b64urlDecode(body)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(raw))
    if (!parsed || typeof parsed !== 'object') return null
    const record = parsed as { u?: unknown; k?: unknown; i?: unknown }
    if (typeof record.u !== 'string' || !record.u || record.u.length > 200) return null
    if (record.k !== 'task' && record.k !== 'deadline') return null
    if (typeof record.i !== 'string' || !record.i || record.i.length > 200) return null
    return { u: record.u, k: record.k, i: record.i }
  } catch {
    return null
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function oneLine(value: string, max: number): string {
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, max)
}

export function formatDueDay(iso: string): string {
  if (!isCalendarDate(iso)) return iso
  const [year, month, day] = iso.split('-').map(Number)
  if (!year || !month || !day) return iso
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

function taskPurpose(task: Task, state: AppState): string {
  const parts: string[] = []
  for (const key of task.stats ?? []) {
    const label = STATS.find((stat) => stat.key === key)?.label
    if (label) parts.push(label)
  }
  if (task.confidantId) {
    const name = state.confidants?.find((confidant) => confidant.id === task.confidantId)?.name
    const clean = name ? oneLine(name, 80) : ''
    parts.push(clean ? `Confidant ${clean}` : 'Confidant')
  }
  if (task.targetId) {
    const title = state.targets?.find((target) => target.id === task.targetId)?.title
    const clean = title ? oneLine(title, 120) : ''
    parts.push(clean ? `Calling Card ${clean}` : 'Calling Card')
  }
  return parts.join(' · ') || 'Mementos request'
}

function deadlinePurpose(deadline: Deadline): string {
  const note = deadline.note ? oneLine(deadline.note, 240) : ''
  return note ? `Deadline — ${note}` : 'Deadline'
}

export function renderReminderEmail(input: {
  title: string
  dueDate: string
  purpose: string
  origin: string
  token: string
  to: string
  test: boolean
}): OutboundEmail {
  const title = oneLine(input.title, 200) || 'Untitled'
  const day = formatDueDay(input.dueDate)
  const purpose = oneLine(input.purpose, 300) || 'Mementos request'
  const offUrl = `${input.origin}/api/reminders/unsubscribe?token=${encodeURIComponent(input.token)}`
  const appUrl = `${input.origin}/`
  const lead = `You asked to be reminded about “${title}”.`
  const testLine = input.test ? 'This is a test send to your own address.' : ''
  const text = [
    lead,
    '',
    `Day: ${day}`,
    `For: ${purpose}`,
    '',
    `Open Take Your Day: ${appUrl}`,
    '',
    `Open this page and confirm to turn this reminder off: ${offUrl}`,
    testLine,
  ]
    .filter((line, index, all) => line !== '' || all[index - 1] !== '')
    .join('\n')
  const html = [
    `<p>${escapeHtml(lead)}</p>`,
    `<p>Day: ${escapeHtml(day)}<br>For: ${escapeHtml(purpose)}</p>`,
    `<p><a href="${escapeHtml(appUrl)}">Open Take Your Day</a></p>`,
    `<p><a href="${escapeHtml(offUrl)}">Confirm turning this reminder off</a></p>`,
    testLine ? `<p>${escapeHtml(testLine)}</p>` : '',
  ].join('')
  return {
    to: input.to,
    subject: `${input.test ? 'Test reminder' : 'Reminder'}: ${title}`,
    text,
    html,
  }
}

interface PlannedSend {
  userId: string
  to: string
  kind: ReminderItemKind
  itemId: string
  title: string
  dueDate: string
  setting: 'morning-of' | 'night-before'
  purpose: string
}

function planCandidate(candidate: DueCandidate, now: Date, ownerEmail: string | undefined): PlannedSend[] {
  const zone = effectiveTimezone(candidate.settings, candidate.accountEmail, ownerEmail)
  if (!zone) {
    console.log(JSON.stringify({ reminder: 'skipped', userId: candidate.userId, reason: 'no timezone' }))
    return []
  }
  const to = reminderRecipient(candidate.settings, candidate.accountEmail)
  if (!to) {
    console.log(JSON.stringify({ reminder: 'skipped', userId: candidate.userId, reason: 'no address' }))
    return []
  }
  const localToday = zonedCalendar(now, zone).date
  const planned: PlannedSend[] = []
  for (const row of candidate.reminders) {
    const next = planRow(candidate, row, now, zone, localToday, to)
    if (next) planned.push(next)
  }
  planned.sort((a, b) => `${a.kind}:${a.itemId}`.localeCompare(`${b.kind}:${b.itemId}`))
  return planned
}

function planRow(
  candidate: DueCandidate,
  row: ItemReminderRow,
  now: Date,
  zone: string,
  localToday: string,
  to: string,
): PlannedSend | null {
  if (row.reminder !== 'morning-of' && row.reminder !== 'night-before') return null
  if (row.itemKind === 'task') {
    const task = candidate.state.tasks.find((item) => item?.id === row.itemId)
    if (!task || task.done || !oneLine(task.title ?? '', 200)) return null
    const dueDate = taskDueDate(task, candidate.state.days, localToday)
    if (!dueDate) return null
    const window = reminderWindow({
      now,
      timeZone: zone,
      morningTime: candidate.settings.morningTime,
      eveningTime: candidate.settings.eveningTime,
      dueDate,
      setting: row.reminder,
    })
    if (window !== 'send') return null
    return {
      userId: candidate.userId,
      to,
      kind: 'task',
      itemId: task.id,
      title: task.title,
      dueDate,
      setting: row.reminder,
      purpose: taskPurpose(task, candidate.state),
    }
  }
  const deadline = (candidate.state.deadlines ?? []).find((item) => item?.id === row.itemId)
  if (!deadline || !isCalendarDate(deadline.date) || !oneLine(deadline.title ?? '', 200)) return null
  const window = reminderWindow({
    now,
    timeZone: zone,
    morningTime: candidate.settings.morningTime,
    eveningTime: candidate.settings.eveningTime,
    dueDate: deadline.date,
    setting: row.reminder,
  })
  if (window !== 'send') return null
  return {
    userId: candidate.userId,
    to,
    kind: 'deadline',
    itemId: deadline.id,
    title: deadline.title,
    dueDate: deadline.date,
    setting: row.reminder,
    purpose: deadlinePurpose(deadline),
  }
}

function roundRobin<T>(lists: T[][]): T[] {
  const indexes = lists.map(() => 0)
  const queued: T[] = []
  let progressed = true
  while (progressed) {
    progressed = false
    for (let index = 0; index < lists.length; index += 1) {
      const list = lists[index] ?? []
      const cursor = indexes[index] ?? 0
      const item = list[cursor]
      if (!item) continue
      indexes[index] = cursor + 1
      queued.push(item)
      progressed = true
    }
  }
  return queued
}

function logResult(result: 'sent' | 'failed', item: PlannedSend): void {
  const line = JSON.stringify({
    reminder: result,
    userId: item.userId,
    itemKind: item.kind,
    itemId: item.itemId,
    reminderKind: item.setting,
    dueDate: item.dueDate,
  })
  if (result === 'sent') console.log(line)
  else console.error(line)
}

export async function deliverReminders(options: {
  now: Date
  store: ReminderStore
  ownerEmail?: string
  appOrigin: string
  secret: string
  send: (email: OutboundEmail) => Promise<void>
}): Promise<void> {
  let candidates: DueCandidate[] = []
  try {
    candidates = await options.store.listDueCandidates(options.now)
  } catch {
    console.error(JSON.stringify({ reminder: 'error', reason: 'list failed' }))
    return
  }
  const work: PlannedSend[] = []
  for (const candidate of candidates) {
    try {
      work.push(...planCandidate(candidate, options.now, options.ownerEmail))
    } catch {
      console.error(JSON.stringify({ reminder: 'error', userId: candidate.userId, reason: 'plan failed' }))
    }
  }
  let claimed: SendKey[] = []
  try {
    claimed = await options.store.listClaimed(candidates.map((candidate) => candidate.userId), options.now)
  } catch {
    console.error(JSON.stringify({ reminder: 'error', reason: 'claim list failed' }))
    return
  }
  const already = new Set(claimed.map((key) => [key.userId, key.itemKind, key.itemId, key.reminderKind, key.dueDate].join('\n')))
  const pending = work.filter((item) => !already.has([item.userId, item.kind, item.itemId, item.setting, item.dueDate].join('\n')))
  const pendingByUser = new Map<string, PlannedSend[]>()
  for (const item of pending) {
    const list = pendingByUser.get(item.userId) ?? []
    list.push(item)
    pendingByUser.set(item.userId, list)
  }
  const selected = selectDueUserIds([...pendingByUser.keys()], options.now)
  const queued = roundRobin(selected.map((userId) => pendingByUser.get(userId) ?? []))
  const batch = queued.slice(0, REMINDER_SEND_BATCH)
  const deferred = pending.length - batch.length
  if (deferred > 0) {
    console.log(JSON.stringify({ reminder: 'deferred', reason: 'batch', waiting: deferred }))
  }
  for (const item of batch) {
    const key: SendKey = {
      userId: item.userId,
      itemKind: item.kind,
      itemId: item.itemId,
      reminderKind: item.setting,
      dueDate: item.dueDate,
    }
    try {
      const claimed = await options.store.claimSend(key)
      if (!claimed) continue
      try {
        const token = await signUnsubscribe(options.secret, { u: item.userId, k: item.kind, i: item.itemId })
        await options.send(
          renderReminderEmail({
            title: item.title,
            dueDate: item.dueDate,
            purpose: item.purpose,
            origin: options.appOrigin,
            token,
            to: item.to,
            test: false,
          }),
        )
        await options.store.markSent(key)
        logResult('sent', item)
      } catch {
        try {
          await options.store.markFailed(key)
        } catch {
          console.error(JSON.stringify({ reminder: 'error', userId: item.userId, itemId: item.itemId, reason: 'mark failed' }))
        }
        logResult('failed', item)
      }
    } catch {
      console.error(JSON.stringify({ reminder: 'error', userId: item.userId, itemId: item.itemId, reason: 'claim failed' }))
    }
  }
}

export async function runScheduledReminders(env: AuthBindings | undefined, now = new Date()): Promise<void> {
  try {
    const secret = trimmed(env?.BETTER_AUTH_SECRET)
    const apiKey = trimmed(env?.RESEND_API_KEY)
    if (!secret || !apiKey) {
      console.log(JSON.stringify({ reminder: 'skipped', reason: 'email not configured' }))
      return
    }
    const from = trimmed(env?.AUTH_EMAIL_FROM) ?? DEFAULT_AUTH_EMAIL_FROM
    await deliverReminders({
      now,
      store: reminderStoreFor(env),
      ownerEmail: trimmed(env?.OWNER_EMAIL),
      appOrigin: appOrigin(env),
      secret,
      send: (email) => sendResendEmail({ apiKey, from, email }),
    })
  } catch {
    console.error(JSON.stringify({ reminder: 'error', reason: 'run failed' }))
  }
}

function settingsBody(settings: StoredSettings, accountEmail: string, ownerEmail: string | undefined) {
  return {
    emailEnabled: settings.emailEnabled,
    email: settings.email,
    accountEmail,
    timezone: settings.timezone,
    effectiveTimezone: effectiveTimezone(settings, accountEmail, ownerEmail),
    morningTime: settings.morningTime,
    eveningTime: settings.eveningTime,
  }
}

function isKind(value: string): value is ReminderItemKind {
  return value === 'task' || value === 'deadline'
}

function itemExists(state: AppState, kind: ReminderItemKind, itemId: string): boolean {
  if (kind === 'task') return state.tasks.some((task) => task?.id === itemId)
  return (state.deadlines ?? []).some((deadline) => deadline?.id === itemId)
}

export function reminderList(state: AppState, rows: ItemReminderRow[], localToday: string) {
  const chosen = new Map(rows.map((row) => [`${row.itemKind}:${row.itemId}`, row.reminder]))
  const items: {
    kind: ReminderItemKind
    id: string
    title: string
    dueDate: string | null
    reminder: ReminderSetting
    done: boolean
  }[] = []
  for (const task of state.tasks) {
    if (!task?.id) continue
    items.push({
      kind: 'task',
      id: task.id,
      title: task.title,
      dueDate: taskDueDate(task, state.days, localToday),
      reminder: chosen.get(`task:${task.id}`) ?? 'off',
      done: task.done === true,
    })
  }
  for (const deadline of state.deadlines ?? []) {
    if (!deadline?.id) continue
    items.push({
      kind: 'deadline',
      id: deadline.id,
      title: deadline.title,
      dueDate: isCalendarDate(deadline.date) ? deadline.date : null,
      reminder: chosen.get(`deadline:${deadline.id}`) ?? 'off',
      done: false,
    })
  }
  return items
}

async function loadState(env: AuthBindings | undefined, userId: string): Promise<AppState | null | Response> {
  try {
    return await readStoredAppState(env, userId)
  } catch {
    return Response.json({ error: 'database unreachable' }, { status: 503 })
  }
}

export async function handleGetSettings(env: AuthBindings | undefined, user: SessionUser): Promise<Response> {
  try {
    const settings = await reminderStoreFor(env).getSettings(user.id)
    return Response.json(settingsBody(settings, user.email, trimmed(env?.OWNER_EMAIL)))
  } catch {
    return Response.json({ error: 'database unreachable' }, { status: 503 })
  }
}

export async function handlePutSettings(env: AuthBindings | undefined, user: SessionUser, body: unknown): Promise<Response> {
  const store = reminderStoreFor(env)
  try {
    const current = await store.getSettings(user.id)
    const next = parseSettingsPatch(body, current)
    if (!next) return Response.json({ error: 'invalid notification settings' }, { status: 400 })
    await store.saveSettings(user.id, next)
    return Response.json(settingsBody(next, user.email, trimmed(env?.OWNER_EMAIL)))
  } catch {
    return Response.json({ error: 'database unreachable' }, { status: 503 })
  }
}

export async function handleListReminders(env: AuthBindings | undefined, user: SessionUser, now = new Date()): Promise<Response> {
  const store = reminderStoreFor(env)
  try {
    const state = await loadState(env, user.id)
    if (state instanceof Response) return state
    if (!state) return Response.json({ items: [] })
    const settings = await store.getSettings(user.id)
    const zone = effectiveTimezone(settings, user.email, trimmed(env?.OWNER_EMAIL)) ?? 'UTC'
    const rows = await store.listItemReminders(user.id)
    return Response.json({ items: reminderList(state, rows, zonedCalendar(now, zone).date) })
  } catch {
    return Response.json({ error: 'database unreachable' }, { status: 503 })
  }
}

export async function handlePutReminder(
  env: AuthBindings | undefined,
  user: SessionUser,
  kind: string,
  itemId: string,
  body: unknown,
): Promise<Response> {
  if (!isKind(kind) || !itemId || itemId.length > 200) {
    return Response.json({ error: 'invalid reminder' }, { status: 400 })
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'invalid reminder' }, { status: 400 })
  }
  const reminder = (body as { reminder?: unknown }).reminder
  if (reminder !== 'off' && reminder !== 'morning-of' && reminder !== 'night-before') {
    return Response.json({ error: 'invalid reminder' }, { status: 400 })
  }
  const state = await loadState(env, user.id)
  if (state instanceof Response) return state
  if (!state || !itemExists(state, kind, itemId)) {
    return Response.json({ error: 'item not found' }, { status: 404 })
  }
  try {
    await reminderStoreFor(env).setItemReminder(user.id, kind, itemId, reminder)
  } catch {
    return Response.json({ error: 'database unreachable' }, { status: 503 })
  }
  return Response.json({ kind, id: itemId, reminder })
}

export async function handleTestReminder(
  env: AuthBindings | undefined,
  user: SessionUser,
  body: unknown,
  now = new Date(),
): Promise<Response> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return Response.json({ error: 'invalid reminder' }, { status: 400 })
  }
  const kind = (body as { kind?: unknown }).kind
  const itemId = (body as { id?: unknown }).id
  if ((kind !== 'task' && kind !== 'deadline') || typeof itemId !== 'string' || !itemId || itemId.length > 200) {
    return Response.json({ error: 'invalid reminder' }, { status: 400 })
  }
  const apiKey = trimmed(env?.RESEND_API_KEY)
  const secret = trimmed(env?.BETTER_AUTH_SECRET)
  if (!apiKey || !secret) return Response.json({ error: 'email is not configured' }, { status: 503 })

  const state = await loadState(env, user.id)
  if (state instanceof Response) return state
  if (!state || !itemExists(state, kind, itemId)) {
    return Response.json({ error: 'item not found' }, { status: 404 })
  }
  const store = reminderStoreFor(env)
  let settings: StoredSettings
  try {
    settings = await store.getSettings(user.id)
  } catch {
    return Response.json({ error: 'database unreachable' }, { status: 503 })
  }
  const to = reminderRecipient({ ...settings, email: null }, user.email)
  if (!to) return Response.json({ error: 'invalid notification settings' }, { status: 400 })
  const zone = effectiveTimezone(settings, user.email, trimmed(env?.OWNER_EMAIL)) ?? 'UTC'
  const localToday = zonedCalendar(now, zone).date
  let title = ''
  let dueDate = localToday
  let purpose = ''
  if (kind === 'task') {
    const task = state.tasks.find((item) => item?.id === itemId)
    if (!task) return Response.json({ error: 'item not found' }, { status: 404 })
    title = task.title
    purpose = taskPurpose(task, state)
    dueDate = taskDueDate(task, state.days, localToday) ?? localToday
  } else {
    const deadline = (state.deadlines ?? []).find((item) => item?.id === itemId)
    if (!deadline) return Response.json({ error: 'item not found' }, { status: 404 })
    title = deadline.title
    purpose = deadlinePurpose(deadline)
    dueDate = isCalendarDate(deadline.date) ? deadline.date : localToday
  }
  let allowed = false
  try {
    allowed = await store.takeTestSlot(user.id, now)
  } catch {
    return Response.json({ error: 'database unreachable' }, { status: 503 })
  }
  if (!allowed) return Response.json({ error: 'try again in a minute' }, { status: 429 })
  try {
    const token = await signUnsubscribe(secret, { u: user.id, k: kind, i: itemId })
    const from = trimmed(env?.AUTH_EMAIL_FROM) ?? DEFAULT_AUTH_EMAIL_FROM
    await sendResendEmail({
      apiKey,
      from,
      email: renderReminderEmail({
        title,
        dueDate,
        purpose,
        origin: appOrigin(env),
        token,
        to,
        test: true,
      }),
    })
  } catch {
    console.error(JSON.stringify({ reminder: 'failed', userId: user.id, itemKind: kind, itemId, test: true }))
    return Response.json({ error: 'email failed' }, { status: 502 })
  }
  console.log(JSON.stringify({ reminder: 'test', userId: user.id, itemKind: kind, itemId }))
  return Response.json({ ok: true })
}

function unsubscribePage(status: number, html: string): Response {
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8' } })
}

function unsubscribeShell(origin: string, body: string): string {
  return `<!doctype html><meta charset="utf-8"><title>Take Your Day</title>${body}<p><a href="${escapeHtml(origin)}/">Back to Take Your Day</a></p>`
}

async function reminderTitle(env: AuthBindings | undefined, userId: string, kind: ReminderItemKind, itemId: string): Promise<string> {
  try {
    const state = await readStoredAppState(env, userId)
    if (!state) return ''
    if (kind === 'task') return state.tasks.find((task) => task?.id === itemId)?.title ?? ''
    return (state.deadlines ?? []).find((deadline) => deadline?.id === itemId)?.title ?? ''
  } catch {
    return ''
  }
}

/** GET shows a confirmation page. It does not change the reminder. */
export async function handleUnsubscribePreview(env: AuthBindings | undefined, token: string): Promise<Response> {
  const origin = appOrigin(env)
  const secret = trimmed(env?.BETTER_AUTH_SECRET)
  if (!secret) return unsubscribePage(503, unsubscribeShell(origin, '<p>Reminders are not available right now.</p>'))
  const payload = await readUnsubscribe(secret, token)
  if (!payload) return unsubscribePage(400, unsubscribeShell(origin, '<p>This link is not valid.</p>'))
  const title = oneLine(await reminderTitle(env, payload.u, payload.k, payload.i), 200)
  const about = title ? `You asked to be reminded about “${title}”.` : 'You asked to be reminded about this item.'
  const form = `<form method="post" action="${escapeHtml(origin)}/api/reminders/unsubscribe"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Turn this reminder off</button></form>`
  const body = `<p>${escapeHtml(about)}</p><p>This page does not change that reminder until you confirm.</p>${form}`
  return unsubscribePage(200, unsubscribeShell(origin, body))
}

/** POST from the confirmation form is what sets the reminder to off. */
export async function handleUnsubscribeConfirm(env: AuthBindings | undefined, token: string): Promise<Response> {
  const origin = appOrigin(env)
  const secret = trimmed(env?.BETTER_AUTH_SECRET)
  if (!secret) return unsubscribePage(503, unsubscribeShell(origin, '<p>Reminders are not available right now.</p>'))
  const payload = await readUnsubscribe(secret, token)
  if (!payload) return unsubscribePage(400, unsubscribeShell(origin, '<p>This link is not valid.</p>'))
  try {
    await reminderStoreFor(env).setItemReminder(payload.u, payload.k, payload.i, 'off')
  } catch {
    return unsubscribePage(503, unsubscribeShell(origin, '<p>Reminders are not available right now.</p>'))
  }
  console.log(JSON.stringify({ reminder: 'unsubscribed', userId: payload.u, itemKind: payload.k, itemId: payload.i }))
  const title = oneLine(await reminderTitle(env, payload.u, payload.k, payload.i), 200)
  const message = title ? `Reminder turned off for “${title}”.` : 'Reminder turned off.'
  return unsubscribePage(200, unsubscribeShell(origin, `<p>${escapeHtml(message)}</p>`))
}
