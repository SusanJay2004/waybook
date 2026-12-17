import { useEffect, useState, type RefObject } from 'react'
import type { Page } from './ui'
import { days, type Trip } from './model'

export type UpdateStatus =
  'unsupported' | 'checking' | 'current' | 'downloading' | 'pending' | 'offline' | 'retry'
type View = { trip: string; page: Page; day: string }
type Resume = View & { revision: string; y: number; at: number }
const resumeKey = 'waybook:resume'
const release = document.documentElement.dataset.build

// Only short-lived view coordinates go here. The ledger stays in IndexedDB.
export function resumeView(trip: Trip) {
  try {
    const raw = sessionStorage.getItem(resumeKey)
    if (!raw) return
    sessionStorage.removeItem(resumeKey)
    const view: Resume = JSON.parse(raw)
    if (
      view.revision === release &&
      view.trip === trip.id &&
      Date.now() - view.at < 120000 &&
      ['ledger', 'agenda', 'report', 'trips'].includes(view.page) &&
      ['pre', 'all', 'trip', ...days(trip)].includes(view.day) &&
      Number.isFinite(view.y)
    )
      return view
  } catch {
    // Private browsing can disable session storage.
  }
}

function refresh(view: View, revision: string) {
  try {
    sessionStorage.setItem(
      resumeKey,
      JSON.stringify({ ...view, revision, y: window.scrollY, at: Date.now() }),
    )
  } catch {
    // Reloading still uses the same local ledger.
  }
  window.location.reload()
}

export function useOffline(blocked: boolean, busy: RefObject<boolean>, view: View) {
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState<UpdateStatus>('checking')
  const [waiting, setWaiting] = useState<ServiceWorker>()
  const [target, setTarget] = useState<string>()

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD || !release) {
      setStatus('unsupported')
      return
    }
    const sw = navigator.serviceWorker
    let reg: ServiceWorkerRegistration | undefined
    let tracked: ServiceWorker | null = null
    let closed = false
    let running = false
    let wakeTimer = 0
    let retryTimer = 0
    let retried = false

    // Check the actual controlling build. This handles first installs, another tab
    // activating a worker, and iOS resuming a page that missed controllerchange.
    function identify() {
      if (closed) return
      setReady(!!sw.controller)
      if (sw.controller && sw.controller.state !== 'redundant')
        sw.controller.postMessage('waybook:version')
    }
    function version(event: MessageEvent) {
      const msg = event.data
      if (
        event.source !== sw.controller ||
        msg?.type !== 'waybook:version' ||
        typeof msg.revision !== 'string'
      )
        return
      setTarget(msg.revision === release ? undefined : msg.revision)
    }
    function changed() {
      setWaiting(undefined)
      setStatus(navigator.onLine ? 'current' : 'offline')
      identify()
    }
    function detach() {
      reg?.removeEventListener('updatefound', watch)
      tracked?.removeEventListener('statechange', progress)
      tracked = null
      reg = undefined
    }
    function failed() {
      if (closed) return
      // After the first install fails the browser discards its registration.
      // A retry must register again, not call update() on the defunct object.
      if (!reg?.active) detach()
      setStatus(navigator.onLine ? 'retry' : 'offline')
      if (!retried && navigator.onLine) {
        retried = true
        retryTimer = window.setTimeout(check, 20000)
      }
    }
    function progress() {
      if (closed || !tracked) return
      switch (tracked.state) {
        case 'installing':
          setStatus('downloading')
          break
        case 'installed':
          if (reg?.active) setWaiting(tracked)
          break
        case 'activated':
          changed()
          break
        case 'redundant':
          setWaiting(undefined)
          failed()
          break
      }
    }
    function watch() {
      if (!reg || closed) return
      const worker = reg.installing || reg.waiting
      if (!worker) return
      if (worker !== tracked) {
        tracked?.removeEventListener('statechange', progress)
        tracked = worker
        worker.addEventListener('statechange', progress)
      }
      progress()
    }
    async function check() {
      if (running || closed || document.hidden) return
      running = true
      try {
        identify()
        let registered = false
        if (!reg) {
          const existing = await sw.getRegistration('./')
          if (closed) return
          if (
            existing?.scope === new URL('./', location.href).href &&
            (existing.active || existing.installing)
          ) {
            reg = existing
          } else {
            if (!navigator.onLine) return setStatus('offline')
            reg = await sw.register('./sw.js', { scope: './', updateViaCache: 'none' })
            registered = true
          }
          if (closed) return
          reg.addEventListener('updatefound', watch)
        }
        if (reg.waiting || reg.installing) return watch()
        if (!navigator.onLine) return setStatus('offline')
        setStatus('checking')
        if (!registered) await reg.update()
        if (closed) return
        if (reg.waiting || reg.installing) watch()
        else setStatus('current')
        identify()
      } catch {
        failed()
      } finally {
        running = false
      }
    }
    function wake() {
      if (document.hidden) return
      // On iPhone visibilitychange, focus, and pageshow can be delivered together.
      clearTimeout(wakeTimer)
      clearTimeout(retryTimer)
      retried = false
      wakeTimer = window.setTimeout(check, 120)
    }
    function offline() {
      clearTimeout(retryTimer)
      setStatus('offline')
    }
    sw.addEventListener('message', version)
    sw.addEventListener('controllerchange', changed)
    window.addEventListener('online', wake)
    window.addEventListener('offline', offline)
    window.addEventListener('pageshow', wake)
    window.addEventListener('focus', wake)
    document.addEventListener('visibilitychange', wake)
    wake()
    return () => {
      closed = true
      clearTimeout(wakeTimer)
      clearTimeout(retryTimer)
      detach()
      sw.removeEventListener('message', version)
      sw.removeEventListener('controllerchange', changed)
      window.removeEventListener('online', wake)
      window.removeEventListener('offline', offline)
      window.removeEventListener('pageshow', wake)
      window.removeEventListener('focus', wake)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [])

  const { trip, page, day } = view
  useEffect(() => {
    if (blocked || (!waiting && !target)) return
    // Guard both stages. A form may open while activation runs, or another
    // tab may activate the update while this one still has an unsaved draft.
    let timer = 0
    function apply() {
      if (
        document.hidden ||
        document.querySelector('dialog[open]') ||
        document.querySelector<HTMLInputElement>('main input[type="search"]')?.value ||
        document.activeElement?.matches('input, textarea, select, [contenteditable]')
      )
        return
      if (busy.current) return arm()
      if (target) refresh({ trip, page, day }, target)
      else if (waiting?.state === 'installed') waiting.postMessage('upgrade')
    }
    function arm() {
      clearTimeout(timer)
      if (!document.hidden) timer = window.setTimeout(apply, 700)
    }
    const events = [
      'visibilitychange',
      'pageshow',
      'pointerup',
      'pointerdown',
      'keydown',
      'input',
      'scroll',
      'focusout',
    ]
    events.forEach((type) => window.addEventListener(type, arm, true))
    arm()
    return () => {
      clearTimeout(timer)
      events.forEach((type) => window.removeEventListener(type, arm, true))
    }
  }, [waiting, target, blocked, busy, trip, page, day])

  const phase: UpdateStatus = waiting || target ? 'pending' : status
  return { ready, phase }
}
