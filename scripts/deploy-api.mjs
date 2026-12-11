import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { loadEnvFile } from './load-env-file.mjs'

loadEnvFile('.env.deploy')

if (!existsSync('dist/index.html')) {
  console.error('dist/index.html is missing. Run npm run build (or npm run deploy:web) before deploy:api.')
  process.exit(1)
}

const result = spawnSync('npx', ['wrangler', 'deploy', '-c', 'wrangler.worker.toml'], {
  stdio: 'inherit',
  env: process.env,
})

if (result.error) {
  console.error(result.error.message)
  process.exit(1)
}
process.exit(result.status ?? 1)
