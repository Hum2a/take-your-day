// Take Your Day service worker — offline app shell only.
//
// Strategy
// - Navigations (the HTML shell): network first, so a new deploy is picked up
//   on the next load. The last good shell is the offline fallback.
// - /assets/* (hashed JS/CSS): cache first, because a hashed name never changes
//   content. Only a real, non-HTML 200 is ever stored. The Worker used to
//   answer a deleted /assets/*.js with index.html (200), and v1 of this worker
//   cached that, which left installed copies on a white screen.
// - Other same-origin GETs (icons, manifest): network first, cache fallback.
// - /api/* is never intercepted. No user data is cached; state is in
//   localStorage and the account API.
//
// Bump CACHE when the caching rules change. activate deletes every other
// cache, which clears anything an earlier worker stored.
const CACHE = 'take-your-day-v3'
const LEGACY_CACHE = 'take-your-day-v1'
const PRECACHE = ['/manifest.webmanifest', '/favicon.svg', '/icons/logo.svg', '/icons/icon-192.png', '/icons/icon-512.png']

function isHeavyAsset(pathname) {
  // Official P5 art under /p5/ is large — network only, never precache or
  // runtime-cache (keeps the PWA cache small across deploys).
  return pathname.startsWith('/p5/')
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      const hadLegacy = keys.includes(LEGACY_CACHE)
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      await self.clients.claim()
      // A page that still runs the v1 shell may be blank (its bundle was gone).
      // Reload those once so they pick up the current deploy. Only when
      // upgrading from v1, so a normal later update never reloads the page.
      if (hadLegacy) {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
        await Promise.all(windows.map((client) => client.navigate(client.url).catch(() => undefined)))
      }
    })(),
  )
})

function isCacheable(response) {
  if (!response || !response.ok || response.status !== 200) return false
  const type = response.headers.get('content-type') || ''
  return !/text\/html/i.test(type)
}

function isHtml(response) {
  return /text\/html/i.test(response.headers.get('content-type') || '')
}

function put(request, response) {
  const copy = response.clone()
  caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined)
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  // Never intercept API calls: let them fail fast so the app can fall back to local mode.
  if (url.pathname.startsWith('/api/')) return
  if (url.origin !== self.location.origin) return
  if (isHeavyAsset(url.pathname)) {
    event.respondWith(fetch(request))
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && isHtml(response)) put('/', response)
          return response
        })
        .catch(() => caches.match('/').then((cached) => cached || Response.error())),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached
        return fetch(request).then((response) => {
          if (isCacheable(response)) put(request, response)
          return response
        })
      }),
    )
    return
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (isCacheable(response)) put(request, response)
        return response
      })
      .catch(() => caches.match(request).then((cached) => cached || Response.error())),
  )
})
