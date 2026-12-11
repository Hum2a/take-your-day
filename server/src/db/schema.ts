// Drizzle ORM schema for Take Your Day (Neon Postgres).
// Apply server/src/db/migrations/*.sql in filename order with `npm run db:migrate`.
// The runner records files in schema_migrations and skips ones already applied.
// The API persists the whole AppState JSON in `user_state`, one row per
// Better Auth user. `user.id` is text (see authUser below), and that same
// string is `user_state.user_id`. The legacy row
// 00000000-0000-0000-0000-000000000001 stays until OWNER_EMAIL claims it.
// `tasks`, `confidants`, `day_logs`, and the later tables are the queryable
// shape for later features; the API does not write them yet. Their user_id
// columns are the same text id when something does write them.
// Reminders are the exception: `notification_settings`, `item_reminders`,
// and `sent_reminders` are written by the API and the cron. Item titles
// and due dates still come from `user_state.state`, not from those tables.

import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core'

/**
 * Better Auth `user` table. The primary key column is `id`, type `text`.
 * Better Auth generates the value (a random string). It is not a Postgres
 * `uuid` and not `gen_random_uuid()`. `user_state.user_id` stores this
 * string. `notification_settings.user_id` is this same text id.
 */
export const authUser = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
})

export const authSession = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
)

export const authAccount = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true, mode: 'date' }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true, mode: 'date' }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('account_user_id_idx').on(table.userId)],
)

export const authVerification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true, mode: 'date' }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
)

/** Passed to the Better Auth Drizzle adapter. Keys are model names. */
export const authSchema = {
  user: authUser,
  session: authSession,
  account: authAccount,
  verification: authVerification,
}

export const userState = pgTable('user_state', {
  id: uuid('id').defaultRandom().primaryKey(),
  // Better Auth user.id (text). The legacy placeholder
  // 00000000-0000-0000-0000-000000000001 is not a session id.
  userId: text('user_id').notNull().unique(),
  state: jsonb('state').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const tasks = pgTable('tasks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  stats: jsonb('stats').$type<string[]>().notNull(),
  confidantId: uuid('confidant_id'),
  difficulty: text('difficulty').notNull().default('normal'),
  slot: text('slot'),
  date: text('date'),
  done: integer('done').notNull().default(0),
  doneDate: text('done_date'),
  // v1: free actions never consume a slot; setting is any|indoor|outdoor;
  // recurring is none|daily|weekly; fusedFrom lists the two source tasks.
  freeAction: integer('free_action').notNull().default(0),
  setting: text('setting'),
  recurring: text('recurring').notNull().default('none'),
  targetId: uuid('target_id'),
  fusedFrom: jsonb('fused_from').$type<string[]>(),
  // Later tier: a job shift's job, the fake yen it pays, and the local
  // spot it happens at.
  jobId: uuid('job_id'),
  yen: integer('yen').notNull().default(0),
  location: text('location'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const confidants = pgTable('confidants', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  arcana: text('arcana').notNull(),
  colour: text('colour').notNull().default('#e60012'),
  rank: integer('rank').notNull().default(1),
  points: integer('points').notNull().default(0),
  note: text('note').notNull().default(''),
  // v1: memories written at rank-ups; gates are stat gates for later ranks.
  memories: jsonb('memories').$type<string[]>().notNull().default([]),
  gates: jsonb('gates').$type<{ rank: number; stat: string; statRank: number }[]>().notNull().default([]),
  lastSeenDate: text('last_seen_date'),
})

export const dayLogs = pgTable('day_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  date: text('date').notNull(),
  slots: jsonb('slots').$type<Record<string, string>>().notNull(),
  completed: jsonb('completed').$type<string[]>().notNull(),
  // v1: weather tag for the day (sunny|cloudy|rainy).
  weather: text('weather'),
})

/** v1: Palace deadlines shown on the calendar with a countdown. */
export const deadlines = pgTable('deadlines', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  date: text('date').notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/** v1: Calling Card targets (big goals) and their sub-request steps. */
export const targets = pgTable('targets', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  date: text('date').notNull(),
  rewardStat: text('reward_stat').notNull(),
  status: text('status').notNull().default('active'),
  clearedDate: text('cleared_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const targetSteps = pgTable('target_steps', {
  id: uuid('id').defaultRandom().primaryKey(),
  targetId: uuid('target_id').notNull(),
  title: text('title').notNull(),
  done: integer('done').notNull().default(0),
  doneDate: text('done_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/** v1: downtime activities (books, films, places) that train a stat. */
export const downtime = pgTable('downtime', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  kind: text('kind').notNull(),
  stat: text('stat').notNull(),
  done: integer('done').notNull().default(0),
  doneDate: text('done_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/** Later tier: part-time jobs — a recurring slot activity that pays
 *  fake yen and trains stats. Yen is flavour only; it buys nothing. */
export const jobs = pgTable('jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  workplace: text('workplace').notNull().default(''),
  yenPerShift: integer('yen_per_shift').notNull().default(0),
  stats: jsonb('stats').$type<string[]>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/** Later tier: planned big event days (good days to look forward to). */
export const events = pgTable('events', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  title: text('title').notNull(),
  date: text('date').notNull(),
  note: text('note'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

/** Per-user email reminder master switch. `user_id` is `"user".id` (text). */
export const notificationSettings = pgTable('notification_settings', {
  userId: text('user_id')
    .primaryKey()
    .references(() => authUser.id, { onDelete: 'cascade' }),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  email: text('email'),
  timezone: text('timezone'),
  morningTime: text('morning_time').notNull().default('08:00'),
  eveningTime: text('evening_time').notNull().default('20:00'),
  lastTestAt: timestamp('last_test_at', { withTimezone: true, mode: 'date' }),
  updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
})

/** One reminder choice per task or deadline. The item itself stays in AppState JSON. */
export const itemReminders = pgTable(
  'item_reminders',
  {
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    itemKind: text('item_kind').notNull(),
    itemId: text('item_id').notNull(),
    reminder: text('reminder').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.itemKind, table.itemId] })],
)

/** Claimed before send. The primary key is the idempotency key. */
export const sentReminders = pgTable(
  'sent_reminders',
  {
    userId: text('user_id')
      .notNull()
      .references(() => authUser.id, { onDelete: 'cascade' }),
    itemKind: text('item_kind').notNull(),
    itemId: text('item_id').notNull(),
    reminderKind: text('reminder_kind').notNull(),
    dueDate: text('due_date').notNull(),
    status: text('status').notNull(),
    claimedAt: timestamp('claimed_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true, mode: 'date' }),
  },
  (table) => [
    primaryKey({
      columns: [table.userId, table.itemKind, table.itemId, table.reminderKind, table.dueDate],
    }),
  ],
)

/** Later tier: real local spots (gym, library, café, park, home, …). */
export const locations = pgTable('locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  icon: text('icon').notNull().default('📍'),
  blurb: text('blurb').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})
