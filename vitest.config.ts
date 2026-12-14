import { configDefaults, defineConfig } from 'vitest/config'

// Unit tests only. The Playwright browser suite lives in e2e/ and runs via
// `npm run test:e2e`; without this exclusion Vitest's default include
// pattern would try to run e2e/*.spec.ts as unit tests.
export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
})
