import { useMemo, useState } from 'react'
import {
  Search,
  ChevronRight,
  ChevronDown,
  Plus,
  Pencil,
  ChartPie,
  Route,
  MapPin,
  UsersRound,
  UserRound,
  Wallet,
  BookOpenText,
  ArrowUpRight,
  CalendarDays,
  Backpack,
  ArrowDownUp,
  Clock3,
  HandCoins,
  ArrowRight,
  TriangleAlert,
  ListPlus,
  Download,
  ArrowLeftRight,
  Star,
  Check,
} from 'lucide-react'
import {
  short,
  dayText,
  days,
  dates,
  money,
  label,
  fmt,
  shareInfo,
  span,
  week,
  onDay,
  cover,
  scope,
  newTrip,
  keys,
  groups,
  sum,
  balance,
  value,
  reconcile,
  cats,
  byDay,
  expenseLabel,
  focusDay,
  today,
  type Trip,
  type Expense,
} from './model'
import { palette } from './export'
import { Badge, DayStrip, Empty, ExpenseRow, Sheet, useWay } from './ui'
import { activePlans, Schedule, PackLink } from './Agenda'

export function Ticket({ trip: t }: { trip: Trip }) {
  const { show } = useWay()
  const cost = sum(t.expenses)
  const left = t.budget - cost
  const edit = () => show({ type: 'trip', trip: t })
  const length = days(t).length
  return (
    <section className="ticket">
      <div
        className={'art ' + (t.photo ? 'custom-cover' : '')}
        style={{ backgroundImage: 'url("' + cover(t) + '")' }}
      >
        <button className="art-title" onClick={() => show({ type: 'switch' })}>
          <span className={t.name.length > 10 ? 'long-name' : ''}>{t.name}</span>
          <ChevronDown size={21} strokeWidth={2.6} />
        </button>
        <div className="art-info">
          {dates(t)}
          <em>·</em>
          {length} 天{length > 1 ? ' ' + (length - 1) + ' 晚' : ''}
        </div>
        <button className="edit-cover glass" aria-label="编辑旅程" onClick={edit}>
          <Pencil size={16} />
        </button>
        <div className="tags">
          {t.demo && (
            <button className="glass tag demo" onClick={() => show({ type: 'switch' })}>
              示例
            </button>
          )}
          <button className="glass tag" onClick={edit}>
            {t.mode === 'solo' ? <UserRound size={14} /> : <UsersRound size={14} />}
            {scope(t)}
          </button>
        </div>
      </div>
      <div className="ticket-data">
        <div className="spread inline cost-line">
          <div>
            <span className="muted">
              {label(t)} <span className="unit">CNY</span>
            </span>
            <strong className={'total ' + (Math.abs(cost) > 99999999 ? 'huge' : '')}>
              <i>{cost < 0 ? '−' : ''}¥</i>
              {fmt(Math.abs(cost)).split('.')[0]}
              <em>.{fmt(Math.abs(cost)).split('.')[1]}</em>
            </strong>
          </div>
          <button className="budget" onClick={() => show({ type: 'budget' })}>
            {t.budget ? (
              <>
                <span className="muted inline">
                  {left < 0 ? '超出预算' : '剩余预算'}
                  <ChevronRight size={14} />
                </span>
                <strong className={left < 0 ? 'warn' : ''}>{money(Math.abs(left), 0)}</strong>
              </>
            ) : (
              <span className="pill inline">
                <Plus size={15} />
                设置预算
              </span>
            )}
          </button>
        </div>
        {!!t.budget && (
          <button className="progress-block" onClick={() => show({ type: 'budget' })}>
            <div className={'track ' + (left < 0 ? 'over' : '')}>
              <i style={{ width: Math.min(100, Math.max(0, (100 * cost) / t.budget)) + '%' }} />
            </div>
            <div className="spread inline">
              <small>总预算 {money(t.budget, 0)}</small>
              <small>已用 {Number(((100 * cost) / t.budget).toFixed(1))}%</small>
            </div>
          </button>
        )}
      </div>
    </section>
  )
}
export function MiniTrip() {
  const { t, show } = useWay()
  return (
    <button type="button" className="mini-trip" onClick={() => show({ type: 'switch' })}>
      <img src={cover(t)} alt="" />
      <span>{t.name}</span>
      <ChevronDown size={17} />
    </button>
  )
}
export function Watch() {
  const { t, show } = useWay()
  const { count, diff } = reconcile(t)
  const open = t.expenses.filter((e) => balance(e) !== 0).length
  if (!count && !open && !diff) return null
  return (
    <div className="watch inline wrap">
      {!!count && (
        <button
          type="button"
          className="inline"
          onClick={() => show({ type: 'filter', filter: 'pending', title: '金额待补' })}
        >
          <Clock3 size={15} />
          {count} 笔待补
          <ChevronRight size={14} />
        </button>
      )}
      {!!open && (
        <button type="button" className="inline" onClick={() => show({ type: 'settle' })}>
          <HandCoins size={15} />
          {open} 笔待结
          <ChevronRight size={14} />
        </button>
      )}
      {!!diff && (
        <button type="button" className="inline" onClick={() => show({ type: 'search' })}>
          <TriangleAlert size={15} />
          比原账{diff > 0 ? '多' : '少'} {money(Math.abs(diff))}
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  )
}
export function Ledger() {
  const { t, show, day, go, expense } = useWay()
  const [asc, sort] = useState(false)
  const date = day === 'all' ? focusDay(t) : day
  const plans = activePlans(t, date)
  const list = day === 'all' ? ['pre', ...days(t), 'trip'] : [date]
  const byDate = useMemo(() => {
    const result = new Map<string, Expense[]>()
    for (const e of t.expenses) {
      if (!result.has(e.date)) result.set(e.date, [])
      result.get(e.date)!.push(e)
    }
    for (const group of result.values()) {
      group.sort(byDay)
      if (!asc) group.reverse()
    }
    return result
  }, [t, asc])
  return (
    <section className="ledger">
      <div className="spread inline section-heading">
        <h2>账单明细</h2>
        <div className="inline tools">
          <button
            className="icon-btn"
            type="button"
            onClick={() => sort(!asc)}
            aria-label="切换时间排序"
            title={asc ? '最早在前' : '最新在前'}
          >
            <ArrowDownUp size={18} />
            <span>{asc ? '时间正序' : '最新在前'}</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => show({ type: 'search' })}
            aria-label="搜索账单"
          >
            <Search size={20} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => show({ type: 'quick' })}
            aria-label="批量速记"
            title="粘贴或速记多笔"
          >
            <ListPlus size={21} />
            <span>速记</span>
          </button>
        </div>
      </div>
      <DayStrip />
      {day !== 'all' && day !== 'pre' && day !== 'trip' && (
        <button type="button" className="route-preview" onClick={() => go('agenda')}>
          <MapPin size={16} />
          <span>{plans.map((p) => p.title).join('　→　') || '添加这一天的行程'}</span>
          <ChevronRight size={16} />
        </button>
      )}
      {day === 'pre' && (
        <div className="route-preview">
          <Backpack size={18} />
          <span>出发前的购物、证件和准备</span>
          <PackLink />
        </div>
      )}
      {day === 'trip' && (
        <p className="explain">放在这里的联程票、打车合计等只计入全程，不重复分配到某一天。</p>
      )}
      {list.map((d) => {
        const rows = byDate.get(d) || []
        if (day === 'all' && !rows.length) return null
        return (
          <section key={d} className="daily">
            <div className="spread inline daily-head">
              <h3>
                {d === 'pre' ? (
                  '临行准备'
                ) : d === 'trip' ? (
                  '全程费用'
                ) : (
                  <>
                    {short(d)}
                    <span>
                      {week(d)} · 第 {span(t.start, d) + 1} 天
                    </span>
                  </>
                )}
              </h3>
              <div className="inline">
                <small>{rows.length} 笔</small>
                <b>{money(sum(rows))}</b>
              </div>
            </div>
            {rows.length ? (
              <div className="entries">
                {rows.map((e) => (
                  <ExpenseRow key={e.id} e={e} />
                ))}
              </div>
            ) : (
              <Empty Icon={Wallet} title="这页还没有账目" tip="忘了价格也可以先选「待补」。">
                <button className="pill inline" onClick={() => expense(d)}>
                  <Plus size={16} />
                  记一笔
                </button>
              </Empty>
            )}
          </section>
        )
      })}
      {!t.expenses.length && day === 'all' && (
        <Empty title="从第一笔花费开始" Icon={BookOpenText}>
          <button className="pill" onClick={() => expense()}>
            记一笔
          </button>
        </Empty>
      )}
    </section>
  )
}
export function DesktopExtra() {
  const { t, day, go, show } = useWay()
  const date = days(t).includes(day) ? day : focusDay(t)
  return (
    <div className="desktop-extra">
      <div className="spread inline section-heading">
        <h2>行程速览</h2>
        <button className="inline text-btn" onClick={() => go('agenda')}>
          全部行程
          <ArrowUpRight size={16} />
        </button>
      </div>
      <Schedule date={date} compact />
      <button className="inline side-link" onClick={() => show({ type: 'pack' })}>
        <Backpack size={19} />
        行前清单
        <span>
          {t.pack.filter((k) => k.done).length} / {t.pack.length}
        </span>
        <ChevronRight size={18} />
      </button>
      <button className="inline side-link" onClick={() => show({ type: 'export' })}>
        <Download size={19} />
        导出旅程<span>长图 / 备忘录 / CSV</span>
        <ChevronRight size={18} />
      </button>
    </div>
  )
}
function match(e: Expense, k: string) {
  if (k === 'pending' || k === 'refund' || k === 'transfer') return e.kind === k
  if (k === 'zero') return !e.amount && e.kind === 'cost'
  if (k === 'unpaid') return balance(e) !== 0
  if (k.startsWith('cat:')) return e.cat === k.slice(4) && ['cost', 'refund'].includes(e.kind)
  if (k.startsWith('link:')) return e.link === k.slice(5)
  if (k.startsWith('day:')) return e.date === k.slice(4)
  return true
}
export function SearchSheet({ filter = '', title = '搜索账单' }: { filter?: string; title?: string }) {
  const { t } = useWay()
  const [q, search] = useState('')
  const [cat, select] = useState('')
  const [status, setStatus] = useState('')
  const [sort, order] = useState('date')
  const rows = t.expenses
    .filter(
      (e) =>
        match(e, filter) &&
        match(e, status) &&
        (!cat || e.cat === cat) &&
        [
          e.title,
          e.who,
          e.note,
          e.date,
          short(e.date),
          e.amount / 100,
          e.currency,
          value(e) / 100,
          expenseLabel(e),
          cats[e.cat],
          shareInfo(e),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'date' ? byDay(a, b) : sort === 'low' ? value(a) - value(b) : value(b) - value(a),
    )
  return (
    <Sheet title={title}>
      <div className="form-pad">
        <div className="search">
          <Search size={18} />
          <input
            type="search"
            placeholder="搜名称、金额、日期或备注"
            value={q}
            aria-label="搜索"
            onChange={(v) => search(v.target.value)}
          />
        </div>
        <div className="search-options">
          <select aria-label="分类" value={cat} onChange={(v) => select(v.target.value)}>
            <option value="">全部分类</option>
            {keys(cats).map((k) => (
              <option key={k} value={k}>
                {cats[k]}
              </option>
            ))}
          </select>
          <select aria-label="账目状态" value={status} onChange={(v) => setStatus(v.target.value)}>
            <option value="">全部状态</option>
            <option value="pending">待补</option>
            <option value="unpaid">未结算</option>
            <option value="refund">退款</option>
            <option value="zero">零元</option>
            <option value="transfer">不计入</option>
          </select>
          <select aria-label="排序" value={sort} onChange={(v) => order(v.target.value)}>
            <option value="date">按日期</option>
            <option value="high">金额降序</option>
            <option value="low">金额升序</option>
          </select>
        </div>
        <div className="inline spread">
          <small>找到 {rows.length} 笔</small>
          <b>计入 {money(sum(rows))}</b>
        </div>
        <div>
          {rows.map((e) => (
            <ExpenseRow key={e.id} e={e} date />
          ))}
          {!rows.length && <Empty title="没找到匹配的账目" Icon={Search} />}
        </div>
      </div>
    </Sheet>
  )
}
function Breakdown() {
  const { t, show } = useWay()
  const g = groups(t.expenses)
  const positive = g.reduce((s, x) => s + Math.max(x.total, 0), 0)
  let cursor = 0
  const colors = g
    .map((x) => {
      const start = cursor
      cursor += positive ? (Math.max(x.total, 0) / positive) * 100 : 0
      return palette[x.cat] + ' ' + start + '% ' + cursor + '%'
    })
    .join(',')
  return (
    <div className="card breakdown">
      <div className="spread inline">
        <h3>花在哪儿</h3>
        <button className="text-btn inline" onClick={() => show({ type: 'search' })}>
          查账
          <Search size={16} />
        </button>
      </div>
      {g.length ? (
        <>
          <div
            className="ring"
            style={{ background: positive ? 'conic-gradient(' + colors + ')' : '#e2e7e2' }}
          >
            <div>
              <small>已记账目</small>
              <b>{g.reduce((s, x) => s + x.count, 0)} 笔</b>
            </div>
          </div>
          {g.map((x) => (
            <button
              key={x.cat}
              onClick={() => show({ type: 'filter', filter: 'cat:' + x.cat, title: cats[x.cat] })}
              className="category-line"
            >
              <Badge cat={x.cat} size={17} />
              <strong>{cats[x.cat]}</strong>
              <small>{x.count} 笔</small>
              <span>
                {x.total < 0 ? '退款' : positive ? ((x.total / positive) * 100).toFixed(1) + '%' : '—'}
              </span>
              <b>{money(x.total)}</b>
              <ChevronRight size={15} />
            </button>
          ))}
          {g.some((i) => i.total < 0) && <small>占比以净额为正的分类之和为基准。</small>}
        </>
      ) : (
        <Empty Icon={ChartPie} title="记下花费后查看分布" />
      )}
    </div>
  )
}
export function Report() {
  const { t, show } = useWay()
  const cost = sum(t.expenses),
    n = days(t).length
  const { count, diff } = reconcile(t)
  const leftDays = onDay(t) ? span(today(), t.end) + 1 : n
  const data = ['pre', ...days(t), 'trip'].map((d) => ({
    d,
    total: sum(t.expenses.filter((e) => e.date === d)),
  }))
  const max = Math.max(...data.map((x) => Math.abs(x.total)), 1)
  const top = t.expenses
    .filter((e) => value(e) > 0)
    .sort((a, b) => value(b) - value(a))
    .slice(0, 3)
  return (
    <div className="report">
      <div className="spread inline section-heading">
        <h2>花费统计</h2>
        <button className="pill inline" onClick={() => show({ type: 'export' })}>
          <Download size={16} />
          导出旅程
        </button>
      </div>
      <div className="report-stats">
        <div>
          <small>{label(t)}</small>
          <b>{money(cost)}</b>
        </div>
        <div>
          <small>日均 · {n} 天</small>
          <b>{money(Math.round(cost / n))}</b>
        </div>
        <div>
          <small>{t.mode === 'family' ? '人均参考' : t.budget ? '预算使用' : '已记笔数'}</small>
          <b>
            {t.mode === 'family'
              ? money(Math.round(cost / t.people))
              : t.budget
                ? ((100 * cost) / t.budget).toFixed(1) + '%'
                : t.expenses.length + ' 笔'}
          </b>
        </div>
      </div>
      <Watch />
      {t.budget > 0 && t.budget > cost && t.end >= today() && (
        <div className="forecast">
          <span>剩下 {leftDays} 天，按预算每天还可用</span>
          <b>{money(Math.floor((t.budget - cost) / leftDays))}</b>
        </div>
      )}
      <div className="report-grid">
        <Breakdown />
        <div className="column">
          <div className="card daily-chart">
            <h3>每日花费</h3>
            {data.map(({ d, total }) => (
              <button
                className="bar-row"
                key={d}
                onClick={() => show({ type: 'filter', filter: 'day:' + d, title: dayText(t, d) })}
              >
                <span>{short(d)}</span>
                <div className="track">
                  <i
                    style={{
                      width: (Math.abs(total) / max) * 100 + '%',
                      background: total < 0 ? '#e5a959' : '',
                    }}
                  />
                </div>
                <strong>{money(total, 0)}</strong>
              </button>
            ))}
          </div>
          {!!top.length && (
            <div className="card">
              <h3>最大三笔</h3>
              {top.map((e) => (
                <ExpenseRow key={e.id} e={e} date />
              ))}
            </div>
          )}
          <button className="card settle-link" onClick={() => show({ type: 'settle' })}>
            <HandCoins size={21} />
            同行垫付与结算<span>{t.expenses.filter((e) => balance(e)).length} 笔待结清</span>
            <ChevronRight size={16} />
          </button>
          <div className="card note-card">
            <h3>对账</h3>
            <p>
              支出 {money(sum(t.expenses.filter((e) => e.kind === 'cost')))}，退款{' '}
              {money(-sum(t.expenses.filter((e) => e.kind === 'refund')))}。{count} 笔待补，
              {t.expenses.filter((e) => e.kind === 'transfer').length}{' '}
              笔不计入。日均按整个旅程的净支出计算，含行前与全程。
            </p>
            {diff !== null && (
              <p>
                原始合计 {money(t.reference!)}。
                {diff === 0
                  ? '明细与原账相符。'
                  : '明细比原账' + (diff > 0 ? '多' : '少') + money(Math.abs(diff)) + '。'}
              </p>
            )}
            <button className="text-btn inline" onClick={() => show({ type: 'trip', trip: t })}>
              {diff === null ? '设置原始合计' : '修改对账金额'}
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
export function TripList({ small = false }: { small?: boolean }) {
  const { book, show, choose } = useWay()
  const [q, search] = useState('')
  const real = book.trips.filter((i) => !i.demo)
  const list = book.trips
    .filter((i) => i.name.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(!!a.demo) - Number(!!b.demo) || b.start.localeCompare(a.start))
  return (
    <div className={'journeys ' + (small ? 'small' : '')}>
      <div className="inline spread section-heading">
        <h2>{small ? '切换旅程' : '我的旅程'}</h2>
        <button className="pill inline" onClick={() => show({ type: 'trip', trip: newTrip() })}>
          <Plus size={16} />
          新建旅程
        </button>
      </div>
      {!small && (
        <div className="trip-totals">
          <div>
            <Route />
            <small>旅行</small>
            <b>{real.length} 趟</b>
          </div>
          <div>
            <CalendarDays />
            <small>累计</small>
            <b>{real.reduce((s, i) => s + days(i).length, 0)} 天</b>
          </div>
          <div>
            <Wallet />
            <small>账面合计</small>
            <b>
              {money(
                real.reduce((s, i) => s + sum(i.expenses), 0),
                0,
              )}
            </b>
          </div>
        </div>
      )}
      {!small && (
        <div className="inline spread import-hint">
          <small>示例不计入统计 · 账本仅存本机</small>
          <button className="inline text-btn" onClick={() => show({ type: 'settings' })}>
            <ArrowLeftRight size={16} />
            备份与导入
          </button>
        </div>
      )}
      {book.trips.length > 4 && (
        <div className="search">
          <Search size={17} />
          <input
            type="search"
            placeholder="搜索旅程"
            value={q}
            onChange={(v) => search(v.target.value)}
          />
        </div>
      )}
      <div className="trip-grid">
        {list.map((t) => (
          <article key={t.id} className={'trip-entry ' + (t.id === book.active ? 'active' : '')}>
            <button type="button" className="select-trip" onClick={() => choose(t.id)}>
              <img src={cover(t)} alt="" />
              <div className="grow">
                <b>{t.name}</b>
                <small>{dates(t)}</small>
                <div className="inline spread">
                  <span>{t.demo ? '示例' : onDay(t) ? '旅行中' : scope(t)}</span>
                  <strong>{money(sum(t.expenses))}</strong>
                </div>
              </div>
              {t.id === book.active && (
                <span className="selected">
                  <Check size={15} />
                </span>
              )}
            </button>
            <button
              className="mini-edit"
              aria-label={'编辑' + t.name}
              onClick={() => show({ type: 'trip', trip: t })}
            >
              <Pencil size={16} />
            </button>
          </article>
        ))}
      </div>
      {list.length === 0 && (
        <Empty Icon={Star} title={q ? '没有找到这趟旅程' : '从一趟新旅行开始'}>
          <button className="primary" onClick={() => show({ type: 'trip', trip: newTrip() })}>
            新建旅程
          </button>
        </Empty>
      )}
      {small && (
        <button className="secondary wide" onClick={() => show({ type: 'settings' })}>
          从备份导入
        </button>
      )}
    </div>
  )
}
