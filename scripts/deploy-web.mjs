import { spawnSync } from 'node:child_process'
import { loadEnvFile } from './load-env-file.mjs'

loadEnvFile('.env.deploy')

const apiUrl = process.env.VITE_API_URL?.trim().replace(/\/+$/, '')
if (!apiUrl) {
  console.error(
    'VITE_API_URL is required. Set it in the environment or in gitignored .env.deploy (see .env.deploy.example).',
  )
  process.exit(1)
}
process.env.VITE_API_URL = apiUrl

function run(command, args) {
  const result = spawnSync(command, args, { stdio: 'inherit', env: process.env })
  if (result.error) {
    console.error(result.error.message)
    return 1
  }
  return result.status ?? 1
}

const buildStatus = run('npm', ['run', 'build'])
if (buildStatus !== 0) process.exit(buildStatus)

const deployStatus = run('npx', [
  'wrangler',
  'pages',
  'deploy',
  'dist',
  '--project-name',
  'take-your-day',
  '--branch',
  'main',
])
process.exit(deployStatus)
