import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { emptyState, type AppState, type Task } from '../../src/lib/types.ts'
import { listMemoryAuthUsers } from './auth.ts'
import app, { resetMemoryState } from './app.ts'
import { CLAIM_SQL, claimedDueRange, DUE_USER_BATCH, reminderStoreFor, reminderStoreFromQuery, selectDueUserIds, TEST_SLOT_UPDATE_SQL, type ReminderStore, type SqlQuery } from './reminder-store.ts'
import {
  deliverReminders,
  effectiveTimezone,
  isCalendarDate,
  OWNER_FALLBACK_TIMEZONE,
  readUnsubscribe,
  REMINDER_SEND_BATCH,
  reminderWindow,
  runScheduledReminders,
  signUnsubscribe,
  taskDueDate,
  type ReminderWindow,
} from './reminders.ts'

const AUTH_ENV = {
  BETTER_AUTH_SECRET: 'test-better-auth-secret-32chars-ok',
  BETTER_AUTH_URL: 'http://localhost:8787',
  RESEND_API_KEY: 'test-resend-key',
  AUTH_EMAIL_FROM: 'Take Your Day <reminders@humza.website>',
  OWNER_EMAIL: 'owner@example.com',
  AUTH_USE_MEMORY: '1',
}
const ORIGIN = 'http://localhost:8787'
const SECRET = AUTH_ENV.BETTER_AUTH_SECRET

function cookieHeader(res: Response): string {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : []
  return list.map((cookie) => cookie.split(';')[0] ?? '').filter(Boolean).join('; ')
}

async function signIn(email: string, env: Record<string, string> = AUTH_ENV): Promise<string> {
  const sent: string[] = []
  const realFetch = globalThis.fetch.bind(globalThis)
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (target.startsWith('https://api.resend.com/')) {
      sent.push(typeof init?.body === 'string' ? init.body : '')
      return new Response(JSON.stringify({ id: 'email_test' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    }
    return realFetch(input, init)
  })
  try {
    const post = await app.request(
      `${ORIGIN}/api/auth/sign-in/magic-link`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: ORIGIN },
        body: JSON.stringify({ email, callbackURL: '/' }),
      },
      env,
    )
    expect(post.status, await post.clone().text()).toBe(200)
    const link = sent.join('\n').match(/https?:\/\/[^\s"<\\]+/)?.[0]
    expect(link).toBeTruthy()
    const verifyUrl = new URL(link ?? ORIGIN)
    const verify = await app.request(
      `${ORIGIN}${verifyUrl.pathname}${verifyUrl.search}`,
      { method: 'GET', redirect: 'manual' },
      env,
    )
    const cookie = cookieHeader(verify)
    expect(cookie.length, `verify status ${verify.status}`).toBeGreaterThan(0)
    return cookie
  } finally {
    spy.mockRestore()
  }
}

function userId(email: string): string {
  const found = listMemoryAuthUsers().find((user) => user.email.toLowerCase() === email.toLowerCase())
  if (!found) throw new Error(`no user for ${email}`)
  return found.id
}

function task(partial: Partial<Task> & Pick<Task, 'id' | 'title'>): Task {
  return {
    stats: ['knowledge'],
    difficulty: 'normal',
    done: false,
    ...partial,
  }
}

function stateFor(tasks: Task[], extra: Partial<AppState> = {}): AppState {
  return { ...emptyState(), ...extra, tasks, deadlines: extra.deadlines ?? [] }
}

async function saveState(cookie: string, state: AppState, env: Record<string, string> = AUTH_ENV) {
  const res = await app.request(
    '/api/state',
    {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(state),
    },
    env,
  )
  expect(res.status).toBe(200)
}

async function putSettings(cookie: string, body: unknown, env: Record<string, string> = AUTH_ENV) {
  return app.request(
    '/api/notification-settings',
    {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
    env,
  )
}

async function putReminder(cookie: string, kind: string, id: string, reminder: string, env: Record<string, string> = AUTH_ENV) {
  return app.request(
    `/api/reminders/${kind}/${id}`,
    {
      method: 'PUT',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ reminder }),
    },
    env,
  )
}

