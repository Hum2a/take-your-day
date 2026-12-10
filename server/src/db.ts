// Neon connection helper for the Hono API.
//   const db = getDb(c.env.DATABASE_URL)
// Pass the Worker binding. Do not read process.env here.
// Cloudflare Workers use the Neon HTTP driver (@neondatabase/serverless),
// not a long-lived TCP pool. Importing this module does not open a
// connection; getDb() connects only when the API calls it. With no
// DATABASE_URL binding, server/src/index.ts keeps the in-memory stub.
import { drizzle } from 'drizzle-orm/neon-http'
import { neon } from '@neondatabase/serverless'
import * as schema from './db/schema.ts'

export function getDb(databaseUrl: string) {
  const sql = neon(databaseUrl)
  return drizzle(sql, { schema })
}

export type Db = ReturnType<typeof getDb>
