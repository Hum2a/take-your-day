// Better Auth on the Hono Worker.
//
// The Drizzle adapter talks to Neon through the existing neon-http driver
// (getDb). That driver uses HTTP, not a TCP pool, which is what Workers
// allow across requests. Sessions, magic links, and Google OAuth stay inside
// Better Auth. This file does not hash passwords or sign its own cookies.
//
// With no DATABASE_URL the memory adapter is the stub the tests sign in
// against. Session expiry and refresh stay at the library defaults
// (7 days, refresh after 1 day). Cookies stay httpOnly, Secure on https,
// SameSite=Lax — first-party on the Worker origin, not a cross-site scheme.

import { betterAuth } from 'better-auth'
import { drizzleAdapter } from '@better-auth/drizzle-adapter'
import { memoryAdapter, type MemoryDB } from '@better-auth/memory-adapter'
import { magicLink } from 'better-auth/plugins'
import { eq } from 'drizzle-orm'
import { claimLegacyDb, emailsMatch } from './claim.ts'
import { getDb } from './db.ts'
import { authSchema, authUser } from './db/schema.ts'
import { DEFAULT_AUTH_EMAIL_FROM, sendResendEmail } from './email.ts'
import { claimLegacyMemory } from './state-store.ts'

export type AuthBindings = {
  DATABASE_URL?: string
  CORS_ORIGIN?: string
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
  RESEND_API_KEY?: string
  AUTH_EMAIL_FROM?: string
  OWNER_EMAIL?: string
  GOOGLE_CLIENT_ID?: string
  GOOGLE_CLIENT_SECRET?: string
  /** Set to `1` only for tests and local wrangler. Production must use DATABASE_URL. */
  AUTH_USE_MEMORY?: string
}

export type SessionUser = {
  id: string
  email: string
  name: string
}

/** Thrown when a configured database fails while reading the session. */
export class AuthStoreError extends Error {
  constructor() {
    super('auth store unavailable')
    this.name = 'AuthStoreError'
  }
}

const TRUSTED_ORIGINS = [
  'https://take-your-day.humza.website',
  'https://take-your-day-api.humzab.workers.dev',
  // pages.dev no longer serves the app. Kept so an old tab is not a hard error.
  'https://take-your-day.pages.dev',
  'https://*.take-your-day.pages.dev',
  'http://localhost:*',
  'http://127.0.0.1:*',
]

const memoryDb: MemoryDB = {
  user: [],
  session: [],
  account: [],
  verification: [],
}

export function resetAuthForTests(): void {
  for (const key of Object.keys(memoryDb)) {
    const rows = memoryDb[key]
    if (Array.isArray(rows)) rows.length = 0
  }
}

/** Accounts in the in-memory auth stub. Empty when the Worker has a database. */
export function listMemoryAuthUsers(): { id: string; email: string }[] {
  const rows = memoryDb.user
  if (!Array.isArray(rows)) return []
  const users: { id: string; email: string }[] = []
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const id = (row as { id?: unknown }).id
    const email = (row as { email?: unknown }).email
    if (typeof id === 'string' && id && typeof email === 'string' && email) {
      users.push({ id, email })
    }
  }
  return users
}

function trimmed(value: string | undefined): string | undefined {
  if (typeof value !== 'string') return undefined
  const next = value.trim()
  return next.length > 0 ? next : undefined
}

function databaseUrl(env: AuthBindings | undefined): string | undefined {
  return trimmed(env?.DATABASE_URL)
}

function memoryAllowed(env: AuthBindings | undefined): boolean {
  return trimmed(env?.AUTH_USE_MEMORY) === '1'
}

function authStoreReady(env: AuthBindings | undefined): boolean {
  return Boolean(databaseUrl(env) || memoryAllowed(env))
}

export function googleEnabled(env: AuthBindings | undefined): boolean {
  return Boolean(trimmed(env?.GOOGLE_CLIENT_ID) && trimmed(env?.GOOGLE_CLIENT_SECRET))
}

export function authPublicConfig(env: AuthBindings | undefined): { magicLink: boolean; google: boolean } {
  const ready = Boolean(
    trimmed(env?.BETTER_AUTH_SECRET) && trimmed(env?.RESEND_API_KEY) && authStoreReady(env),
  )
  return { magicLink: ready, google: ready && googleEnabled(env) }
}

function extraTrustedOrigins(raw: string | undefined): string[] {
  if (!raw) return []
  const origins: string[] = []
  for (const item of raw.split(',')) {
    const origin = item.trim().replace(/\/+$/, '')
    if (!origin) continue
    try {
      const url = new URL(origin)
      if (url.origin !== origin) continue
      if (url.protocol !== 'https:' && url.protocol !== 'http:') continue
      origins.push(origin)
    } catch {
      // Skip a value that is not an origin. CORS already ignores it.
    }
  }
  return origins
}