beforeEach(() => {
  resetMemoryState()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('reminder windows', () => {
  function at(iso: string, zone: string, due: string, setting: 'morning-of' | 'night-before', times?: { morning?: string; evening?: string }): ReminderWindow {
    return reminderWindow({
      now: new Date(iso),
      timeZone: zone,
      morningTime: times?.morning ?? '08:00',
      eveningTime: times?.evening ?? '20:00',
      dueDate: due,
      setting,
    })
  }

  it('uses the local morning across DST, not the UTC clock', () => {
    expect(at('2026-07-15T06:59:00.000Z', 'Europe/London', '2026-07-15', 'morning-of')).toBe('wait')
    expect(at('2026-07-15T07:00:00.000Z', 'Europe/London', '2026-07-15', 'morning-of')).toBe('send')
    expect(at('2026-01-15T07:59:00.000Z', 'Europe/London', '2026-01-15', 'morning-of')).toBe('wait')
    expect(at('2026-01-15T08:00:00.000Z', 'Europe/London', '2026-01-15', 'morning-of')).toBe('send')
    expect(at('2026-03-08T11:59:00.000Z', 'America/New_York', '2026-03-08', 'morning-of')).toBe('wait')
    expect(at('2026-03-08T12:00:00.000Z', 'America/New_York', '2026-03-08', 'morning-of')).toBe('send')
    expect(at('2026-03-09T03:59:00.000Z', 'America/New_York', '2026-03-08', 'morning-of')).toBe('send')
    expect(at('2026-03-09T05:00:00.000Z', 'America/New_York', '2026-03-08', 'morning-of')).toBe('missed')
  })

  it('sends night-before only on the previous local evening', () => {
    expect(at('2026-03-08T00:59:00.000Z', 'America/New_York', '2026-03-08', 'night-before')).toBe('wait')
    expect(at('2026-03-08T01:00:00.000Z', 'America/New_York', '2026-03-08', 'night-before')).toBe('send')
    expect(at('2026-03-08T05:00:00.000Z', 'America/New_York', '2026-03-08', 'night-before')).toBe('missed')
    expect(at('2026-10-24T18:59:00.000Z', 'Europe/London', '2026-10-25', 'night-before')).toBe('wait')
    expect(at('2026-10-24T19:00:00.000Z', 'Europe/London', '2026-10-25', 'night-before')).toBe('send')
  })

  it('keeps the calendar date on both sides of the date line', () => {
    expect(at('2026-12-10T17:59:00.000Z', 'Pacific/Kiritimati', '2026-12-11', 'morning-of')).toBe('wait')
    expect(at('2026-12-10T18:00:00.000Z', 'Pacific/Kiritimati', '2026-12-11', 'morning-of')).toBe('send')
    expect(at('2026-12-12T06:59:00.000Z', 'Pacific/Pago_Pago', '2026-12-12', 'night-before')).toBe('wait')
    expect(at('2026-12-12T07:00:00.000Z', 'Pacific/Pago_Pago', '2026-12-12', 'night-before')).toBe('send')
    expect(at('2026-12-12T11:00:00.000Z', 'Pacific/Pago_Pago', '2026-12-12', 'night-before')).toBe('missed')
  })

  it('honours a custom morning time', () => {
    expect(at('2026-01-15T09:29:00.000Z', 'Europe/London', '2026-01-15', 'morning-of', { morning: '09:30' })).toBe('wait')
    expect(at('2026-01-15T09:30:00.000Z', 'Europe/London', '2026-01-15', 'morning-of', { morning: '09:30' })).toBe('send')
  })
})

describe('due dates read from AppState', () => {
  it('prefers an upcoming slot day over the day the task was created', () => {
    const item = task({ id: 't1', title: 'Read', date: '2026-01-01' })
    const days = {
      '2026-01-01': { date: '2026-01-01', slots: { morning: 't1' }, completed: [] },
      '2026-01-20': { date: '2026-01-20', slots: { evening: 't1' }, completed: [] },
    }
    expect(taskDueDate(item, days, '2026-01-15')).toBe('2026-01-20')
  })

  it('uses task.date when the task is not in a slot', () => {
    expect(taskDueDate(task({ id: 't1', title: 'Read', date: '2026-02-02' }), {}, '2026-01-15')).toBe('2026-02-02')
  })

  it('does not revive a task whose slot days are all in the past', () => {
    const item = task({ id: 't1', title: 'Read', date: '2026-04-01' })
    const days = { '2026-01-02': { date: '2026-01-02', slots: { morning: 't1' }, completed: [] } }
    expect(taskDueDate(item, days, '2026-01-15')).toBeNull()
  })

  it('ignores a deadline with no calendar date and a task with neither date nor slot', () => {
    expect(taskDueDate(task({ id: 't1', title: 'Loose' }), {}, '2026-01-15')).toBeNull()
  })

  it('rejects a calendar date that does not exist', () => {
    expect(isCalendarDate('2026-02-31')).toBe(false)
    expect(isCalendarDate('2026-02-29')).toBe(false)
    expect(isCalendarDate('2024-02-29')).toBe(true)
    expect(taskDueDate(task({ id: 't1', title: 'Read', date: '2026-02-31' }), {}, '2026-01-15')).toBeNull()
    const item = task({ id: 't1', title: 'Read', date: '2026-02-28' })
    const days = { '2026-02-31': { date: '2026-02-31', slots: { morning: 't1' }, completed: [] } }
    expect(taskDueDate(item, days, '2026-01-15')).toBe('2026-02-28')
    expect(reminderWindow({
      now: new Date('2026-03-03T12:00:00.000Z'),
      timeZone: 'UTC',
      morningTime: '08:00',
      eveningTime: '20:00',
      dueDate: '2026-02-31',
      setting: 'morning-of',
    })).toBe('missed')
  })
})

describe('unsubscribe token', () => {
  it('round-trips one item and rejects a different secret', async () => {
    const token = await signUnsubscribe(SECRET, { u: 'user-a', k: 'task', i: 't1' })
    await expect(readUnsubscribe(SECRET, token)).resolves.toEqual({ u: 'user-a', k: 'task', i: 't1' })
    await expect(readUnsubscribe('other-secret-other-secret-other', token)).resolves.toBeNull()
    await expect(readUnsubscribe(SECRET, `${token}x`)).resolves.toBeNull()
  })
})

describe('delivery', () => {
  const now = new Date('2026-01-15T08:00:00.000Z')

  async function enable(cookie: string, timezone: string | null) {
    const res = await putSettings(cookie, {
      emailEnabled: true,
      timezone,
      morningTime: '08:00',
      eveningTime: '20:00',
    })
    expect(res.status).toBe(200)
  }

  it('does not send when the master switch is off or the item is off', async () => {
    const cookie = await signIn('a@example.com')
    await saveState(cookie, stateFor([task({ id: 't1', title: 'Read', date: '2026-01-15' })]))
    expect((await putReminder(cookie, 'task', 't1', 'morning-of')).status).toBe(200)
    const sent: string[] = []
    await deliverReminders({
      now,
      store: reminderStoreFor({}),
      ownerEmail: AUTH_ENV.OWNER_EMAIL,
      appOrigin: ORIGIN,
      secret: SECRET,
      send: async (email) => {
        sent.push(email.to)
      },
    })
    expect(sent).toEqual([])

    await enable(cookie, 'Europe/London')
    expect((await putReminder(cookie, 'task', 't1', 'off')).status).toBe(200)
    await deliverReminders({
      now,
      store: reminderStoreFor({}),
      ownerEmail: AUTH_ENV.OWNER_EMAIL,
      appOrigin: ORIGIN,
      secret: SECRET,
      send: async (email) => {
        sent.push(email.to)
      },
    })
    expect(sent).toEqual([])
  })

  it('does not send a night-before after the due day has started', async () => {
    const cookie = await signIn('a@example.com')
    await saveState(cookie, stateFor([task({ id: 't1', title: 'Read', date: '2026-01-15' })]))
    await enable(cookie, 'Europe/London')
    await putReminder(cookie, 'task', 't1', 'night-before')
    const sent: string[] = []
    await deliverReminders({
      now,
      store: reminderStoreFor({}),
      appOrigin: ORIGIN,
      secret: SECRET,
      send: async (email) => {
        sent.push(email.to)
      },
    })
    expect(sent).toEqual([])
  })

  it('sends the owner in Europe/London when they never saved a timezone, and not another user', async () => {
    const owner = await signIn('owner@example.com')
    const other = await signIn('b@example.com')
    const item = task({
      id: 't1',
      title: 'Read with Maya',
      date: '2026-01-15',
      stats: ['knowledge'],
      confidantId: 'c1',
      targetId: 'target-1',
    })
    const state = stateFor([item], {
      confidants: [
        { id: 'c1', name: 'Maya', arcana: 'Lovers', colour: '#fff', rank: 1, points: 0, note: 'secret note' },
      ],
      targets: [
        { id: 'target-1', title: 'Ship it', date: '2026-02-01', rewardStat: 'knowledge', status: 'active', createdAt: '2026-01-01T00:00:00.000Z' },
      ],
    })
    await saveState(owner, state)
    await saveState(other, stateFor([task({ id: 't1', title: 'Other', date: '2026-01-15' })]))
    await enable(owner, null)
    await putSettings(other, { emailEnabled: true, timezone: null })
    await putReminder(owner, 'task', 't1', 'morning-of')
    await putReminder(other, 'task', 't1', 'morning-of')
    const sent: { to: string; text: string }[] = []
    await deliverReminders({
      now,
      store: reminderStoreFor({}),
      ownerEmail: AUTH_ENV.OWNER_EMAIL,
      appOrigin: ORIGIN,
      secret: SECRET,
      send: async (email) => {
        sent.push({ to: email.to, text: email.text })
      },
    })
    expect(sent.map((email) => email.to)).toEqual(['owner@example.com'])
    expect(sent[0]?.text).toContain('You asked to be reminded about')
    expect(sent[0]?.text).toContain('Read with Maya')
    expect(sent[0]?.text).toContain('Knowledge')
    expect(sent[0]?.text).toContain('Confidant Maya')
    expect(sent[0]?.text).toContain('Calling Card Ship it')
    expect(sent[0]?.text).not.toContain('secret note')
    expect(sent[0]?.text).toContain(`${ORIGIN}/api/reminders/unsubscribe?token=`)
  })

  it('sends once when two runs overlap, and does not retry a failed claim', async () => {
    const cookie = await signIn('a@example.com')
    await saveState(
      cookie,
      stateFor([
        task({ id: 'a-boom', title: 'Boom', date: '2026-01-15' }),
        task({ id: 'b-ok', title: 'Ok', date: '2026-01-15' }),
      ]),
    )
    await enable(cookie, 'Europe/London')
    await putReminder(cookie, 'task', 'a-boom', 'morning-of')
    await putReminder(cookie, 'task', 'b-ok', 'morning-of')
    let calls = 0
    const send = async (email: { to: string; subject: string }) => {
      calls += 1
      if (email.subject.includes('Boom')) throw new Error('Resend rejected the message (500)')
    }
    const input = {
      now,
      store: reminderStoreFor({}),
      appOrigin: ORIGIN,
      secret: SECRET,
      send,
    }
    await Promise.all([deliverReminders(input), deliverReminders(input)])
    expect(calls).toBe(2)
    calls = 0
    await deliverReminders({ ...input, send: async () => { calls += 1 } })
    expect(calls).toBe(0)
  })

  it('claims with insert-on-conflict and still sends the other item when one send throws', async () => {
    expect(CLAIM_SQL).toMatch(/ON CONFLICT \(user_id, item_kind, item_id, reminder_kind, due_date\) DO NOTHING/)
    expect(CLAIM_SQL).toMatch(/RETURNING user_id/)
    expect(TEST_SLOT_UPDATE_SQL).toMatch(/interval '1 minute'/)

    const sent = new Set<string>()
    const titles: string[] = []
    const state = stateFor([
      task({ id: 'a-boom', title: 'Boom', date: '2026-01-15' }),
      task({ id: 'b-ok', title: 'Ok', date: '2026-01-15' }),
    ])
    const query: SqlQuery = async (text, params) => {
      if (text.includes('INSERT INTO sent_reminders')) {
        const key = params.slice(0, 5).join('|')
        if (sent.has(key)) return []
        sent.add(key)
        return [{ user_id: params[0] }]
      }
      if (text.startsWith('UPDATE sent_reminders')) return []
      if (text.includes('FROM notification_settings ns')) {
        return [
          {
            user_id: 'user-a',
            settings_email: null,
            timezone: 'Europe/London',
            morning_time: '08:00',
            evening_time: '20:00',
            account_email: 'a@example.com',
            state,
            reminders: [
              { item_kind: 'task', item_id: 'a-boom', reminder: 'morning-of' },
              { item_kind: 'task', item_id: 'b-ok', reminder: 'morning-of' },
            ],
          },
          {
            user_id: 'user-b',
            settings_email: null,
            timezone: 'Europe/London',
            morning_time: '08:00',
            evening_time: '20:00',
            account_email: 'b@example.com',
            state: stateFor([task({ id: 'only-b', title: 'B only', date: '2026-01-15' })]),
            reminders: [{ item_kind: 'task', item_id: 'only-b', reminder: 'morning-of' }],
          },
        ]
      }
      return []
    }
    const store = reminderStoreFromQuery(query)
    const input = {
      now,
      store,
      appOrigin: ORIGIN,
      secret: SECRET,
      send: async (email: { to: string; subject: string }) => {
        titles.push(`${email.to}:${email.subject}`)
        if (email.subject.includes('Boom')) throw new Error('send failed')
      },
    }
    await Promise.all([deliverReminders(input), deliverReminders(input)])
    expect(titles.filter((line) => line.startsWith('a@example.com'))).toHaveLength(2)
    expect(titles.filter((line) => line.includes('Boom'))).toHaveLength(1)
    expect(titles.filter((line) => line.includes('Ok'))).toHaveLength(1)
    expect(titles.some((line) => line.startsWith('b@example.com'))).toBe(true)
    expect(titles.filter((line) => line.startsWith('b@example.com'))).toHaveLength(1)
    const again: string[] = []
    await deliverReminders({
      ...input,
      send: async (email) => {
        again.push(email.to)
      },
    })
    expect(again).toEqual([])
  })

  it('does not call Resend when the key is missing', async () => {
    const cookie = await signIn('a@example.com')
    await saveState(cookie, stateFor([task({ id: 't1', title: 'Read', date: '2026-01-15' })]))
    await enable(cookie, 'Europe/London')
    await putReminder(cookie, 'task', 't1', 'morning-of')
    const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      throw new Error('network should not be used')
    })
    await runScheduledReminders({ ...AUTH_ENV, RESEND_API_KEY: '' }, now)
    expect(spy).not.toHaveBeenCalled()
    spy.mockRestore()
    const sent: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (target.startsWith('https://api.resend.com/')) {
        sent.push(target)
        return new Response(JSON.stringify({ id: 'email_test' }), { status: 200 })
      }
      throw new Error(`unexpected ${target}`)
    })
    await runScheduledReminders(AUTH_ENV, now)
    expect(sent).toEqual(['https://api.resend.com/emails'])
  })

  it('sends one batch per run and the rest on the next run', async () => {
    const cookie = await signIn('a@example.com')
    const tasks = Array.from({ length: REMINDER_SEND_BATCH + 3 }, (_, index) => (
      task({ id: `t${index}`, title: `Read ${index}`, date: '2026-01-15' })
    ))
    await saveState(cookie, stateFor(tasks))
    await enable(cookie, 'Europe/London')
    for (const item of tasks) {
      expect((await putReminder(cookie, 'task', item.id, 'morning-of')).status).toBe(200)
    }
    const sent: string[] = []
    const input = {
      now,
      store: reminderStoreFor({}),
      ownerEmail: AUTH_ENV.OWNER_EMAIL,
      appOrigin: ORIGIN,
      secret: SECRET,
    }
    await deliverReminders({
      ...input,
      send: async (email) => {
        sent.push(email.subject)
      },
    })
    expect(sent).toHaveLength(REMINDER_SEND_BATCH)
    expect(new Set(sent).size).toBe(REMINDER_SEND_BATCH)
    await deliverReminders({
      ...input,
      send: async (email) => {
        sent.push(email.subject)
      },
    })
    expect(sent).toHaveLength(tasks.length)
    expect(new Set(sent).size).toBe(tasks.length)
    for (const item of tasks) expect(sent.some((subject) => subject.includes(item.title))).toBe(true)
  })

  it('does not give a send-window slot to a user who has nothing to send', async () => {
    const now = new Date('2026-01-15T08:00:00.000Z')
    const candidate = (userId: string, email: string, date: string) => ({
      userId,
      accountEmail: email,
      settings: { emailEnabled: true, email: null, timezone: 'Europe/London', morningTime: '08:00', eveningTime: '20:00' },
      state: stateFor([task({ id: 't1', title: email, date })]),
      reminders: [{ userId, itemKind: 'task' as const, itemId: 't1', reminder: 'morning-of' as const }],
    })
    const waiting = Array.from({ length: DUE_USER_BATCH }, (_, index) => candidate(`wait-${index}`, `wait-${index}@example.com`, '2026-01-20'))
    const due = candidate('due-user', 'due@example.com', '2026-01-15')
    const sent: string[] = []
    const store: ReminderStore = {
      async getSettings() { return due.settings },
      async saveSettings() {},
      async listItemReminders() { return [] },
      async setItemReminder() {},
      async claimSend() { return true },
      async markSent() {},
      async markFailed() {},
      async takeTestSlot() { return true },
      async listDueCandidates() { return [...waiting, due] },
      async listClaimed() { return [] },
    }
    await deliverReminders({
      now,
      store,
      appOrigin: ORIGIN,
      secret: SECRET,
      send: async (email) => {
        sent.push(email.to)
      },
    })
    expect(sent).toEqual(['due@example.com'])
  })

  it('round-robins the send budget so one user does not take every slot', async () => {
    const now = new Date('2026-01-15T08:00:00.000Z')
    const many = Array.from({ length: REMINDER_SEND_BATCH }, (_, index) => task({ id: `a${index}`, title: `A ${index}`, date: '2026-01-15' }))
    const candidate = (userId: string, email: string, tasks: Task[]) => ({
      userId,
      accountEmail: email,
      settings: { emailEnabled: true, email: null, timezone: 'Europe/London', morningTime: '08:00', eveningTime: '20:00' },
      state: stateFor(tasks),
      reminders: tasks.map((item) => ({ userId, itemKind: 'task' as const, itemId: item.id, reminder: 'morning-of' as const })),
    })
    const sent: string[] = []
    const store: ReminderStore = {
      async getSettings() { return candidate('a', 'a@example.com', many).settings },
      async saveSettings() {},
      async listItemReminders() { return [] },
      async setItemReminder() {},
      async claimSend() { return true },
      async markSent() {},
      async markFailed() {},
      async takeTestSlot() { return true },
      async listDueCandidates() {
        return [
          candidate('user-a', 'a@example.com', many),
          candidate('user-b', 'b@example.com', [task({ id: 'b1', title: 'B only', date: '2026-01-15' })]),
        ]
      },
      async listClaimed() { return [] },
    }
    await deliverReminders({
      now,
      store,
      appOrigin: ORIGIN,
      secret: SECRET,
      send: async (email) => {
        sent.push(email.to)
      },
    })
    expect(sent).toHaveLength(REMINDER_SEND_BATCH)
    expect(sent.filter((to) => to === 'b@example.com')).toEqual(['b@example.com'])
    expect(sent.filter((to) => to === 'a@example.com')).toHaveLength(REMINDER_SEND_BATCH - 1)
  })
})

