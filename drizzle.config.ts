import { defineConfig } from 'drizzle-kit'

// Drizzle Kit config — needs DATABASE_URL to run (`npm run db:push` /
// `npm run db:generate`). No credentials are committed; see .env.example.
// With no DATABASE_URL set, these commands will fail — that is expected
// until a Neon database is created (see README.md).
export default defineConfig({
  dialect: 'postgresql',
  schema: './server/src/db/schema.ts',
  out: './server/src/db/migrations',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
})
