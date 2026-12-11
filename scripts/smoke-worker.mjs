// Smoke-check one origin of the Take Your Day Worker.
// Does not print AppState bodies. A preserve round-trip writes back the
// body it just read, because PUT /api/state replaces the single user_state row.
//
//   node scripts/smoke-worker.mjs --base http://127.0.0.1:8787 \
//     --expect-database local-memory-stub --state read
//
// --state preserve  GET, and when a row exists PUT that same JSON and GET again
// --state read      GET only. 404 "no state saved yet" is a skip, not a failure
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

function stable(value) {
  if (Array.isArray(value)) return value.map(stable)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]))
  }
  return value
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

function isNoState(result) {
  if (!result.response || result.response.status !== 404) return false
  try {
    const body = JSON.parse(result.body.toString('utf8'))
    return body.error === 'no state saved yet'
  } catch {
    return false
  }
}

async function checkState() {
  if (stateMode === 'read' || stateMode === 'preserve') {
    const got = await request('/api/state')
    if (got.error) fail(`/api/state request error: ${got.error.message}`)
    console.log(`GET /api/state status=${got.response.status} bytes=${got.body.length}`)
    if (isNoState(got)) {
      console.log('WARN: GET /api/state returned 404 no state saved yet. Skipped PUT so the single user_state row is not created.')
      return
    }
    if (got.response.status !== 200) fail(`/api/state expected 200 or the no-state 404, got ${got.response.status}`)
    let original
    try {
      original = JSON.parse(got.body.toString('utf8'))
    } catch {
      fail('/api/state 200 was not JSON')
    }
    if (!original || !Array.isArray(original.tasks) || !Array.isArray(original.confidants)) {
      fail('/api/state JSON is not AppState')
    }
    if (stateMode === 'read') {
      console.log('GET /api/state returned AppState. No write.')
      return
    }
    const put = await request('/api/state', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(original),
    })
    if (put.error) fail(`PUT /api/state request error: ${put.error.message}`)
    const putText = put.body.toString('utf8')
    console.log(`PUT /api/state status=${put.response.status}`)
    if (put.response.status !== 200) {
      console.log(putText)
      fail('PUT /api/state did not return 200')
    }
    let putBody
    try {
      putBody = JSON.parse(putText)
    } catch {
      fail('PUT /api/state body was not JSON')
    }
    if (putBody.ok !== true) fail('PUT /api/state did not return ok: true')
    const again = await request('/api/state')
    if (again.error) fail(`second GET /api/state request error: ${again.error.message}`)
    console.log(`GET /api/state after PUT status=${again.response.status} bytes=${again.body.length}`)
    if (again.response.status !== 200) fail('GET after PUT was not 200')
    let next
    try {
      next = JSON.parse(again.body.toString('utf8'))
    } catch {
      fail('GET after PUT was not JSON')
    }
    if (JSON.stringify(stable(original)) !== JSON.stringify(stable(next))) {
      fail('GET after PUT did not match the body that was written back')
    }
    console.log('state round-trip matched (body not printed)')
  }
}

const htmlHeaders = { headers: { accept: 'text/html' } }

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
await checkState()
console.log(`Smoke ok ${base}`)
