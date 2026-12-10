// Neon connection helper for the Hono API.
// Usage (once DATABASE_URL exists — see README.md):
//   import { getDb } from './db'
//   const db = getDb(c.env.DATABASE_URL)
// In a Cloudflare Worker, use the Neon HTTP driver (@neondatabase/serverless)
// — never a long-lived TCP pool. This file is imported lazily by the API
// only when DATABASE_URL is set; the in-memory stub in server/src/index.ts
// is used until then, so importing this file must not break a deploy
// without a database.
import { drizzle } from 'drizzle-orm/neon-http'
import { neon } from '@neondatabase/serverless'
import * as schema from './db/schema.ts'

export function getDb(databaseUrl: string) {
  const sql = neon(databaseUrl)
  return drizzle(sql, { schema })
}

export type Db = ReturnType<typeof getDb>
