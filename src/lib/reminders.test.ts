import { describe, expect, it } from 'vitest'
import {
  normalizeNotificationSettings,
  normalizeReminderItems,
  reminderSavedLabel,
  reminderStatusLabel,
  type NotificationSettings,
} from './reminders'

const settings: NotificationSettings = {
  emailEnabled: true,
  email: null,
  accountEmail: 'you@example.com',
  timezone: 'Europe/London',
  effectiveTimezone: 'Europe/London',
  morningTime: '08:00',
  eveningTime: '20:00',
}

describe('normalizeNotificationSettings', () => {
  it('keeps a well-formed payload', () => {
    expect(normalizeNotificationSettings(settings)).toEqual(settings)
  })

  it('defaults the master switch off and repairs bad times', () => {
    const out = normalizeNotificationSettings({
      accountEmail: 'you@example.com',
      email: '  ',
      timezone: '',
      morningTime: '25:99',
      eveningTime: '7pm',
    })
    expect(out).toEqual({
      emailEnabled: false,
      email: null,
      accountEmail: 'you@example.com',
      timezone: null,
      effectiveTimezone: null,
      morningTime: '08:00',
      eveningTime: '20:00',
    })
  })

  it('rejects non-settings payloads', () => {
    expect(normalizeNotificationSettings(null)).toBeNull()
    expect(normalizeNotificationSettings({ error: 'unauthorized' })).toBeNull()
    expect(normalizeNotificationSettings([])).toBeNull()
  })
})

describe('normalizeReminderItems', () => {
  it('maps choices and due dates by kind:id', () => {
    const out = normalizeReminderItems({
      items: [
        { kind: 'task', id: 't1', title: 'Read', dueDate: '2026-12-12', reminder: 'morning-of', done: false },
        { kind: 'deadline', id: 'd1', title: 'Exam', dueDate: null, reminder: 'bogus', done: false },
        { kind: 'event', id: 'e1', title: 'Nope', dueDate: '2026-12-12', reminder: 'morning-of', done: false },
      ],
    })
    expect(out).toEqual({
      choices: { 'task:t1': 'morning-of', 'deadline:d1': 'off' },
      dueDates: { 'task:t1': '2026-12-12', 'deadline:d1': null },
    })
  })

  it('rejects payloads without an items array', () => {
    expect(normalizeReminderItems({ error: 'unauthorized' })).toBeNull()
    expect(normalizeReminderItems(null)).toBeNull()
  })
})

describe('reminder labels', () => {
  it('saved labels name the choice', () => {
    expect(reminderSavedLabel('morning-of')).toBe('Reminder set — morning of')
    expect(reminderSavedLabel('night-before')).toBe('Reminder set — night before')
    expect(reminderSavedLabel('off')).toBe('Reminder off')
  })

  it('never calls a reminder active when it cannot send', () => {
    const base = { choice: 'morning-of' as const, loadState: 'ready' as const, settings, dueDate: '2026-12-12', today: '2026-12-11' }
    expect(reminderStatusLabel(base)).toContain('Email reminder on')
    expect(reminderStatusLabel({ ...base, loadState: 'signed-out' })).toContain('need an account')
    expect(reminderStatusLabel({ ...base, loadState: 'error' })).toContain('nothing was saved')
    expect(reminderStatusLabel({ ...base, settings: { ...settings, emailEnabled: false } })).toContain("off in Settings")
    expect(reminderStatusLabel({ ...base, settings: { ...settings, effectiveTimezone: null } })).toContain('timezone')
    expect(reminderStatusLabel({ ...base, dueDate: null })).toContain('no due day')
    expect(reminderStatusLabel({ ...base, dueDate: '2026-12-10' })).toContain('day has passed')
    expect(reminderStatusLabel({ ...base, done: true })).toContain('this is done')
    expect(reminderStatusLabel({ ...base, choice: 'off' })).toContain('No email reminder')
  })
})
