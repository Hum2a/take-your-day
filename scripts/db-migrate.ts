import { neon } from '@neondatabase/serverless'
import { applyMigrations, readMigrationFiles, type SqlClient } from '../server/src/migrate.ts'
import { loadEnvFile } from './load-env-file.mjs'

loadEnvFile('.env')

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl) {
  console.error('DATABASE_URL is required. Set it in the environment or in gitignored .env (see .env.example).')
  process.exit(1)
}

try {
  const files = readMigrationFiles(new URL('../server/src/db/migrations/', import.meta.url))
  await applyMigrations({
    sql: neon(databaseUrl) as unknown as SqlClient,
    files,
  })
} catch (err) {
  const message = err instanceof Error ? err.message : String(err)
  console.error(message.replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted]'))
  process.exit(1)
}
