-- Take Your Day — later-tier schema changes (Neon Postgres).
-- Apply AFTER 0002_v1.sql, in the Neon SQL console, or via
-- `npm run db:push` once DATABASE_URL is set. NOT applied anywhere by
-- the agent that wrote it — there is no live database in this checkout,
-- and Grok's open PR #1 owns the Neon wiring; apply 0003 after 0001
-- and 0002 when that wiring lands.
-- The AppState JSON in `user_state` already carries the later-tier
-- entities (jobs, yen, events, locations, seasonsCompleted), so this
-- migration only extends the mirrored queryable tables.
-- New in the later tier: job_id / yen / location on tasks; the jobs,
-- events and locations tables. Seasons/New Game+ live in the JSON
-- state only (seasonsCompleted, lastSeasonStart) — no table needed.

ALTER TABLE tasks
  ADD COLUMN IF NOT EXISTS job_id UUID,
  ADD COLUMN IF NOT EXISTS yen INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS location TEXT;

CREATE TABLE IF NOT EXISTS jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  workplace TEXT NOT NULL DEFAULT '',
  yen_per_shift INTEGER NOT NULL DEFAULT 0,
  stats JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  date TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT '📍',
  blurb TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
