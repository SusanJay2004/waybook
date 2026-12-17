const prefix = 'waybook:' + self.registration.scope + ':'
const name = prefix + '__REV__'
const files = __FILES__
const packs = __PACKS__

async function unpack(cache, pack) {
  let bytes
  try {
    const reply = await fetch(pack.url, { cache: 'force-cache' })
    if (!reply.ok) throw Error('Could not fetch image pack')
    bytes = await reply.arrayBuffer()
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const hex = Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join('')
    if (hex !== pack.digest) throw Error('Incomplete image pack')
  } catch {
    // An older mirror or a network filter may not serve .bin files.
    const requests = pack.entries.map(([path]) => new Request(path, { cache: 'reload' }))
    await cache.addAll(requests)
    return
  }
  let start = 0
  for (const [path, size] of pack.entries) {
    const response = new Response(bytes.slice(start, start + size), {
      headers: { 'Content-Type': 'image/webp' },
    })
    await cache.put(new URL(path, self.registration.scope).href, response)
    start += size
  }
}

async function install() {
  const cache = await caches.open(name)
  try {
    await cache.addAll(files.map((f) => new Request(f, { cache: 'reload' })))
    for (let i = 0; i < packs.length; i += 3) {
      await Promise.all(packs.slice(i, i + 3).map((pack) => unpack(cache, pack)))
    }
  } catch (error) {
    // Leave the previous active worker and all local records intact.
    await caches.delete(name)
    throw error
  }
}
self.addEventListener('install', (e) => e.waitUntil(install()))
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