function memoryUserEmail(userId: string): string | undefined {
  const rows = memoryDb.user
  if (!Array.isArray(rows)) return undefined
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const record = row as { id?: unknown; email?: unknown }
    if (record.id === userId && typeof record.email === 'string') return record.email
  }
  return undefined
}

function fromAddress(env: AuthBindings): string {
  return trimmed(env.AUTH_EMAIL_FROM) ?? DEFAULT_AUTH_EMAIL_FROM
}

function createAuth(env: AuthBindings | undefined) {
  const secret = trimmed(env?.BETTER_AUTH_SECRET)
  if (!secret || !env) return null

  const url = databaseUrl(env)
  if (!url && !memoryAllowed(env)) return null
  const baseURL = trimmed(env.BETTER_AUTH_URL) ?? 'http://localhost:8787'
  const ownerEmail = trimmed(env.OWNER_EMAIL)
  const resendKey = trimmed(env.RESEND_API_KEY)
  const googleId = trimmed(env.GOOGLE_CLIENT_ID)
  const googleSecret = trimmed(env.GOOGLE_CLIENT_SECRET)
  const localHttp = baseURL.startsWith('http://')

  async function claimFor(userId: string, email: string | undefined): Promise<void> {
    if (!emailsMatch(email, ownerEmail)) return
    try {
      if (url) await claimLegacyDb(url, userId)
      else claimLegacyMemory(userId)
    } catch {
      // Sign-in still succeeds. The next session create tries again.
      console.error('legacy state claim failed')
    }
  }

  return betterAuth({
    secret,
    baseURL,
    basePath: '/api/auth',
    trustedOrigins: [...TRUSTED_ORIGINS, ...extraTrustedOrigins(env.CORS_ORIGIN)],
    telemetry: { enabled: false },
    // Localhost tests and wrangler dev send several links in one minute.
    // Production https keeps the library default limiter.
    rateLimit: { enabled: !localHttp },
    emailAndPassword: { enabled: false },
    session: {
      // Library defaults: expiresIn 7 days, updateAge 1 day.
    },
    advanced: {
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
    },
    database: url
      ? drizzleAdapter(getDb(url), {
          provider: 'pg',
          schema: authSchema,
          // neon-http has no interactive transaction.
          transaction: false,
        })
      : memoryAdapter(memoryDb),
    socialProviders:
      googleId && googleSecret
        ? { google: { clientId: googleId, clientSecret: googleSecret } }
        : undefined,
    databaseHooks: {
      user: {
        create: {
          after: async (user) => {
            await claimFor(user.id, user.email)
          },
        },
      },
      session: {
        create: {
          after: async (session, context) => {
            let email: string | undefined
            try {
              if (context) {
                email = (await context.context.internalAdapter.findUserById(session.userId))?.email
              }
              if (!email && url) {
                const rows = await getDb(url)
                  .select({ email: authUser.email })
                  .from(authUser)
                  .where(eq(authUser.id, session.userId))
                  .limit(1)
                email = rows[0]?.email
              }
              if (!email) email = memoryUserEmail(session.userId)
            } catch {
              console.error('legacy state claim failed')
              return
            }
            if (!email) {
              console.error('legacy state claim failed')
              return
            }
            await claimFor(session.userId, email)
          },
        },
      },
    },
    plugins: [
      magicLink({
        sendMagicLink: async ({ email, url: link }) => {
          if (!resendKey) throw new Error('RESEND_API_KEY is not configured')
          const text = `Sign in to Take Your Day. This link expires in 5 minutes.\n\n${link}\n`
          const html = `<p>Sign in to Take Your Day. This link expires in 5 minutes.</p><p><a href="${link}">Sign in</a></p>`
          await sendResendEmail({
            apiKey: resendKey,
            from: fromAddress(env),
            email: {
              to: email,
              subject: 'Sign in to Take Your Day',
              text,
              html,
            },
          })
        },
      }),
    ],
  })
}

export async function handleAuth(request: Request, env: AuthBindings | undefined): Promise<Response> {
  const auth = createAuth(env)
  if (!auth) return Response.json({ error: 'auth is not configured' }, { status: 503 })
  return auth.handler(request)
}

export async function getSessionUser(request: Request, env: AuthBindings): Promise<SessionUser | null> {
  const auth = createAuth(env)
  if (!auth) return null
  try {
    const result = await auth.api.getSession({ headers: request.headers })
    const user = result?.user
    if (!user?.id || !user.email) return null
    return { id: user.id, email: user.email, name: user.name ?? '' }
  } catch (error) {
    if (databaseUrl(env)) throw new AuthStoreError()
    throw error
  }
}
