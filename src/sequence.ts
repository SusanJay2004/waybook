// Self-contained, offline transport. Each QR can be scanned out of order.
// The digest binds the chunks together and catches corruption; it is not encryption.
import { deflateSync, inflateSync, strToU8, strFromU8 } from 'fflate'
import { backupSchema, type Trip } from './model'
const MAX_BYTES = 512000
const CHUNK = 440
const MAX_PARTS = 120
async function digest(bytes: Uint8Array) {
  const sha = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)))
  return Array.from(sha.slice(0, 10), (x) => x.toString(16).padStart(2, '0')).join('')
}
export async function encodeTripCodes(trips: Trip[]) {
  const text = JSON.stringify(backupSchema.parse({ format: 'waybook-1', trips }))
  const bytes = strToU8(text)
  const error = '账本较大或包含自选照片，请用 JSON 文件备份与导入。'
  if (bytes.length > MAX_BYTES) throw Error(error)
  const packed = deflateSync(bytes, { level: 9 })
  if (packed.length > MAX_PARTS * CHUNK * 0.75) throw Error(error)
  const key = await digest(packed)
  const chars = btoa(String.fromCharCode(...packed))
  const n = Math.ceil(chars.length / CHUNK)
  return Array.from({ length: n }, (_, i) =>
    ['YT1', key, bytes.length, i + 1, n, chars.slice(i * CHUNK, (i + 1) * CHUNK)].join(':'),
  )
}
export class Receiver {
  private session = ''
  private parts = new Map<number, string>()
  async add(
    code: string,
  ): Promise<{ index: number; total: number; received: number; items?: Trip[] } | null> {
    const match = /^YT1:([a-f0-9]{20}):(\d{1,6}):(\d{1,3}):(\d{1,3}):([a-zA-Z0-9+/=]{1,440})$/.exec(code)
    if (!match) return null
    const [, key, len, part, total, chunk] = match
    const index = Number(part),
      count = Number(total),
      length = Number(len)
    if (index < 1 || count < index || count > MAX_PARTS || !length || length > MAX_BYTES) return null
    const session = key + ':' + len + ':' + total
    if (this.session && session !== this.session) throw Error('这是另一组传账码，请退出再扫描')
    this.session = session
    this.parts.set(index, chunk)
    const status = { index, total: count, received: this.parts.size }
    if (this.parts.size !== count) return status
    const joined = Array.from({ length: count }, (_, i) => this.parts.get(i + 1)).join('')
    const packed = Uint8Array.from(atob(joined), (c) => c.charCodeAt(0))
    if ((await digest(packed)) !== key) throw Error('二维码内容校验失败')
    const raw = inflateSync(packed, { out: new Uint8Array(length + 1) })
    if (raw.length !== length) throw Error('备份长度异常')
    const data = backupSchema.parse(JSON.parse(strFromU8(raw)))
    return { ...status, items: data.trips }
  }
}
