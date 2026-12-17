import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createPortal } from 'react-dom'
import {
  Plus,
  BookOpen,
  Map,
  ChartPie,
  BriefcaseBusiness,
  Settings2,
  WifiOff,
  Download,
  RefreshCw,
  Check,
  Route,
  ChevronRight,
  Undo2,
  ArrowRight,
} from 'lucide-react'
import {
  type Trip,
  type Expense,
  type Plan,
  blank,
  uid,
  focusDay,
  days,
  upsert,
  newTrip,
  onDay,
  today,
} from './model'
import { load, save, bus, type RecordState } from './store'
import { Context, Sheet, DebtList, Logo, type Panel, type Page, type Actions, type Notify } from './ui'
import { TripForm, BudgetForm } from './TripForm'
import { ExpenseForm } from './ExpenseForm'
import { Agenda, Packing, PlanForm, PackLink } from './Agenda'
import { Ledger, MiniTrip, Watch, TripList, Ticket, SearchSheet, DesktopExtra, Report } from './Ledger'
import { SettingsSheet, InstallSheet, ImportSheet, HistorySheet, ExportSheet } from './Data'
import { Scan, Transfer } from './Scan'
import { QuickSheet } from './QuickSheet'
import './style.css'
import './forms.css'
import './night.css'
import './covers.css'

