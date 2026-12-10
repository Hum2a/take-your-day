import { readdirSync, readFileSync } from 'node:fs'

export interface SqlClient {
  query(text: string, params?: readonly unknown[]): Promise<Record<string, unknown>[]>
  transaction(queries: readonly Promise<unknown>[]): Promise<unknown>
}

export interface MigrationFile {
  name: string
  sql: string
}

const MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS schema_migrations (
  filename TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
)`

/** Drop full-line SQL comments, then split on semicolons. */
export function splitSql(source: string): string[] {
  return source
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean)
}

export function readMigrationFiles(directory: URL): MigrationFile[] {
  return readdirSync(directory)
    .filter((name) => name.endsWith('.sql'))
    .sort()
    .map((name) => ({
      name,
      sql: readFileSync(new URL(name, directory), 'utf8'),
    }))
}

/**
 * Apply migration files in order. Files already stored in schema_migrations
 * are skipped. Each new file and its schema_migrations insert run in one
 * Neon HTTP transaction. Does not receive or log the connection string.
 */
export async function applyMigrations(options: {
  sql: SqlClient
  files: readonly MigrationFile[]
  log?: (message: string) => void
}): Promise<void> {
  const log = options.log ?? ((message) => console.log(message))
  const { sql } = options
  const files = [...options.files].sort((a, b) => a.name.localeCompare(b.name))

  await sql.query(MIGRATIONS_TABLE)
  const rows = await sql.query('SELECT filename FROM schema_migrations')
  const applied = new Set(rows.map((row) => String(row.filename)))

  for (const file of files) {
    if (applied.has(file.name)) {
      log(`skipped ${file.name}`)
      continue
    }
    const statements = splitSql(file.sql)
    await sql.transaction([
      ...statements.map((statement) => sql.query(statement)),
      sql.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [file.name]),
    ])
    log(`applied ${file.name}`)
  }
}
