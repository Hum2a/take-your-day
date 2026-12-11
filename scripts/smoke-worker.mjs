// Smoke-check one origin of the Take Your Day Worker.
// Does not print AppState bodies. /api/state requires a session, so this
// script does not read or write state. Both --state modes expect 401.
//
//   node scripts/smoke-worker.mjs --base http://127.0.0.1:8787 \
//     --expect-database local-memory-stub --state read
//
// --state preserve|read  unauthenticated GET and PUT /api/state must be 401
// --allow-unresolved  DNS/TLS/connection failures exit 0 with a warning

import { argv, exit } from 'node:process'

function flag(name) {
  return argv.includes(name)
}

function option(name, fallback) {
  const index = argv.indexOf(name)
  if (index === -1 || argv[index + 1] === undefined) return fallback
  return argv[index + 1]
}

const base = option('--base', '').replace(/\/+$/, '')
const expectDatabase = option('--expect-database', 'neon')
const stateMode = option('--state', 'preserve')
const retries = Number(option('--retries', '1'))
const retryDelayMs = Number(option('--retry-delay-ms', '5000'))
const allowUnresolved = flag('--allow-unresolved')

if (!base || (stateMode !== 'preserve' && stateMode !== 'read')) {
  console.error('Usage: node scripts/smoke-worker.mjs --base <origin> [--expect-database neon] [--state preserve|read] [--retries 6] [--allow-unresolved]')
  exit(1)
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function unresolved(error) {
  const codes = new Set([
    'ENOTFOUND',
    'EAI_AGAIN',
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_SOCKET',
    'CERT_HAS_EXPIRED',
    'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
    'DEPTH_ZERO_SELF_SIGNED_CERT',
    'ERR_TLS_CERT_ALTNAME_INVALID',
  ])
  let current = error
  while (current) {
    if (typeof current.code === 'string' && codes.has(current.code)) return true
    const message = String(current.message ?? '')
    if (/ENOTFOUND|getaddrinfo|certificate|unable to verify|tls|ECONNREFUSED|ETIMEDOUT/i.test(message)) {
      return true
    }
    current = current.cause
  }
  return false
}

async function request(path, init) {
  const url = `${base}${path}`
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
      ...init,
    })
    const body = Buffer.from(await response.arrayBuffer())
    return { response, body, error: null }
  } catch (error) {
    return { response: null, body: null, error }
  }
}

function fail(message) {
  console.error(`FAIL ${message}`)
  exit(1)
}

function header(response, name) {
  return response.headers.get(name) ?? ''
}

function assertHtml(label, result) {
  if (result.error) {
    if (allowUnresolved && unresolved(result.error)) {
      console.log(`::warning::${label} on ${base} is not reachable yet (${result.error.message}). Skipping the rest of this origin.`)
      exit(0)
    }
    fail(`${label} request error: ${result.error.message}`)
  }
  const type = header(result.response, 'content-type')
  const text = result.body.toString('utf8')
  console.log(`${label} status=${result.response.status} content-type=${type} bytes=${result.body.length}`)
  if (result.response.status !== 200) fail(`${label} expected 200`)
  if (!type.toLowerCase().includes('text/html')) fail(`${label} expected text/html, got ${type}`)
  if (!text.includes('<title>Take Your Day</title>') && !text.includes('id="root"')) {
    fail(`${label} body is not the app shell`)
  }
}

async function checkHealth() {
  let last = 'no response'
  for (let attempt = 1; attempt <= retries; attempt++) {
    const result = await request('/api/health')
    if (result.error) {
      if (allowUnresolved && unresolved(result.error)) {
        console.log(`::warning::${base} is not reachable yet (${result.error.message}). Custom-domain checks skipped.`)
        exit(0)
      }
      last = result.error.message
    } else {
      const type = header(result.response, 'content-type')
      const text = result.body.toString('utf8')
      console.log(`GET /api/health attempt ${attempt} status=${result.response.status} content-type=${type}`)
      console.log(text)
      try {
        const body = JSON.parse(text)
        if (result.response.status === 200 && body.ok === true && body.database === expectDatabase) return
        last = `database=${body.database ?? 'missing'} status=${result.response.status}`
      } catch {
        last = 'body was not JSON'
      }
    }
    if (attempt < retries) {
      console.log(`Health check did not report database ${expectDatabase} (${last}). Retrying.`)
      await sleep(retryDelayMs)
    }
  }
  fail(`expected database ${expectDatabase} from ${base}/api/health (${last})`)
}

async function checkAsset(path, typePattern, extra) {
  const result = await request(path)
  if (result.error) fail(`${path} request error: ${result.error.message}`)
  const type = header(result.response, 'content-type')
  const text = result.body.toString('utf8')
  console.log(`GET ${path} status=${result.response.status} content-type=${type} bytes=${result.body.length}`)
  if (result.response.status !== 200) fail(`${path} expected 200`)
  if (!typePattern.test(type)) fail(`${path} content-type ${type} did not match ${typePattern}`)
  if (extra) extra(text)
}

async function expectUnauthorized(method) {
  const result = await request('/api/state', method === 'GET' ? undefined : {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: '{}',
  })
  if (result.error) fail(`${method} /api/state request error: ${result.error.message}`)
  const text = result.body.toString('utf8')
  console.log(`${method} /api/state status=${result.response.status}`)
  if (result.response.status !== 401) {
    console.log(text)
    fail(`${method} /api/state expected 401 without a session, got ${result.response.status}`)
  }
  let body
  try {
    body = JSON.parse(text)
  } catch {
    fail(`${method} /api/state 401 was not JSON`)
  }
  if (body.error !== 'unauthorized') fail(`${method} /api/state did not return unauthorized`)
}

async function checkState() {
  // preserve and read both mean: no cookie, no write.
  await expectUnauthorized('GET')
  await expectUnauthorized('PUT')
  console.log(`unauthenticated /api/state is 401 (state=${stateMode}, nothing written)`)
}

const htmlHeaders = { headers: { accept: 'text/html' } }

// A deleted hashed bundle must be a real 404. The SPA fallback would answer
// index.html with 200 and blank any page or service worker that still asks for it.
async function checkMissingAsset() {
  const path = '/assets/index-smoke-missing.js'
  const result = await request(path)
  if (result.error) fail(`${path} request error: ${result.error.message}`)
  const type = header(result.response, 'content-type')
  console.log(`GET ${path} status=${result.response.status} content-type=${type}`)
  if (result.response.status !== 404 || /text\/html/i.test(type)) {
    fail(`${path} expected 404 non-HTML, got ${result.response.status} ${type}`)
  }
}

console.log(`Smoke ${base} expect database=${expectDatabase} state=${stateMode}`)
await checkHealth()
assertHtml('GET /', await request('/', htmlHeaders))
assertHtml('GET /mementos', await request('/mementos', htmlHeaders))
await checkAsset('/manifest.webmanifest', /manifest\+json/i, (text) => {
  const parsed = JSON.parse(text)
  if (parsed.name !== 'Take Your Day' || parsed.display !== 'standalone') {
    fail('manifest is not the Take Your Day standalone manifest')
  }
})
await checkAsset('/sw.js', /javascript/i, (text) => {
  if (!text.includes("url.pathname.startsWith('/api/')")) {
    fail('sw.js does not skip /api/')
  }
})
await checkMissingAsset()
await checkState()
console.log(`Smoke ok ${base}`)
