import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'

// The CORS allowlist is not authentication. A distinct, high-entropy bearer
// capability authorizes access to exactly one object. Never log it or the body.
const allowed = process.env.WAYBOOK_ORIGIN || 'https://susanjay2004.github.io'
const maxBytes = 4 * 1024 * 1024
const tag = (etag) => Buffer.from(etag).toString('base64url')
const removed = 'deleted-v1'

export const config = {
  path: ['/api/v1/vault', '/api/v1/status'],
  rateLimit: { windowSize: 60, windowLimit: 60, aggregateBy: ['ip', 'domain'] },
}

export default async function handler(request) {
  const headers = {
    'Cache-Control': 'private, no-store, max-age=0',
    'Netlify-CDN-Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Waybook-Revision',
    'Access-Control-Expose-Headers': 'X-Waybook-Revision',
    'Access-Control-Max-Age': '3600',
    Vary: 'Origin',
  }
  const reply = (status, body = null, revision) => {
    if (revision) headers['X-Waybook-Revision'] = tag(revision)
    if (body) headers['Content-Type'] = 'application/octet-stream'
    return new Response(body, { status, headers })
  }
  const origin = request.headers.get('Origin')
  if (origin && origin !== allowed) return reply(403)
  const method = request.method
  if (method === 'OPTIONS') return reply(204)
  if (new URL(request.url).pathname === '/api/v1/status') {
    if (method !== 'GET') return reply(405)
    return Response.json({ service: 'waybook-sync', protocol: 1 }, { headers })
  }
  if (!['GET', 'PUT', 'DELETE'].includes(method)) return reply(405)
  const auth = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get('Authorization') || '')
  if (!auth) return reply(401)
  const key = createHash('sha256').update('waybook/v1/').update(auth[1]).digest('hex')
  const expected = request.headers.get('X-Waybook-Revision')
  if (expected && !/^[a-zA-Z0-9_-]{1,240}$/.test(expected)) return reply(400)
  try {
    const store = getStore({ name: 'waybook-v1', consistency: 'strong' })
    if (method === 'GET') {
      const item = await store.getWithMetadata(key, { type: 'arrayBuffer' })
      if (!item) return reply(404)
      if (item.metadata?.state === removed) return reply(410)
      if (expected === tag(item.etag)) return reply(204, null, item.etag)
      return reply(200, item.data, item.etag)
    }
    if (!expected || (method === 'DELETE' && expected === 'new')) return reply(428)
    let payload
    if (method === 'PUT') {
      if (request.headers.get('content-type') !== 'application/octet-stream') return reply(415)
      if (Number(request.headers.get('Content-Length')) > maxBytes) return reply(413)
      payload = new Uint8Array(await request.arrayBuffer())
      if (payload.length > maxBytes) return reply(413)
      // WB, protocol 1, 96-bit nonce, ciphertext and authentication tag.
      if (payload.length < 32 || payload[0] !== 87 || payload[1] !== 66 || payload[2] !== 1)
        return reply(400)
    }
    const etag = Buffer.from(expected, 'base64url').toString()
    if (expected !== 'new' && (!/^["A-Za-z0-9_+=./:-]{8,180}$/.test(etag) || tag(etag) !== expected))
      return reply(400)
    const condition = expected === 'new' ? { onlyIfNew: true } : { onlyIfMatch: etag }
    // Replace data with an empty tombstone atomically. A sleeping device must
    // not be able to recreate a deleted vault from its stale snapshot.
    const result = await store.set(key, payload?.buffer ?? removed, {
      ...condition,
      metadata: { state: method === 'DELETE' ? removed : 'live' },
    })
    if (!result.modified) return reply(409)
    return reply(204, null, method === 'DELETE' ? undefined : result.etag)
  } catch {
    return reply(503)
  }
}
