import { openDB, type DBSchema } from 'idb'
import { backupSchema, type Book, type Trip } from './model'
import { sample } from './demo'

export type RecordState = { book: Book; version: number; time: number; action: string }
interface Database extends DBSchema {
  library: { key: string; value: RecordState }
  undo: { key: number; value: RecordState }
}
const db = () =>
  openDB<Database>('waybook-local-v1', 1, {
    upgrade(conn) {
      conn.createObjectStore('library')
      conn.createObjectStore('undo')
    },
  })
export const bus =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('waybook-changes')
    : null

function checked(record: RecordState) {
  backupSchema.parse({ format: 'waybook-1', trips: record.book.trips })
  return record
}
export async function load() {
  const conn = await db()
  try {
    const tx = conn.transaction('library', 'readwrite')
    let state = await tx.store.get('current')
    if (!state) {
      state = {
        version: 1,
        time: Date.now(),
        action: '初次打开',
        book: { trips: [sample()], active: 'example' },
      }
      await tx.store.put(state, 'current')
    }
    await tx.done
    return checked(state)
  } finally {
    conn.close()
  }
}
export async function save(previous: RecordState, book: Book, action: string) {
  const record = { book, version: previous.version + 1, time: Date.now(), action }
  checked(record)
  const conn = await db()
  try {
    const tx = conn.transaction(['library', 'undo'], 'readwrite')
    const store = tx.objectStore('library')
    const history = tx.objectStore('undo')
    const current = await store.get('current')
    if (!current || current.version !== previous.version)
      throw Error('另一页面已更新。请先退出编辑并刷新，以免覆盖新账。')
    if (action !== '切换旅程') {
      await history.put(current, current.version)
      const ids = await history.getAllKeys()
      for (const key of ids.slice(0, -6)) await history.delete(key)
    }
    await store.put(record, 'current')
    await tx.done
    bus?.postMessage(record.version)
    return record
  } finally {
    conn.close()
  }
}
export async function snapshots() {
  const conn = await db()
  try {
    return (await conn.getAll('undo')).reverse()
  } finally {
    conn.close()
  }
}
export function mergeBooks(book: Book, list: Trip[], copy: boolean) {
  const seen = new Set(book.trips.map((i) => i.id))
  const fresh = list.flatMap((t) => {
    if (!seen.has(t.id)) return [t]
    if (!copy) return []
    return [{ ...t, id: crypto.randomUUID(), name: t.name.slice(0, 150) + ' · 副本' }]
  })
  return { active: fresh[0]?.id ?? book.active, trips: [...fresh, ...book.trips] }
}
