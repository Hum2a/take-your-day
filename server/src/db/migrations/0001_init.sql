-- Take Your Day — initial schema (Neon Postgres).
-- Apply in the Neon SQL console, or via `npm run db:push` once DATABASE_URL is set.
-- Matches server/src/db/schema.ts. Single-user MVP: user_id is a fixed
-- placeholder until accounts exist (see README.md).

CREATE TABLE IF NOT EXISTS user_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL UNIQUE,
  state JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  stats JSONB NOT NULL,
  confidant_id UUID,
  difficulty TEXT NOT NULL DEFAULT 'normal',
  slot TEXT,
  date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  done_date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS confidants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  arcana TEXT NOT NULL,
  colour TEXT NOT NULL DEFAULT '#e60012',
  rank INTEGER NOT NULL DEFAULT 1,
  points INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS day_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  date TEXT NOT NULL,
  slots JSONB NOT NULL,
  completed JSONB NOT NULL,
  UNIQUE (user_id, date)
);
