// Drizzle ORM schema for Take Your Day (Neon Postgres).
// NOT connected to a real database in this checkout — there is no
// DATABASE_URL. This schema is the contract for when one is supplied:
// run `npm run db:push` (drizzle-kit) or apply
// server/src/db/migrations/0001_init.sql in the Neon console.
// One row per user in `user_state` holds the whole AppState JSON (the MVP
// has no accounts); the `tasks`, `confidants` and `day_logs` tables mirror
// the same data in queryable form for later features (reports, recurring
// tasks). Keep both in sync when the Neon layer is wired up — see
// server/src/db.ts.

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
