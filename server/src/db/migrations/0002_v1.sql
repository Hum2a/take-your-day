-- Take Your Day — v1 schema changes (Neon Postgres).
-- Apply AFTER 0001_init.sql, in the Neon SQL console, or via
-- `npm run db:push` once DATABASE_URL is set. NOT applied anywhere by
-- the agent that wrote it — there is no live database in this checkout.
-- The AppState JSON in `user_state` already carries the v1 entities
-- (deadlines, targets, targetSteps, downtime, floorPaid), so this
-- migration only extends the mirrored queryable tables.
-- New in v1: weather on day_logs, free actions / setting / recurrence /
-- fused tasks on tasks, memories + stat gates on confidants, and the
-- deadlines / targets / target_steps / downtime tables.

ALTER TABLE day_logs ADD COLUMN IF NOT EXISTS weather TEXT;

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS free_action INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS setting TEXT,
  ADD COLUMN IF NOT EXISTS recurring TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS target_id UUID,
  ADD COLUMN IF NOT EXISTS fused_from JSONB;

ALTER TABLE confidants
  ADD COLUMN IF NOT EXISTS memories JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS gates JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS last_seen_date TEXT;

CREATE TABLE IF NOT EXISTS deadlines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  reward_stat TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  cleared_date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS target_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id UUID NOT NULL,
  title TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS downtime (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  kind TEXT NOT NULL,
  stat TEXT NOT NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_date TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
