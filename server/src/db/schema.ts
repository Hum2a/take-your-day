// Drizzle ORM schema for Take Your Day (Neon Postgres).
// Apply server/src/db/migrations/0001_init.sql with `npm run db:migrate`
// (DATABASE_URL in the environment or in gitignored .env).
// The API persists the whole AppState JSON in `user_state`, one row for
// the fixed MVP user id. There is no auth yet. `tasks`, `confidants` and
// `day_logs` are the queryable shape for later features; the API does not
// write them yet.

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
})

export const dayLogs = pgTable('day_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: text('user_id').notNull(),
  date: text('date').notNull(),
  slots: jsonb('slots').$type<Record<string, string>>().notNull(),
  completed: jsonb('completed').$type<string[]>().notNull(),
})
