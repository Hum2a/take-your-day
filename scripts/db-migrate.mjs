import { readdirSync, readFileSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'
import { loadEnvFile } from './load-env-file.mjs'

loadEnvFile('.env')

const databaseUrl = process.env.DATABASE_URL?.trim()
if (!databaseUrl) {
  console.error('DATABASE_URL is required. Set it in the environment or in gitignored .env (see .env.example).')
  process.exit(1)
}

const migrationsDir = new URL('../server/src/db/migrations/', import.meta.url)
const files = readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort()

const sql = neon(databaseUrl)
for (const file of files) {
  const source = readFileSync(new URL(file, migrationsDir), 'utf8')
  const statements = source
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean)
  for (const statement of statements) {
    await sql.query(statement)
  }
  console.log(`Applied ${statements.length} statements from server/src/db/migrations/${file}`)
}