const pages = [
  { key: 'ledger', title: '账本', icon: BookOpen },
  { key: 'agenda', title: '行程', icon: Map },
  { key: 'report', title: '统计', icon: ChartPie },
  { key: 'trips', title: '旅程', icon: BriefcaseBusiness },
] as const
function PanelView({ p }: { p: Panel }) {
  switch (p.type) {
    case 'expense':
      return <ExpenseForm key={p.entry.id} initial={p.entry} />
    case 'plan':
      return <PlanForm key={p.entry.id} initial={p.entry} />
    case 'trip':
      return <TripForm key={p.trip.id} initial={p.trip} />
    case 'switch':
      return (
        <Sheet title="我的旅程">
          <div className="form-pad">
            <TripList small />
          </div>
        </Sheet>
      )
    case 'budget':
      return <BudgetForm />
    case 'export':
      return <ExportSheet />
    case 'history':
      return <HistorySheet />
    case 'settle':
      return (
        <Sheet title="同行结算">
          <div className="form-pad">
            <div className="notice">按原币显示。收回垫款或付款后点「结清」，不会再记一笔花费。</div>
            <DebtList />
          </div>
        </Sheet>
      )
    case 'quick':
      return <QuickSheet />
    case 'scan':
      return <Scan />
    case 'transfer':
      return <Transfer />
    case 'pack':
      return <Packing />
    case 'search':
      return <SearchSheet />
    case 'filter':
      return <SearchSheet filter={p.filter} title={p.title} />
    case 'settings':
      return <SettingsSheet />
    case 'import':
      return <ImportSheet items={p.items} />
    case 'install':
      return <InstallSheet />
  }
}
function Offline({ children }: { children: ReactNode }) {
  const [offline, set] = useState(!navigator.onLine)
  useEffect(() => {
    const fn = () => set(!navigator.onLine)
    window.addEventListener('online', fn)
    window.addEventListener('offline', fn)
    return () => {
      window.removeEventListener('online', fn)
      window.removeEventListener('offline', fn)
    }
  }, [])
  return (
    <>
      {offline && <WifiOff size={17} aria-label="当前离线" />}
      {children}
    </>
  )
}
function useOffline() {
  const [ready, setReady] = useState(false)
  const [waiting, setWorker] = useState<ServiceWorker>()
  useEffect(() => {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return
    let upgrade = false
    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        if (reg.waiting) setWorker(reg.waiting)
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing
          installing?.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller)
              setWorker(installing)
          })
        })
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (upgrade) window.location.reload()
          setReady(true)
        })
        navigator.serviceWorker.ready.then(() => setReady(!!navigator.serviceWorker.controller))
        const check = () => {
          if (!document.hidden && navigator.onLine) reg.update().catch(() => {})
        }
        window.addEventListener('online', check)
        document.addEventListener('visibilitychange', check)
        document.addEventListener('waybook-update', () => {
          upgrade = true
        })
      })
      .catch(() => setReady(false))
  }, [])
  return {
    ready,
    upgrade: waiting
      ? () => {
          document.dispatchEvent(new Event('waybook-update'))
          waiting.postMessage('upgrade')
        }
      : undefined,
  }
}
function Message({ text, undo, close }: { text: string; undo?: () => void; close: () => void }) {
  const [parent, set] = useState<Element>(document.body)
  useEffect(() => {
    set(document.querySelector('dialog[open]') || document.body)
  })
  return createPortal(
    <div className="toast" role="status">
      <span>{text}</span>
      {undo && (
        <button
          type="button"
          className="inline"
          onClick={() => {
            close()
            undo()
          }}
        >
          <Undo2 size={15} />
          撤销
        </button>
      )}
    </div>,
    parent,
  )
}
function App({ first }: { first: RecordState }) {
  const [record, showRecord] = useState(first)
  const ref = useRef(first)
  const [fallback] = useState(newTrip)
  const book = record.book
  const t = book.trips.find((i) => i.id === book.active) || book.trips[0] || fallback
  const empty = !book.trips.length
  const [chosen, setPage] = useState<Page>(empty ? 'trips' : 'ledger')
  const page = empty ? 'trips' : chosen
  const [day, dayChange] = useState(defaultDay(t))
  const [panel, setPanel] = useState<Panel | null>(null)
  const [toast, setToast] = useState<{ text: string; undo?: () => void; key: number }>()
  const show = useCallback((next: Panel | null) => {
    if (next) setToast(undefined)
    setPanel(next)
  }, [])
  const timer = useRef<number>(0)
  const busy = useRef(false)
  const { ready, upgrade } = useOffline()
  const notify: Notify = useCallback((text, undo) => {
    clearTimeout(timer.current)
    setToast({ text, undo, key: Date.now() })
    timer.current = window.setTimeout(() => setToast(undefined), undo ? 5000 : 4000)
  }, [])
  function defaultDay(t: Trip) {
    return t.demo || onDay(t) || !t.expenses.length ? focusDay(t) : 'all'
  }
  function setDay(d: string) {
    dayChange(d)
  }
  const lastDate = useRef(today())
  useEffect(() => {
    function rollover() {
      if (document.hidden || panel) return
      const now = today(),
        previous = lastDate.current
      if (now === previous) return
      lastDate.current = now
      if (onDay(t) && previous === day) {
        dayChange(now)
        notify('新的一天，已切换到今天')
      }
    }
    rollover()
    document.addEventListener('visibilitychange', rollover)
    const timerId = window.setInterval(rollover, 60000)
    return () => {
      document.removeEventListener('visibilitychange', rollover)
      clearInterval(timerId)
    }
  }, [day, t, panel, notify])
  function go(p: Page) {
    setPage(p)
    show(null)
    if (p === 'agenda') dayChange((d) => (d === 'pre' || d === 'trip' ? focusDay(t) : d))
    requestAnimationFrame(() => window.scrollTo(0, 0))
  }
  function sync(s: RecordState) {
    ref.current = s
    showRecord(s)
  }
  useEffect(() => {
    let cancelled = false
    async function check() {
      if (document.hidden || busy.current) return
      try {
        const next = await load()
        if (cancelled || busy.current || next.version <= ref.current.version) return
        if (panel) {
          notify('另一页面已保存新账，请先退出编辑再继续。')
          return
        }
        sync(next)
        const trip = next.book.trips.find((i) => i.id === next.book.active)
        if (trip) dayChange(defaultDay(trip))
        notify('已载入本机另一页面的新账')
      } catch {
        notify('读取本机数据失败，请保持页面并备份账本')
      }
    }
    bus?.addEventListener('message', check)
    document.addEventListener('visibilitychange', check)
    if (!panel) void check()
    return () => {
      cancelled = true
      bus?.removeEventListener('message', check)
      document.removeEventListener('visibilitychange', check)
    }
  }, [panel, notify])
  const commit: Actions['commit'] = async (next, action, opts = {}) => {
    if (busy.current) return false
    busy.current = true
    const before = ref.current
    try {
      const state = await save(before, next, action)
      sync(state)
      if (!opts.stay) show(null)
      const undo = async () => {
        if (ref.current.version !== state.version) return notify('账本已有新修改，可在最近版本中恢复')
        if (await commit(before.book, '已撤销', { noUndo: true })) {
          const trip = before.book.trips.find((i) => i.id === before.book.active)
          if (trip) dayChange(defaultDay(trip))
        }
      }
      if (action !== '切换旅程') notify(action, opts.noUndo ? undefined : undo)
      else setToast(undefined)
      return true
    } catch (x) {
      if (x instanceof DOMException) notify('保存失败，请检查设备空间，并先备份。')
      else if (x && typeof x === 'object' && 'issues' in x) notify('未保存，请检查日期、人数或金额格式')
      else notify(x instanceof Error ? x.message : '本机保存失败，请先备份')
      return false
    } finally {
      busy.current = false
    }
  }
  const update = (trip: Trip, action: string, stay = false) =>
    commit({ trips: upsert(book.trips, trip), active: trip.id }, action, { stay })
  async function choose(id: string) {
    const trip = book.trips.find((i) => i.id === id)
    if (!trip) return
    if (id === t.id || (await commit({ ...book, active: id }, '切换旅程'))) {
      setDay(defaultDay(trip))
      go('ledger')
    }
  }
  const create = () => show({ type: 'trip', trip: newTrip() })
  const expense = (date?: string, link?: string) => {
    if (empty) return create()
    const target = ref.current.book.trips.find((i) => i.id === ref.current.book.active) || t
    const entry: Expense = blank(target, date ?? (day === 'all' ? focusDay(target) : day), link)
    show({ type: 'expense', entry })
  }
  const addPlan = (date?: string) => {
    const d = date ?? (days(t).includes(day) ? day : focusDay(t))
    const entry: Plan = {
      id: uid(),
      date: d,
      end: d,
      time: '',
      actual: '',
      until: '',
      title: '',
      note: '',
      type: 'spot',
      done: false,
    }
    show({ type: 'plan', entry })
  }
  const context: Actions = {
    t,
    book,
    record,
    page,
    go,
    day,
    setDay,
    show,
    notify,
    commit,
    update,
    choose,
    expense,
    addPlan,
    ready,
    upgrade,
  }
  const tabs = pages.map(({ title, key, icon: Icon }) => (
    <button
      type="button"
      key={key}
      className={page === key ? 'nav-active' : ''}
      aria-current={page === key ? 'page' : undefined}
      onClick={() => {
        if (empty && key !== 'trips') create()
        else go(key)
      }}
    >
      <Icon size={21} strokeWidth={page === key ? 2.35 : 1.85} />
      {title}
    </button>
  ))
  const primaryAction = () => (page === 'trips' ? create() : expense())
  return (
    <Context.Provider value={context}>
      <header className="top-bar">
        <div className="container top-inner">
          <Logo />
          <nav className="desktop-nav" aria-label="主导航">
            {tabs}
          </nav>
          <div className="inline header-actions">
            <Offline>
              {!empty && (
                <button
                  className="circle export-btn"
                  type="button"
                  aria-label="导出旅程"
                  onClick={() => show({ type: 'export' })}
                >
                  <Download size={18} />
                </button>
              )}
            </Offline>
            <button type="button" className="new-link inline" onClick={create}>
              <Plus size={17} />
              新建<span>旅程</span>
            </button>
            <button
              type="button"
              className="circle config"
              aria-label="设置与数据"
              onClick={() => show({ type: 'settings' })}
            >
              <Settings2 size={21} />
              {upgrade && <i />}
            </button>
            {page !== 'trips' && (
              <button className="primary top-add" type="button" onClick={() => expense()}>
                <Plus size={20} />
                记一笔
              </button>
            )}
          </div>
        </div>
      </header>
      <main className={'container page ' + page + '-page'} key={page + t.id}>
        {page === 'ledger' && (
          <div className="dashboard">
            <div className="overview">
              <Ticket trip={t} />
              <Watch />
              <DesktopExtra />
            </div>
            <div className="daily-area">
              <Ledger />
              <div className="ledger-tools">
                <PackLink />
                <button className="inline" onClick={() => show({ type: 'export' })}>
                  <Download size={16} />
                  导出旅程
                  <ChevronRight size={15} />
                </button>
              </div>
              {t.demo && (
                <button className="try-note" onClick={create}>
                  <Route size={19} />
                  这是示例旅行，开始自己的第一趟
                  <ArrowRight size={17} />
                </button>
              )}
              <div className="saved-line">
                <Check size={14} />
                已保存在本机{ready ? ' · 离线可用' : ''}
              </div>
            </div>
          </div>
        )}
        {page === 'agenda' && (
          <>
            <MiniTrip />
            <Agenda />
          </>
        )}
        {page === 'report' && (
          <>
            <MiniTrip />
            <Report />
          </>
        )}
        {page === 'trips' && <TripList />}
      </main>
      <nav className="mobile-nav" aria-label="底部导航">
        {tabs.slice(0, 2)}
        <button
          className="fab"
          type="button"
          aria-label={page === 'trips' ? '新建旅程' : '记一笔'}
          onClick={primaryAction}
        >
          <Plus size={29} strokeWidth={2.3} />
        </button>
        {tabs.slice(2)}
      </nav>
      {panel && <PanelView key={panel.type} p={panel} />}
      {toast && (
        <Message
          key={toast.key + (panel?.type || '')}
          text={toast.text}
          undo={toast.undo}
          close={() => setToast(undefined)}
        />
      )}
    </Context.Provider>
  )
}
const root = createRoot(document.getElementById('root')!)
load()
  .then((first) => root.render(<App first={first} />))
  .catch(() =>
    root.render(
      <main className="container failure">
        <Logo />
        <h2>暂时无法打开本机账本</h2>
        <p>请使用 Safari 普通窗口，并检查浏览器是否允许存储数据。请保留网站数据，不要清空账本。</p>
        <button type="button" className="primary" onClick={() => location.reload()}>
          <RefreshCw size={17} />
          重新打开
        </button>
      </main>,
    ),
  )
