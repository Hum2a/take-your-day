import { defineConfig } from '@playwright/test'

// Browser e2e smoke suite (MUD-250). It runs against the production build
// served by `wrangler dev`, which is the same shape as production: one
// Worker serving the SPA (Workers Static Assets) and the Hono API. With no
// DATABASE_URL binding the API uses its in-memory stub, so the suite needs
// no secrets and no Neon. The build also needs no P5_ASSETS_KEY: without
// it the licensed-art pull is skipped and the original UI is used.
//
// First run on a new machine: `npx playwright install chromium`.
const PORT = 8787
const BASE_URL = `http://127.0.0.1:${PORT}`

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: BASE_URL,
    // Portrait phone first: this is a portrait PWA.
    viewport: { width: 390, height: 844 },
    // Tab switches are instant under reduced motion (no wipe timers),
    // which keeps the smoke suite deterministic.
    reducedMotion: 'reduce',
    trace: 'on-first-retry',
  },
  webServer: {
    command: `npm run build && npx wrangler dev -c wrangler.worker.toml --port ${PORT} --ip 127.0.0.1`,
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
  },
})
