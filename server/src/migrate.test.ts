import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyMigrations, splitSql, type MigrationFile, type SqlClient } from './migrate.ts'

function migration(name: string, sql: string): MigrationFile {
  return { name, sql }
}

function fakeDb(already: string[]) {
  const recorded = new Set(already)
  const direct: string[] = []
  const batches: string[][] = []
  const pending = new Map<Promise<unknown>, string>()

  const sql: SqlClient = {
    query(text, params) {
      const label = params?.length ? `${text} :: ${params.join(',')}` : text
      const promise = Promise.resolve().then(() => {
        if (text.startsWith('SELECT filename FROM schema_migrations')) {
          return [...recorded].map((filename) => ({ filename }))
        }
        return []
      })
      pending.set(promise, label)
      direct.push(label)
      return promise
    },
    async transaction(queries) {
      const labels = queries.map((query) => pending.get(query) ?? '')
      for (const label of labels) {
        const match = label.match(/VALUES \(\$1\) :: (.+)$/)
        if (match?.[1]) recorded.add(match[1])
      }
      batches.push(labels)
      return []
    },
  }

  return { sql, direct, batches, recorded }
}

describe('applyMigrations', () => {
  const files = [
    migration('0001_init.sql', 'CREATE TABLE IF NOT EXISTS user_state (id INT);'),
    migration('0002_v1.sql', 'ALTER TABLE tasks ADD COLUMN IF NOT EXISTS setting TEXT;'),
  ]

  it('skips files already recorded and applies the rest in one transaction each', async () => {
    const db = fakeDb(['0001_init.sql'])
    const lines: string[] = []
    await applyMigrations({ sql: db.sql, files, log: (message) => lines.push(message) })

    expect(lines).toEqual(['skipped 0001_init.sql', 'applied 0002_v1.sql'])
    expect(db.batches).toHaveLength(1)
    expect(db.batches[0]?.join('\n')).toContain('ADD COLUMN IF NOT EXISTS setting')
    expect(db.batches[0]?.join('\n')).toContain('INSERT INTO schema_migrations (filename) VALUES ($1) :: 0002_v1.sql')
    expect(db.batches[0]?.join('\n')).not.toContain('user_state')
    expect(db.direct.some((query) => query.includes('CREATE TABLE IF NOT EXISTS schema_migrations'))).toBe(true)
    expect(db.recorded.has('0002_v1.sql')).toBe(true)
  })

  it('records 0001 on a database where that file was applied before tracking existed', async () => {
    const db = fakeDb([])
    const lines: string[] = []
    await applyMigrations({
      sql: db.sql,
      files: [files[0]!],
      log: (message) => lines.push(message),
    })

    expect(lines).toEqual(['applied 0001_init.sql'])
    expect(db.batches).toHaveLength(1)
    expect(db.batches[0]?.some((query) => query.includes('CREATE TABLE IF NOT EXISTS user_state'))).toBe(true)
    expect(db.batches[0]?.some((query) => query.endsWith(':: 0001_init.sql'))).toBe(true)
  })

  it('skips every file on a second run', async () => {
    const db = fakeDb(['0001_init.sql', '0002_v1.sql'])
    const lines: string[] = []
    await applyMigrations({ sql: db.sql, files, log: (message) => lines.push(message) })
    expect(lines).toEqual(['skipped 0001_init.sql', 'skipped 0002_v1.sql'])
    expect(db.batches).toEqual([])
  })
})

function migrationSource(name: string): string {
  return readFileSync(new URL(`./db/migrations/${name}`, import.meta.url), 'utf8')
}

describe('migration files', () => {
  const ordered = ['0001_init.sql', '0002_v1.sql', '0003_later.sql', '0004_auth.sql', '0005_reminders.sql']

  it('keeps 0002, 0003, and 0004 idempotent', () => {
    for (const name of ['0002_v1.sql', '0003_later.sql', '0004_auth.sql']) {
      const statements = splitSql(migrationSource(name))
      expect(statements.length).toBeGreaterThan(0)
      for (const statement of statements) {
        expect(statement).toMatch(/IF NOT EXISTS/i)
        expect(statement).not.toMatch(/\bDROP\b/i)
      }
    }
  })

  it('runs 0005 after 0004 has created the user table', () => {
    expect([...ordered].sort()).toEqual(ordered)
    const auth = migrationSource('0004_auth.sql')
    const reminders = migrationSource('0005_reminders.sql')
    expect(auth).toMatch(/CREATE TABLE IF NOT EXISTS "user"/)
    expect(reminders).toMatch(/REFERENCES "user"\(id\)/)
    expect(ordered.indexOf('0004_auth.sql')).toBeLessThan(ordered.indexOf('0005_reminders.sql'))
    const statements = splitSql(reminders)
    expect(statements.length).toBeGreaterThan(0)
    for (const statement of statements) {
      expect(statement).toMatch(/IF NOT EXISTS/i)
      expect(statement).not.toMatch(/\bDROP\b/i)
    }
    expect(reminders).toMatch(/notification_settings_morning_chk/)
    expect(reminders).toMatch(/notification_settings_evening_chk/)
    expect(reminders).toMatch(/\^\(\[01\]\[0-9\]\|2\[0-3\]\):\[0-5\]\[0-9\]\$/)
  })
})
