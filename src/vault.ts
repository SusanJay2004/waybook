import { gzipSync, gunzipSync } from 'fflate'
import { backupSchema, type Trip } from './model'

const host = 'https://waybook-vault.netlify.app/api/v1/vault'
const revisionHeader = 'X-Waybook-Revision'
const limit = 4 * 1024 * 1024
const expandedLimit = 32 * 1024 * 1024
const utf8 = new TextEncoder()
const context = utf8.encode('Waybook / private sync / v1')
const magic = [87, 66, 1]
const tooLarge = '账本超过同步容量，请先导出备份，再减少自选照片。本机记录仍然保留。'

export class SyncError extends Error {}
export class RevisionChanged extends SyncError {
  constructor() {
    super('另一台设备刚更新了账本，请重新同步。')
  }
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
}

export function newCode() {
  return 'wb1.' + encode(crypto.getRandomValues(new Uint8Array(32)))
}

export function parseCode(raw: string) {
  const code = raw.trim()
  const invalid = '同步码格式不正确，请从已连接的设备完整复制。'
  if (!/^wb1\.[A-Za-z0-9_-]{43}$/.test(code)) throw new SyncError(invalid)
  const bytes = Uint8Array.from(
    atob(code.slice(4).replaceAll('-', '+').replaceAll('_', '/') + '='),
    (c) => c.charCodeAt(0),
  )
  if ('wb1.' + encode(bytes) !== code) throw new SyncError(invalid)
  return bytes
}

// The capability grants access to one opaque object. The separate encryption
// key and the pairing code never appear in HTTP requests or shared links.
export async function derive(code: string) {
  if (!globalThis.crypto?.subtle) throw new SyncError('请在支持安全加密的浏览器中通过 HTTPS 打开沿途。')
  const master = await crypto.subtle.importKey('raw', parseCode(code), 'HKDF', false, [
    'deriveBits',
    'deriveKey',
  ])
  const params = (purpose: string) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: context,
    info: utf8.encode(purpose),
  })
  const key = await crypto.subtle.deriveKey(
    params('ledger'),
    master,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
  const token = encode(new Uint8Array(await crypto.subtle.deriveBits(params('access'), master, 256)))
  return { key, token }
}

export function personal(trips: Trip[]) {
  return backupSchema.parse({ format: 'waybook-1', trips: trips.filter((t) => !t.demo) }).trips
}
export async function seal(key: CryptoKey, trips: Trip[]) {
  const plain = utf8.encode(JSON.stringify({ format: 'waybook-1', trips: personal(trips) }))
  if (plain.length > expandedLimit) throw new SyncError(tooLarge)
  const compressed = gzipSync(plain, { level: 4, mtime: 0 })
  if (compressed.length + 31 > limit) throw new SyncError(tooLarge)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: context },
    key,
    compressed.slice(),
  )
  const data = new Uint8Array(15 + encrypted.byteLength)
  data.set(magic)
  data.set(iv, 3)
  data.set(new Uint8Array(encrypted), 15)
  return data.buffer
}

export async function unseal(key: CryptoKey, data: ArrayBuffer) {
  try {
    const bytes = new Uint8Array(data)
    if (bytes.length < 32 || bytes.length > limit || !magic.every((v, i) => bytes[i] === v))
      throw Error()
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.subarray(3, 15), additionalData: context },
      key,
      bytes.subarray(15),
    )
    const size = new DataView(plain).getUint32(plain.byteLength - 4, true)
    if (size > expandedLimit || size === 0) throw Error()
    const decoded = gunzipSync(new Uint8Array(plain), { out: new Uint8Array(size) })
    const parsed = backupSchema.parse(
      JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decoded)),
    )
    if (parsed.trips.some((t) => t.demo)) throw Error()
    return parsed.trips
  } catch {
    throw new SyncError('云端数据未通过解密或格式校验。已暂停合并，本机账本未变。')
  }
}

export type Snapshot = { revision: string; data: ArrayBuffer }
export async function exchange(
  token: string,
  method: 'GET' | 'PUT' | 'DELETE',
  revision?: string,
  body?: ArrayBuffer,
) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new SyncError('当前离线，恢复联网后会自动重试。')
  const headers = new Headers({ Authorization: 'Bearer ' + token })
  if (revision) headers.set(revisionHeader, revision)
  if (body) headers.set('Content-Type', 'application/octet-stream')
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 30000)
  try {
    const reply = await fetch(host, {
      method,
      headers,
      body,
      signal: abort.signal,
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
    })
    if (reply.status === 409) throw new RevisionChanged()
    if (reply.status === 404) throw new SyncError('没有找到对应的云端账本。请核对同步码。')
    if (reply.status === 410)
      throw new SyncError('此云端账本已删除，本机记录仍在。请断开连接后重新创建。')
    if (reply.status === 413) throw new SyncError(tooLarge)
    if (reply.status === 429) throw new SyncError('同步过于频繁，请稍后重试。')
    if (
      (method === 'GET' && reply.status === 204 && revision) ||
      (method === 'DELETE' && reply.status === 204)
    )
      return null
    const tag = reply.headers.get(revisionHeader)
    if (!tag || reply.status !== (method === 'PUT' ? 204 : 200)) throw Error()
    if (Number(reply.headers.get('Content-Length')) > limit) throw new SyncError(tooLarge)
    return { revision: tag, data: body ?? (await reply.arrayBuffer()) }
  } catch (err) {
    if (err instanceof SyncError) throw err
    throw new SyncError('暂时连不上同步服务，本机账本仍可使用。请稍后重试。')
  } finally {
    clearTimeout(timer)
  }
}
