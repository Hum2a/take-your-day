// Attach take-your-day.humza.website to the Worker take-your-day-api.
// Called by .github/workflows/deploy.yml. A failed attach (for example the
// hostname is still on the Pages project) is a warning: this process exits 0
// and writes attached=false. It does not delete Pages or change DNS by hand.
// Do not print CLOUDFLARE_API_TOKEN.

import { appendFileSync } from 'node:fs'

const HOSTNAME = 'take-your-day.humza.website'
const ZONE_NAME = 'humza.website'
const SERVICE = 'take-your-day-api'

function output(key, value) {
  const line = `${key}=${value}`
  console.log(line)
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`)
}

function warn(message) {
  const oneLine = message.replace(/\s+/g, ' ').trim()
  console.log(`::warning::${oneLine}`)
  console.error(message)
}

function finish(attached, note) {
  output('attached', attached ? 'true' : 'false')
  output('note', note)
  process.exit(0)
}

const attach = process.env.ATTACH_DOMAIN ?? 'true'
if (attach !== 'true') {
  console.log('attach_domain is not true. Skipping Workers custom domain.')
  finish(false, 'skipped-by-input')
}

const token = process.env.CLOUDFLARE_API_TOKEN ?? ''
const accountId = process.env.CLOUDFLARE_ACCOUNT_ID ?? ''
if (!token || !accountId) {
  warn('CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID is missing. Custom domain was not attached.')
  finish(false, 'missing-credentials')
}

async function call(method, url, body) {
  let response
  try {
    response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown error'
    warn(`Cloudflare API request failed: ${message}`)
    return null
  }
  const text = await response.text()
  console.log(`${method} ${url.replaceAll(accountId, '<account>')} HTTP ${response.status}`)
  console.log(text)
  let parsed = null
  try {
    parsed = JSON.parse(text)
  } catch {
    parsed = null
  }
  return { status: response.status, text, parsed }
}

function errorText(result) {
  if (!result) return 'no response'
  if (result.parsed && Array.isArray(result.parsed.errors) && result.parsed.errors.length > 0) {
    return JSON.stringify(result.parsed.errors)
  }
  return result.text.slice(0, 2000)
}

const zone = await call(
  'GET',
  `https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(ZONE_NAME)}`,
)
if (!zone?.parsed?.success || !Array.isArray(zone.parsed.result)) {
  warn(`Zone lookup for ${ZONE_NAME} failed. Custom domain was not attached. API error: ${errorText(zone)}`)
  finish(false, 'zone-lookup-failed')
}

const match = zone.parsed.result.find((item) => item && item.name === ZONE_NAME && typeof item.id === 'string')
if (!match) {
  warn(`Zone lookup for ${ZONE_NAME} returned no zone. Custom domain was not attached. API error: ${errorText(zone)}`)
  finish(false, 'zone-not-found')
}

const attached = await call(
  'PUT',
  `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/domains`,
  {
    hostname: HOSTNAME,
    service: SERVICE,
    environment: 'production',
    enabled: true,
    zone_id: match.id,
    zone_name: ZONE_NAME,
  },
)

if (!attached?.parsed?.success) {
  warn(
    `Workers custom domain attach failed for ${HOSTNAME}. The hostname may still be bound to the Pages project. Deploy continues and https://take-your-day-api.humzab.workers.dev still serves the app. API error: ${errorText(attached)}`,
  )
  finish(false, 'attach-failed')
}

const hostname = attached.parsed.result?.hostname
if (hostname && hostname !== HOSTNAME) {
  warn(`Workers domain API succeeded but returned hostname ${hostname}. Treating attach as failed.`)
  finish(false, 'unexpected-hostname')
}

console.log(`Custom domain ${HOSTNAME} attached to ${SERVICE}.`)
finish(true, 'attached')
