// Move Humza's pre-auth user_state row onto his Better Auth user id.
// The legacy id is not a session. Nobody can read that row until this runs,
// and it runs only for OWNER_EMAIL, only when that user has no row yet.
// One UPDATE is atomic on Postgres. The in-memory stub uses the same rule.

import { sql } from 'drizzle-orm'
import { getDb } from './db.ts'

/** Pre-auth placeholder. Not a Better Auth id. Do not delete this row in SQL. */
export const FIXED_USER_ID = '00000000-0000-0000-0000-000000000001'

export function emailsMatch(email: string | undefined, ownerEmail: string | undefined): boolean {
  if (!email || !ownerEmail) return false
  const left = email.trim().toLowerCase()
  const right = ownerEmail.trim().toLowerCase()
  return left.length > 0 && left === right
}

export async function claimLegacyDb(databaseUrl: string, userId: string): Promise<void> {
  if (!userId || userId === FIXED_USER_ID) return
  const db = getDb(databaseUrl)
  await db.execute(sql`
    UPDATE user_state
    SET user_id = ${userId}, updated_at = now()
    WHERE user_id = ${FIXED_USER_ID}
      AND NOT EXISTS (
        SELECT 1 FROM user_state AS existing WHERE existing.user_id = ${userId}
      )
  `)
}
