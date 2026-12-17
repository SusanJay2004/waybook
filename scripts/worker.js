const prefix = 'waybook:' + self.registration.scope + ':'
const name = prefix + '__REV__'
const files = __FILES__
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(name)
      await cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })))
    })(),
  ),
)
self.addEventListener('message', (e) => {
  if (e.data === 'upgrade') self.skipWaiting()
})
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(prefix) && k !== name) await caches.delete(k)
      await self.clients.claim()
    })(),
  ),
)
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return
  e.respondWith(
    (async () => {
      const cache = await caches.open(name)
      const key = e.request.mode === 'navigate' ? './index.html' : e.request
      const hit = await cache.match(key, { ignoreSearch: true })
      if (hit) return hit
      return fetch(e.request)
    })(),
  )
})
