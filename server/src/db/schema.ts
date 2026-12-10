// Drizzle ORM schema for Take Your Day (Neon Postgres).
// Apply server/src/db/migrations/*.sql in order with `npm run db:migrate`
// (DATABASE_URL in the environment or in gitignored .env): 0001_init.sql
// then 0002_v1.sql. The API persists the whole AppState JSON in
// `user_state`, one row for the fixed user id. There is no auth yet.
// `tasks`, `confidants`, `day_logs`, and the v1 tables are the queryable
// shape for later features; the API does not write them yet.

import { integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const userState = pgTable('user_state', {
  id: uuid('id').defaultRandom().primaryKey(),
  // Single-user MVP: one row, id '00000000-0000-0000-0000-000000000001'.
  // Multi-user later: replace with a real user id / auth.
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

/** Later tier: real local spots (gym, library, café, park, home, …). */
export const locations = pgTable('locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  name: text('name').notNull(),
  icon: text('icon').notNull().default('📍'),
  blurb: text('blurb').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})
