import { spawnSync } from 'node:child_process'
import { loadEnvFile } from './load-env-file.mjs'

loadEnvFile('.env.deploy')

const result = spawnSync('npx', ['wrangler', 'deploy', '-c', 'wrangler.worker.toml'], {
  stdio: 'inherit',
  env: process.env,
})

if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}
process.exit(result.status ?? 1)