describe('reminder API', () => {
  it('requires a session and defaults the master switch to off', async () => {
    const missing = await app.request('/api/notification-settings', {}, AUTH_ENV)
    expect(missing.status).toBe(401)
    const list = await app.request('/api/reminders', {}, AUTH_ENV)
    expect(list.status).toBe(401)
    const cookie = await signIn('a@example.com')
    const settings = await app.request('/api/notification-settings', { headers: { cookie } }, AUTH_ENV)
    expect(settings.status).toBe(200)
    await expect(settings.json()).resolves.toMatchObject({
      emailEnabled: false,
      email: null,
      accountEmail: 'a@example.com',
      timezone: null,
      effectiveTimezone: null,
      morningTime: '08:00',
      eveningTime: '20:00',
    })
  })

  it('uses Europe/London only as the owner fallback', () => {
    expect(effectiveTimezone({ emailEnabled: true, email: null, timezone: null, morningTime: '08:00', eveningTime: '20:00' }, 'owner@example.com', 'owner@example.com')).toBe(OWNER_FALLBACK_TIMEZONE)
    expect(effectiveTimezone({ emailEnabled: true, email: null, timezone: null, morningTime: '08:00', eveningTime: '20:00' }, 'a@example.com', 'owner@example.com')).toBeNull()
  })

  it('isolates reminder edits and lets one unsubscribe token turn off only its item', async () => {
    const cookieA = await signIn('a@example.com')
    const cookieB = await signIn('b@example.com')
    await saveState(cookieA, stateFor([
      task({ id: 'shared', title: 'A shared', date: '2026-02-01' }),
      task({ id: 'only-a', title: 'Only A', date: '2026-02-01' }),
    ], { deadlines: [{ id: 'd1', title: 'Exam', date: '2026-03-01', note: 'chapter 4' }] }))
    await saveState(cookieB, stateFor([task({ id: 'shared', title: 'B shared', date: '2026-02-01' })]))

    expect((await putReminder(cookieA, 'task', 'shared', 'morning-of')).status).toBe(200)
    expect((await putReminder(cookieA, 'task', 'only-a', 'night-before')).status).toBe(200)
    expect((await putReminder(cookieA, 'deadline', 'd1', 'morning-of')).status).toBe(200)
    expect((await putReminder(cookieB, 'task', 'shared', 'off')).status).toBe(200)
    const missing = await putReminder(cookieB, 'task', 'only-a', 'morning-of')
    expect(missing.status).toBe(404)

    const listA = await app.request('/api/reminders', { headers: { cookie: cookieA } }, AUTH_ENV)
    const listB = await app.request('/api/reminders', { headers: { cookie: cookieB } }, AUTH_ENV)
    const bodyA = await listA.json() as { items: { id: string; reminder: string; dueDate: string | null }[] }
    const bodyB = await listB.json() as { items: { id: string; reminder: string }[] }
    expect(bodyA.items.find((item) => item.id === 'shared')?.reminder).toBe('morning-of')
    expect(bodyA.items.find((item) => item.id === 'only-a')?.reminder).toBe('night-before')
    expect(bodyA.items.find((item) => item.id === 'd1')?.dueDate).toBe('2026-03-01')
    expect(bodyB.items.map((item) => item.id)).toEqual(['shared'])
    expect(bodyB.items[0]?.reminder).toBe('off')

    const token = await signUnsubscribe(SECRET, { u: userId('a@example.com'), k: 'task', i: 'shared' })
    const preview = await app.request(`/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`, {}, AUTH_ENV)
    expect(preview.status).toBe(200)
    const previewPage = await preview.text()
    expect(previewPage).toContain('Turn this reminder off')
    expect(previewPage).toContain('does not change that reminder until you confirm')
    expect(previewPage).not.toContain('Reminder turned off')
    const stillOn = await (await app.request('/api/reminders', { headers: { cookie: cookieA } }, AUTH_ENV)).json() as { items: { id: string; reminder: string }[] }
    expect(stillOn.items.find((item) => item.id === 'shared')?.reminder).toBe('morning-of')

    const off = await app.request('/api/reminders/unsubscribe', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
    }, AUTH_ENV)
    expect(off.status).toBe(200)
    const page = await off.text()
    expect(page).toContain('Reminder turned off')
    expect(page).toContain('A shared')
    const afterA = await (await app.request('/api/reminders', { headers: { cookie: cookieA } }, AUTH_ENV)).json() as { items: { id: string; reminder: string }[] }
    expect(afterA.items.find((item) => item.id === 'shared')?.reminder).toBe('off')
    expect(afterA.items.find((item) => item.id === 'only-a')?.reminder).toBe('night-before')
    const afterB = await (await app.request('/api/reminders', { headers: { cookie: cookieB } }, AUTH_ENV)).json() as { items: { id: string; reminder: string }[] }
    expect(afterB.items[0]?.reminder).toBe('off')

    const forged = await signUnsubscribe('nope-nope-nope-nope-nope-nope', { u: userId('a@example.com'), k: 'task', i: 'only-a' })
    const rejected = await app.request(`/api/reminders/unsubscribe?token=${encodeURIComponent(forged)}`, {}, AUTH_ENV)
    expect(rejected.status).toBe(400)
    const still = await (await app.request('/api/reminders', { headers: { cookie: cookieA } }, AUTH_ENV)).json() as { items: { id: string; reminder: string }[] }
    expect(still.items.find((item) => item.id === 'only-a')?.reminder).toBe('night-before')
  })

  it('sends a test only to the signed-in address and only once a minute', async () => {
    const cookie = await signIn('a@example.com')
    await saveState(cookie, stateFor([task({ id: 't1', title: 'Read', date: '2026-02-02', stats: ['guts'] })]))
    const bodies: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (target.startsWith('https://api.resend.com/')) {
        bodies.push(typeof init?.body === 'string' ? init.body : '')
        return new Response(JSON.stringify({ id: 'email_test' }), { status: 200 })
      }
      throw new Error(`unexpected ${target}`)
    })
    const first = await app.request(
      '/api/reminders/test',
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'task', id: 't1', to: 'evil@example.com' }),
      },
      AUTH_ENV,
    )
    expect(first.status).toBe(200)
    expect(bodies).toHaveLength(1)
    const payload = JSON.parse(bodies[0] ?? '{}') as { to: string[]; text: string; subject: string }
    expect(payload.to).toEqual(['a@example.com'])
    expect(payload.text).toContain('You asked to be reminded about')
    expect(payload.text).toContain('Guts')
    expect(payload.subject.startsWith('Test reminder:')).toBe(true)
    expect(JSON.stringify(payload)).not.toContain('evil@example.com')

    const second = await app.request(
      '/api/reminders/test',
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'task', id: 't1' }),
      },
      AUTH_ENV,
    )
    expect(second.status).toBe(429)
    expect(bodies).toHaveLength(1)

    const other = await signIn('b@example.com')
    const foreign = await app.request(
      '/api/reminders/test',
      {
        method: 'POST',
        headers: { cookie: other, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'task', id: 't1' }),
      },
      AUTH_ENV,
    )
    expect(foreign.status).toBe(404)
    expect(bodies).toHaveLength(1)
  })

  it('does not send a test when Resend is not configured', async () => {
    const cookie = await signIn('a@example.com')
    await saveState(cookie, stateFor([task({ id: 't1', title: 'Read', date: '2026-02-02' })]))
    const env = { ...AUTH_ENV, RESEND_API_KEY: '   ' }
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('should not send'))
    const res = await app.request(
      '/api/reminders/test',
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'task', id: 't1' }),
      },
      env,
    )
    expect(res.status).toBe(503)
    expect(spy).not.toHaveBeenCalled()
  })

  it('rejects a bad timezone and a reminder on someone else’s kind', async () => {
    const cookie = await signIn('a@example.com')
    const bad = await putSettings(cookie, { timezone: 'Not/AZone' })
    expect(bad.status).toBe(400)
    const good = await putSettings(cookie, { timezone: 'America/New_York', emailEnabled: false })
    expect(good.status).toBe(200)
    await expect(good.json()).resolves.toMatchObject({ timezone: 'America/New_York', effectiveTimezone: 'America/New_York' })
    const reminder = await putReminder(cookie, 'task', 'missing', 'morning-of')
    expect(reminder.status).toBe(404)
  })

  it('sends a test when an earlier task entry is null', async () => {
    const cookie = await signIn('a@example.com')
    const state = stateFor([task({ id: 't1', title: 'Read', date: '2026-02-02' })])
    state.tasks.unshift(null as unknown as Task)
    await saveState(cookie, state)
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (target.startsWith('https://api.resend.com/')) {
        return new Response(JSON.stringify({ id: 'email_test' }), { status: 200 })
      }
      throw new Error(`unexpected ${target}`)
    })
    const res = await app.request(
      '/api/reminders/test',
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'task', id: 't1' }),
      },
      AUTH_ENV,
    )
    expect(res.status).toBe(200)
  })

  it('sends a test to the account address and ignores a notification override', async () => {
    const cookie = await signIn('a@example.com')
    await saveState(cookie, stateFor([task({ id: 't1', title: 'Read', date: '2026-02-02' })]))
    expect((await putSettings(cookie, { email: 'other@example.com' })).status).toBe(200)
    const bodies: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const target = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (target.startsWith('https://api.resend.com/')) {
        bodies.push(typeof init?.body === 'string' ? init.body : '')
        return new Response(JSON.stringify({ id: 'email_test' }), { status: 200 })
      }
      throw new Error(`unexpected ${target}`)
    })
    const res = await app.request(
      '/api/reminders/test',
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'task', id: 't1', to: 'evil@example.com' }),
      },
      AUTH_ENV,
    )
    expect(res.status).toBe(200)
    const payload = JSON.parse(bodies[0] ?? '{}') as { to: string[] }
    expect(payload.to).toEqual(['a@example.com'])
    expect(JSON.stringify(payload)).not.toContain('other@example.com')
    expect(JSON.stringify(payload)).not.toContain('evil@example.com')
  })

  it('returns the unsubscribe page when the form body cannot be parsed', async () => {
    const res = await app.request(
      '/api/reminders/unsubscribe',
      {
        method: 'POST',
        headers: { 'content-type': 'multipart/form-data; boundary=----not-a-real-boundary' },
        body: 'this is not a multipart body',
      },
      AUTH_ENV,
    )
    expect(res.status).toBe(400)
    expect(await res.text()).toContain('This link is not valid')
  })
})

