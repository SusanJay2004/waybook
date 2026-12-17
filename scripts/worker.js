const prefix = 'waybook:' + self.registration.scope + ':'
const revision = '__REV__'
const name = prefix + revision
const files = __FILES__
const packs = __PACKS__

// This worker owns only versioned static assets, never the ledger or preferences.
async function olderCaches() {
  return (await caches.keys()).filter(
    (key) =>
      key !== name && key.startsWith(prefix) && /^[a-f0-9]{12,64}$/.test(key.slice(prefix.length)),
  )
}

async function verified(bytes, digest) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(hash, (n) => n.toString(16).padStart(2, '0')).join('') === digest
}

async function asset(cache, previous, [path, digest]) {
  // The CDN can briefly serve an old index with new bundles. Never activate a mixed build.
  if (previous) {
    const old = await previous.match(path).catch(() => undefined)
    if (
      old?.ok &&
      (await old
        .clone()
        .arrayBuffer()
        .then((bytes) => verified(bytes, digest))
        .catch(() => false))
    ) {
      await cache.put(path, old)
      return
    }
  }
  const reply = await fetch(path, { cache: 'reload' })
  if (!reply.ok || !(await verified(await reply.clone().arrayBuffer(), digest))) {
    throw Error('Incomplete application file ' + path)
  }
  await cache.put(path, reply)
}

async function assemble(pack, read) {
  const data = new Uint8Array(pack.entries.reduce((s, entry) => s + entry[1], 0))
  let offset = 0
  for (const [path, size] of pack.entries) {
    const reply = await read(path)
    if (!reply?.ok) return
    const bytes = await reply.arrayBuffer()
    if (bytes.byteLength !== size) return
    data.set(new Uint8Array(bytes), offset)
    offset += size
  }
  if (await verified(data.buffer, pack.digest)) return data.buffer
}

async function unpack(cache, previous, pack) {
  // A release that only changes app code should use the gallery already on the device.
  let bytes = previous && (await assemble(pack, (path) => previous.match(path)).catch(() => undefined))
  if (!bytes) {
    try {
      const reply = await fetch(pack.url, { cache: 'force-cache' })
      if (!reply.ok) throw Error('Could not fetch image pack')
      bytes = await reply.arrayBuffer()
      if (!(await verified(bytes, pack.digest))) throw Error('Incomplete image pack')
    } catch {
      bytes = await assemble(pack, (path) => fetch(path, { cache: 'reload' }))
      if (!bytes) throw Error('Incomplete gallery')
    }
  }
  let start = 0
  for (const [path, size] of pack.entries) {
    const response = new Response(bytes.slice(start, start + size), {
      headers: { 'Content-Type': 'image/webp' },
    })
    await cache.put(path, response)
    start += size
  }
}

async function install() {
  const older = await olderCaches()
  const previous = older.length ? await caches.open(older[older.length - 1]) : undefined
  const cache = await caches.open(name)
  try {
    // Limit concurrent reads on phones. Published HTML, JS, CSS, and art all have to match.
    for (let i = 0; i < files.length; i += 6) {
      await Promise.all(files.slice(i, i + 6).map((file) => asset(cache, previous, file)))
    }
    for (let i = 0; i < packs.length; i += 3) {
      await Promise.all(packs.slice(i, i + 3).map((pack) => unpack(cache, previous, pack)))
    }
  } catch (error) {
    await caches.delete(name)
    throw error
  }
}

self.addEventListener('install', (e) => e.waitUntil(install()))
self.addEventListener('message', (e) => {
  // The original 1.0/1.1 update button uses this same handshake.
  if (e.data === 'upgrade') e.waitUntil(self.skipWaiting())
  if (e.data === 'waybook:version') e.source?.postMessage({ type: 'waybook:version', revision })
})

async function activate() {
  const cache = await caches.open(name)
  for (const key of await olderCaches()) {
    // An editing tab may still lazy-load the previous QR or export modules.
    // Retain those hashed chunks for one release, without keeping duplicate galleries.
    const old = await caches.open(key)
    for (const request of await old.keys()) {
      const path = request.url.slice(self.registration.scope.length)
      if (!/^assets\/(?!index-)[^/]+\.js$/.test(path) || (await cache.match(request))) continue
      const response = await old.match(request)
      if (!response || response.headers.has('X-Waybook-Previous')) continue
      const copy = new Response(await response.arrayBuffer(), {
        headers: { 'Content-Type': 'text/javascript', 'X-Waybook-Previous': '1' },
      })
      await cache.put(request, copy)
    }
    await caches.delete(key)
  }
}
self.addEventListener('activate', (e) =>
  e.waitUntil(
    activate()
      .catch(() => {
        // Cleanup is best effort. A storage error here must not prevent takeover.
      })
      .then(() => self.clients.claim()),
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
