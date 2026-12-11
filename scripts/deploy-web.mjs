import { spawnSync } from 'node:child_process'
import { loadEnvFile } from './load-env-file.mjs'

// Builds the SPA. The Worker deploy uploads dist/. This does not deploy Pages.
loadEnvFile('.env.deploy')

const raw = process.env.VITE_API_URL
const apiUrl = typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : ''
if (apiUrl) {
  process.env.VITE_API_URL = apiUrl
} else {
  // Unset: the production bundle calls same-origin /api.
  delete process.env.VITE_API_URL
}

const result = spawnSync('npm', ['run', 'build'], { stdio: 'inherit', env: process.env })
if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}
process.exit(result.status ?? 1)