describe('cron batch', () => {
  it('rotates which due users a tick starts once the cap is passed', () => {
    const ids = Array.from({ length: DUE_USER_BATCH + 1 }, (_, index) => `user-${index}`)
    const now = new Date('2026-01-15T08:00:00.000Z')
    const first = selectDueUserIds(ids, now)
    expect(first).toHaveLength(DUE_USER_BATCH)
    const leftOut = ids.find((id) => !first.includes(id))
    expect(leftOut).toBeTruthy()
    const found = Array.from({ length: 64 }, (_, step) => step + 1).some((step) => (
      selectDueUserIds(ids, new Date(now.getTime() + step * 15 * 60 * 1000)).includes(leftOut ?? '')
    ))
    expect(found).toBe(true)
  })

  it('loads each user state once', async () => {
    const seen: { text: string; params: unknown[] }[] = []
    const store = reminderStoreFromQuery(async (text, params) => {
      seen.push({ text, params })
      return [{
        user_id: 'u1',
        settings_email: null,
        timezone: 'Europe/London',
        morning_time: '08:00',
        evening_time: '99:99',
        account_email: 'a@example.com',
        state: stateFor([
          task({ id: 't1', title: 'Read', date: '2026-01-15' }),
          task({ id: 't2', title: 'Write', date: '2026-01-16' }),
        ]),
        reminders: [
          { item_kind: 'task', item_id: 't1', reminder: 'morning-of' },
          { item_kind: 'task', item_id: 't2', reminder: 'night-before' },
        ],
      }]
    })
    const now = new Date('2026-01-15T08:00:00.000Z')
    const rows = await store.listDueCandidates(now)
    expect(seen[0]?.text).toContain('json_agg')
    expect(seen[0]?.text).toContain('GROUP BY')
    expect(seen[0]?.text).not.toContain('LIMIT')
    expect(seen[0]?.params).toEqual([])
    expect(rows).toHaveLength(1)
    expect(rows[0]?.reminders).toHaveLength(2)
    expect(rows[0]?.settings.eveningTime).toBe('20:00')
  })

  it('bounds claimed rows to recent due dates', async () => {
    const seen: { text: string; params: unknown[] }[] = []
    const store = reminderStoreFromQuery(async (text, params) => {
      seen.push({ text, params })
      return []
    })
    const now = new Date('2026-01-15T08:00:00.000Z')
    await store.listClaimed(['user-a'], now)
    expect(seen[0]?.text).toContain('due_date >=')
    expect(seen[0]?.text).toContain('due_date <=')
    expect(seen[0]?.params).toEqual(['user-a', claimedDueRange(now).from, claimedDueRange(now).to])
    expect(claimedDueRange(now)).toEqual({ from: '2026-01-13', to: '2026-01-17' })
  })
})
