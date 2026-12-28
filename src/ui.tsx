import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  type ReactNode,
  type CSSProperties,
} from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  BedDouble,
  Bus,
  Camera,
  CarFront,
  Coffee,
  Ellipsis,
  Plane,
  ShoppingBag,
  Ticket,
  TrainFront,
  Utensils,
  Backpack,
  MapPin,
  NotebookPen,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Plus,
  Minus,
  type LucideIcon,
} from 'lucide-react'
import {
  cats,
  plans,
  days,
  short,
  week,
  today,
  fmt,
  shareInfo,
  isFx,
  balance,
  value,
  money,
  type Book,
  type Trip,
  type Expense,
  type Plan,
  type Cat,
} from './model'
import { palette } from './export'
import type { RecordState } from './store'
import type { UpdateStatus } from './useOffline'
import type { useCloud } from './useCloud'

export type Page = 'ledger' | 'agenda' | 'report' | 'trips'
export type Panel =
  | { type: 'expense'; entry: Expense }
  | { type: 'plan'; entry: Plan }
  | { type: 'trip'; trip: Trip }
  | {
      type:
        | 'settings'
        | 'cloud'
        | 'export'
        | 'pack'
        | 'search'
        | 'history'
        | 'budget'
        | 'settle'
        | 'switch'
        | 'install'
        | 'scan'
        | 'transfer'
        | 'quick'
    }
  | { type: 'import'; items: Trip[] }
  | { type: 'filter'; filter: string; title: string }
