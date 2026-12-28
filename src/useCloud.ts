import { useEffect, useRef, useState, type RefObject } from 'react'
import { backupSchema, type Book, type Trip } from './model'
import { bus, changeLink, load, readLink, save, type Connection, type RecordState } from './store'
import {
  derive,
  exchange,
  newCode,
  personal,
  RevisionChanged,
  seal,
  SyncError,
  unseal,
  type Snapshot,
} from './vault'
import { equal, reconcile, type Choice, type Conflict } from './reconcile'

type Review = { revision: string; version: number; items: Conflict[] }
type Intent = 'create' | 'join' | 'manual' | 'auto' | 'disconnect' | 'erase'
const waitForIdle = '已有新的本机操作，稍后将自动重试。'
class Deferred extends SyncError {}
const updated = '其他页面已更改同步设置，请核对后重试。'
const emptyLink = (code: string): Connection => ({ code, version: 0, at: 0 })

function withLocalItems(book: Book, incoming: Trip[]): Book {
  const demos = book.trips.filter((t) => t.demo)
  const trips = [...incoming, ...demos]
  const active =
    incoming.find((t) => t.id === book.active) ??
    incoming[0] ??
    demos.find((t) => t.id === book.active) ??
    demos[0]
  if (!backupSchema.safeParse({ format: 'waybook-1', trips }).success)
    throw new SyncError('合并后的账本超出上限或编号重复，请先备份并检查旅程。')
  return { trips, active: active?.id ?? '' }
}

