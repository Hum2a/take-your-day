-- Take Your Day — per-item email reminders.
-- Apply with `npm run db:migrate` after 0004_auth.sql. Idempotent.
-- Does not DROP, DELETE, or UPDATE existing rows.
--
-- user_id is TEXT, the same Better Auth "user".id that 0004 created.
-- Item titles and due dates stay inside user_state.state. These tables
-- only store the reminder choice, the master switch, and send claims.
-- sent_reminders' primary key is the idempotency key:
-- (user_id, item_kind, item_id, reminder_kind, due_date).

CREATE TABLE IF NOT EXISTS notification_settings (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  email_enabled BOOLEAN NOT NULL DEFAULT false,
  email TEXT,
  timezone TEXT,
  morning_time TEXT NOT NULL DEFAULT '08:00',
  evening_time TEXT NOT NULL DEFAULT '20:00',
  last_test_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT notification_settings_morning_chk CHECK (morning_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  CONSTRAINT notification_settings_evening_chk CHECK (evening_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);

CREATE TABLE IF NOT EXISTS item_reminders (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  item_kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  reminder TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_kind, item_id),
  CONSTRAINT item_reminders_kind_chk CHECK (item_kind IN ('task', 'deadline')),
  CONSTRAINT item_reminders_reminder_chk CHECK (reminder IN ('off', 'morning-of', 'night-before'))
);

CREATE TABLE IF NOT EXISTS sent_reminders (
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  item_kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  reminder_kind TEXT NOT NULL,
  due_date TEXT NOT NULL,
  status TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  PRIMARY KEY (user_id, item_kind, item_id, reminder_kind, due_date),
  CONSTRAINT sent_reminders_kind_chk CHECK (item_kind IN ('task', 'deadline')),
  CONSTRAINT sent_reminders_reminder_chk CHECK (reminder_kind IN ('morning-of', 'night-before')),
  CONSTRAINT sent_reminders_status_chk CHECK (status IN ('claimed', 'sent', 'failed'))
);

CREATE INDEX IF NOT EXISTS notification_settings_email_enabled_idx
  ON notification_settings (user_id)
  WHERE email_enabled;