export type Notify = (text: string, undo?: () => void) => void
export type Actions = {
  t: Trip
  book: Book
  record: RecordState
  page: Page
  go: (page: Page) => void
  day: string
  setDay: (d: string) => void
  show: (panel: Panel | null) => void
  notify: Notify
  commit: (
    book: Book,
    action: string,
    options?: { stay?: boolean; noUndo?: boolean },
  ) => Promise<boolean>
  update: (t: Trip, action: string, stay?: boolean) => Promise<boolean>
  choose: (id: string) => Promise<void>
  expense: (date?: string, link?: string) => void
  addPlan: (date?: string) => void
  ready: boolean
  phase: UpdateStatus
  cloud: ReturnType<typeof useCloud>
}
export const Context = createContext<Actions | null>(null)
export const useWay = () => useContext(Context)!
export const catIcons: Record<Cat, LucideIcon> = {
  food: Utensils,
  drink: Coffee,
  ride: CarFront,
  stay: BedDouble,
  ticket: Ticket,
  shop: ShoppingBag,
  flight: Plane,
  rail: TrainFront,
  coach: Bus,
  play: Camera,
  prep: Backpack,
  other: Ellipsis,
}
export const planIcons: Record<keyof typeof plans, LucideIcon> = {
  spot: MapPin,
  stay: BedDouble,
  food: Utensils,
  flight: Plane,
  rail: TrainFront,
  ride: CarFront,
  other: NotebookPen,
}
export function Logo() {
  return (
    <div className="logo">
      <img src="./icon-180.png" alt="" width={37} />
      <b>沿途</b>
      <span>WAYBOOK</span>
    </div>
  )
}
export function Badge({ cat, size = 21 }: { cat: Cat; size?: number }) {
  const Icon = catIcons[cat]
  return (
    <span className="badge" style={{ '--tint': palette[cat] } as CSSProperties}>
      <Icon size={size} />
    </span>
  )
}
export function ExpenseRow({ e, date = false }: { e: Expense; date?: boolean }) {
  const { show } = useWay()
  const sub = [
    date ? short(e.date) : '',
    e.time,
    cats[e.cat],
    e.share === 'split' || e.share === 'custom' ? shareInfo(e) : '',
    e.kind === 'transfer'
      ? '不计入'
      : e.kind === 'refund'
        ? '退款'
        : e.amount === 0 && e.kind === 'cost'
          ? e.note || '零元'
          : '',
    e.paid === 'lent' ? '待收' : e.paid === 'owe' ? '待付' : '',
  ].filter(Boolean)
  return (
    <button type="button" className="entry row" onClick={() => show({ type: 'expense', entry: e })}>
      <Badge cat={e.cat} />
      <div className="grow">
        <strong>{e.title}</strong>
        <small>{sub.join(' · ')}</small>
      </div>
      <div
        className={
          'price ' +
          (e.kind === 'pending'
            ? 'warn'
            : e.kind === 'refund'
              ? 'green'
              : e.kind === 'transfer'
                ? 'muted'
                : '')
        }
      >
        {e.kind === 'pending'
          ? '待补'
          : e.kind === 'transfer'
            ? e.currency + ' ' + fmt(e.amount, 0)
            : money(value(e))}
        {isFx(e.currency) && e.kind !== 'pending' && e.kind !== 'transfer' && (
          <small>
            {e.currency} {fmt(e.amount, 0)}
          </small>
        )}
      </div>
    </button>
  )
}
export function DayStrip({ agenda = false }: { agenda?: boolean }) {
  const { day, setDay, t } = useWay()
  const list = days(t)
  const ref = useRef<HTMLDivElement>(null)
  const selected = agenda && ['pre', 'trip'].includes(day) ? t.start : day
  useEffect(() => {
    const active = ref.current?.querySelector<HTMLElement>('.current')
    const wrap = ref.current
    if (active && wrap) {
      const space = active.offsetLeft - wrap.scrollLeft
      if (space + active.offsetWidth > wrap.clientWidth || space < 0)
        wrap.scrollLeft = active.offsetLeft - (wrap.clientWidth - active.offsetWidth) / 2
    }
  }, [selected, t.id])
  const move = (n: number) => ref.current?.scrollBy({ left: n * 263, behavior: 'smooth' })
  return (
    <div className="strip-wrap">
      <button className="arrow" aria-label="前几天" onClick={() => move(-1)}>
        <ChevronLeft size={18} />
      </button>
      <div className="day-strip" ref={ref}>
        {['all', ...list, ...(agenda ? [] : ['pre', 'trip'])].map((d) => {
          const special = ['all', 'pre', 'trip'].includes(d)
          return (
            <button
              type="button"
              key={d}
              aria-pressed={d === selected}
              className={'day ' + (d === selected ? 'current ' : '') + (special ? 'special' : '')}
              onClick={() => setDay(d)}
            >
              {special ? (
                <>
                  <CalendarDays size={17} />
                  <b>{d === 'all' ? '全部' : short(d)}</b>
                </>
              ) : (
                <>
                  <span>{d === today() ? '今天' : week(d)}</span>
                  <b>{short(d)}</b>
                </>
              )}
            </button>
          )
        })}
      </div>
      <button className="arrow" aria-label="后几天" onClick={() => move(1)}>
        <ChevronRight size={18} />
      </button>
    </div>
  )
}
export function Sheet({
  title,
  children,
  close,
  action,
  className = '',
  onKeyDown,
}: {
  title: string
  children: ReactNode
  close?: () => void
  action?: ReactNode
  className?: string
  onKeyDown?: React.KeyboardEventHandler
}) {
  const { show } = useWay()
  const ref = useRef<HTMLDialogElement>(null)
  const dismiss = () => (close ? close() : show(null))
  useEffect(() => {
    const d = ref.current!
    const scroll = window.scrollY
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    d.showModal()
    d.focus({ preventScroll: true })
    return () => {
      d.close()
      document.body.style.overflow = overflow
      window.scrollTo(0, scroll)
    }
  }, [])
  return (
    <dialog
      ref={ref}
      onKeyDown={onKeyDown}
      className={className}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        dismiss()
      }}
      onClick={(e) => {
        if (e.target === ref.current) dismiss()
      }}
    >
      <div className="sheet-content">
        <header className="sheet-head">
          <button type="button" className="circle" aria-label="关闭" onClick={dismiss}>
            <X size={20} />
          </button>
          <h2>{title}</h2>
          <div>{action}</div>
        </header>
        {children}
      </div>
    </dialog>
  )
}
export function Field({
  label,
  children,
  small = false,
}: {
  label: string
  children: ReactNode
  small?: boolean
}) {
  return (
    <label className={'field' + (small ? ' sm' : '')}>
      <span>{label}</span>
      {children}
    </label>
  )
}
export function Stepper({
  count,
  change,
  min = 2,
}: {
  count: number
  change: (v: number) => void
  min?: number
}) {
  const [draft, setDraft] = useState<string>()
  const clamp = (s: string) => Math.min(999, Math.max(min, Number(s) || min))
  return (
    <div className="stepper">
      <button
        type="button"
        aria-label="减少人数"
        disabled={count <= min}
        onClick={() => change(count - 1)}
      >
        <Minus size={16} />
      </button>
      <input
        aria-label="人数"
        inputMode="numeric"
        value={draft ?? count}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const val = e.target.value.replace(/\D/g, '').slice(0, 3)
          setDraft(val)
          change(clamp(val))
        }}
        onBlur={() => setDraft(undefined)}
      />
      <span>人</span>
      <button
        type="button"
        aria-label="增加人数"
        disabled={count >= 999}
        onClick={() => change(count + 1)}
      >
        <Plus size={16} />
      </button>
    </div>
  )
}
export function Empty({
  Icon = NotebookPen,
  title,
  tip,
  children,
}: {
  Icon?: LucideIcon
  title: string
  tip?: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <Icon size={30} />
      <strong>{title}</strong>
      {tip && <p>{tip}</p>}
      {children}
    </div>
  )
}
export function Toggle({
  active,
  change,
  label,
}: {
  active: boolean
  change: () => void
  label: string
}) {
  return (
    <button type="button" className="toggle" role="checkbox" aria-checked={active} onClick={change}>
      <span className={'box ' + (active ? 'on' : '')}>{active && <Check size={15} />}</span>
      {label}
    </button>
  )
}
export function DateOptions({ trip, all = false }: { trip: Trip; all?: boolean }) {
  return (
    <>
      {all && <option value="pre">行前准备</option>}
      {days(trip).map((d, i) => (
        <option key={d} value={d}>
          {short(d)} · {d === today() ? '今天' : week(d)} · D{i + 1}
        </option>
      ))}
      {all && <option value="trip">全程费用</option>}
    </>
  )
}
export function DebtList() {
  const { t, show, update } = useWay()
  const entries = t.expenses.filter((e) => balance(e))
  if (!entries.length)
    return (
      <Empty
        title="没有待结算的账"
        tip="在记账的「更多」里标记谁先付了钱，这里会列出还需要收付的金额。"
        Icon={Check}
      />
    )
  return (
    <div className="debt-list">
      {entries.map((e) => (
        <div key={e.id} className="debt">
          <button className="row grow" onClick={() => show({ type: 'expense', entry: e })}>
            {balance(e) > 0 ? <ArrowDownLeft className="green" /> : <ArrowUpRight className="warn" />}
            <div className="grow">
              <strong>
                {e.who || e.title} · {balance(e) > 0 ? '待收' : '待付'} {e.currency}{' '}
                {fmt(Math.abs(balance(e)))}
              </strong>
              <small>
                {short(e.date)} · {e.title}
              </small>
            </div>
          </button>
          <button
            className="pill"
            onClick={() =>
              update(
                {
                  ...t,
                  expenses: t.expenses.map((i) => (i.id === e.id ? { ...i, paid: 'settled' } : i)),
                },
                '已结清，花费不变',
                true,
              )
            }
          >
            结清
          </button>
        </div>
      ))}
    </div>
  )
}