export function useCloud(
  record: RefObject<RecordState>,
  busy: RefObject<boolean>,
  paused: boolean,
  receive: (s: RecordState) => void,
) {
  const [link, setLink] = useState<Connection>()
  const [ready, setReady] = useState(false)
  const [running, setRunning] = useState(false)
  const [problem, setProblem] = useState('')
  const [review, setReview] = useState<Review>()
  const lock = useRef(false)
  const lastCheck = useRef(0)
  const screen = useRef({ paused, receive })
  screen.current = { paused, receive }
  const version = record.current.version
  const connected = !!link
  const runRef = useRef<() => void>(() => {})

  useEffect(() => {
    let alive = true
    async function refresh(event?: MessageEvent) {
      if (event && event.data !== 'connection') return
      try {
        const current = await readLink()
        if (alive) {
          setLink(current)
          setReview(undefined)
          setProblem('')
          setReady(true)
        }
      } catch {
        if (alive) setProblem('暂时无法读取本机同步设置，请关闭其他页面后重试。')
      }
    }
    void refresh()
    bus?.addEventListener('message', refresh)
    return () => {
      alive = false
      bus?.removeEventListener('message', refresh)
    }
  }, [])

  async function run(intent: Intent, raw = '', choices?: Map<string, Choice>) {
    if (lock.current || !ready) return false
    const auto = intent === 'auto'
    if (auto && (screen.current.paused || document.hidden || !link || review || !navigator.onLine))
      return false
    lock.current = true
    setRunning(true)
    setProblem('')
    const perform = async () => {
      let current = await readLink()
      if (current?.code !== link?.code) {
        setLink(current)
        throw new SyncError(updated)
      }
      const persist = async (after?: Connection) => {
        await changeLink({ before: current, after })
        current = after
        setLink(after)
      }
      if (intent === 'disconnect') {
        await persist()
        setReview(undefined)
        return
      }
      if (intent === 'erase') {
        if (!current?.snapshot || current.snapshot.revision !== link?.snapshot?.revision)
          throw new SyncError(updated)
        const { token } = await derive(current.code)
        await exchange(token, 'DELETE', current.snapshot.revision)
        await persist()
        setReview(undefined)
        return
      }
      if (intent === 'create' && !current) {
        if (!navigator.onLine) throw new SyncError('请联网后创建云端账本。')
        // Retain the only copy of the secret even if a PUT succeeds just as the app closes.
        await persist({ ...emptyLink(newCode()), creating: true })
      }
      const code = current?.code ?? raw.trim()
      const keys = await derive(code)
      const ensureIdle = async (before: RecordState) => {
        if (
          screen.current.paused ||
          busy.current ||
          document.hidden ||
          record.current.version !== before.version ||
          (await load()).version !== before.version ||
          busy.current ||
          screen.current.paused
        )
          throw new Deferred(waitForIdle)
      }
      if (current?.creating) {
        const before = record.current
        const data = await seal(keys.key, before.book.trips)
        await ensureIdle(before)
        try {
          const snapshot = await exchange(keys.token, 'PUT', 'new', data)
          if (!snapshot) throw new SyncError('云端未返回版本，请重试。')
          await persist({ code, snapshot, at: Date.now(), version: before.version })
          setReview(undefined)
          return
        } catch (err) {
          if (!(err instanceof RevisionChanged)) throw err
          // A previously interrupted creation may already be present.
        }
      }

      for (let attempt = 0; attempt < 2; attempt++) {
        const previous: Snapshot | undefined = current?.snapshot
        const fresh = await exchange(keys.token, 'GET', previous?.revision)
        // No edits on either side. Leave the encrypted baseline in IndexedDB
        // untouched instead of decompressing and re-saving it every two minutes.
        if (!fresh && current?.snapshot && current.version === record.current.version) {
          setLink({ ...current, at: Date.now() })
          setReview(undefined)
          return
        }
        const base = previous ? await unseal(keys.key, previous.data) : []
        const snapshot = fresh ?? previous
        if (!snapshot) throw new SyncError('未收到云端账本，请稍后重试。')
        const remote = fresh ? await unseal(keys.key, fresh.data) : base
        let before = record.current
        await ensureIdle(before)
        const local = personal(before.book.trips)
        const valid =
          choices && review?.revision === snapshot.revision && review?.version === before.version
        const { trips, conflicts } = reconcile(base, local, remote, valid ? choices : undefined)
        if (conflicts.length) {
          if (!current || current.creating) await persist(emptyLink(code))
          setReview({ items: conflicts, revision: snapshot.revision, version: before.version })
          if (choices && !valid) throw new SyncError('账本已有新变化，请重新确认。')
          return
        }
        setReview(undefined)
        const pulling = !equal(trips, local)
        const pushing = !equal(trips, remote)
        const merged = withLocalItems(before.book, trips)
        const body = pushing ? await seal(keys.key, trips) : undefined
        // Pull first. Even if a concurrent upload wins, this device now has
        // a consistent merge base. Another pass can rebase unsent changes.
        if (pulling) {
          await ensureIdle(before)
          const after: Connection = {
            code,
            snapshot,
            at: pushing ? (current?.at ?? 0) : Date.now(),
            version: pushing ? 0 : before.version + 1,
          }
          busy.current = true
          try {
            before = await save(before, merged, '合并云端账本', { before: current, after })
            current = after
            setLink(after)
            screen.current.receive(before)
          } finally {
            busy.current = false
          }
        }
        if (body) {
          await ensureIdle(before)
          try {
            const saved = await exchange(keys.token, 'PUT', snapshot.revision, body)
            if (!saved) throw new SyncError('云端未确认保存，请重新同步。')
            await persist({ code, snapshot: saved, version: before.version, at: Date.now() })
          } catch (err) {
            if (err instanceof RevisionChanged && !attempt) continue
            throw err
          }
        } else if (!pulling) {
          await persist({ code, snapshot, version: before.version, at: Date.now() })
        }
        return
      }
    }
    try {
      if (navigator.locks) await navigator.locks.request('waybook-sync-v1', perform)
      else await perform()
      lastCheck.current = Date.now()
      return true
    } catch (err) {
      if (auto && err instanceof Deferred) return false
      setProblem(
        err instanceof SyncError ? err.message : '未完成同步，请检查本机空间和网络。可以先导出备份。',
      )
      return false
    } finally {
      lock.current = false
      setRunning(false)
    }
  }
  runRef.current = () => {
    void run('auto')
  }
  const dirty = !!link && link.version !== version
  useEffect(() => {
    if (!connected || paused || review) return
    const check = () => runRef.current()
    const wake = () => {
      if (!document.hidden && (dirty || Date.now() - lastCheck.current > 3000)) check()
    }
    // Let edits, undo and an in-progress program update finish first.
    const timer = window.setTimeout(wake, dirty ? 850 : 1200)
    const interval = window.setInterval(wake, 120000)
    window.addEventListener('online', check)
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('pageshow', wake)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(interval)
      window.removeEventListener('online', check)
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('pageshow', wake)
    }
  }, [version, connected, paused, review, dirty])

  const label = running
    ? '正在加密同步…'
    : review
      ? '有修改需要确认'
      : problem
        ? '需要检查同步状态'
        : !link
          ? '默认关闭 · 在自己的设备间同步'
          : dirty
            ? '本机有待同步的更改'
            : '已连接 · 上次同步 ' +
              new Date(link.at).toLocaleString('zh-CN', {
                month: 'numeric',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
  return { link, ready, problem, running, review, run, label, dirty }
}
