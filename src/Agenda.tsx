import { useState } from 'react'
import {
  Check,
  ChevronRight,
  Backpack,
  Plus,
  Wallet,
  Trash2,
  Link2,
  CalendarDays,
  PencilLine,
  Clock,
  NotebookPen,
} from 'lucide-react'
import {
  periods,
  periodOf,
  orderPlans,
  days,
  short,
  span,
  week,
  plans,
  dayText,
  shift,
  uid,
  upsert,
  money,
  value,
  focusDay,
  packBasics,
  packAbroad,
  keys,
  sum,
  type Plan,
  type Trip,
} from './model'
import { DateOptions, DayStrip, Empty, Field, Sheet, Toggle, planIcons, useWay, ExpenseRow } from './ui'
export function activePlans(t: Trip, date: string) {
  return t.plans.filter((p) => p.date <= date && p.end >= date).sort(orderPlans)
}
export function PackLink() {
  const { t, show } = useWay()
  const done = t.pack.filter((x) => x.done).length
  return (
    <button className="pack-link inline" onClick={() => show({ type: 'pack' })}>
      <Backpack size={19} />
      行前清单
      {t.pack.length > 0 && (
        <span>
          {done}/{t.pack.length}
        </span>
      )}
      <ChevronRight size={14} />
    </button>
  )
}
function Stop({ p, date }: { p: Plan; date: string }) {
  const { t, show, expense, update } = useWay()
  const Icon = planIcons[p.type]
  const entries = t.expenses.filter((e) => e.link === p.id)
  const continuing = p.date !== date
  const status = continuing
    ? date === p.end
      ? p.type === 'stay'
        ? '退房'
        : '到达'
      : p.type === 'stay'
        ? '续住'
        : '途中'
    : p.time || periodOf(p)
  return (
    <article className={'stop ' + (p.done ? 'done' : '')}>
      <div className="timepoint">
        <b>{status || plans[p.type]}</b>
        <small>{p.end !== p.date && !continuing ? '至 ' + short(p.end) : p.until}</small>
      </div>
      <div className="timeline-icon">
        <span>
          <Icon size={18} />
        </span>
      </div>
      <div className="grow">
        <button type="button" className="plan-summary" onClick={() => show({ type: 'plan', entry: p })}>
          <b>{p.title}</b>
          {p.note && <p>{p.note}</p>}
          {p.actual && <small>实际到达 {p.actual}</small>}
        </button>
        <div className="inline wrap plan-actions">
          {entries.map((e) => (
            <button className="chip" key={e.id} onClick={() => show({ type: 'expense', entry: e })}>
              <Link2 size={12} />
              {e.kind === 'pending' ? '待补' : e.kind === 'transfer' ? '不计入' : money(value(e), 0)}
            </button>
          ))}
          <button type="button" onClick={() => expense(date, p.id)} className="inline green">
            <Plus size={14} />
            {entries.length ? '再记' : '记账'}
          </button>
        </div>
      </div>
      <button
        aria-label={p.done ? '标为未完成' : '完成行程'}
        aria-pressed={p.done}
        className="tick"
        type="button"
        onClick={() =>
          update(
            { ...t, plans: upsert(t.plans, { ...p, done: !p.done }) },
            p.done ? '已重新打开' : '已完成行程',
            true,
          )
        }
      >
        <span className={'box ' + (p.done ? 'on' : '')}>{p.done && <Check size={14} />}</span>
      </button>
    </article>
  )
}
export function Schedule({ date, compact = false }: { date: string; compact?: boolean }) {
  const { t, addPlan } = useWay()
  const stops = activePlans(t, date)
  return (
    <section className={'schedule ' + (compact ? 'compact' : '')}>
      <div className="spread inline section-top">
        <h3>
          {short(date)}
          <span>
            {week(date)} · 第 {span(t.start, date) + 1} 天
          </span>
        </h3>
        <button type="button" className="text-btn inline" onClick={() => addPlan(date)}>
          <Plus size={16} />
          行程
        </button>
      </div>
      {stops.map((p) => (
        <Stop key={p.id} date={date} p={p} />
      ))}
      {!stops.length && (
        <Empty title="这天还没安排" tip="记一句想去的地方，也可以填航班和酒店。" Icon={CalendarDays}>
          <button className="pill" onClick={() => addPlan(date)}>
            添加行程
          </button>
        </Empty>
      )}
    </section>
  )
}
export function Agenda() {
  const { day, t, addPlan, show } = useWay()
  const list = day === 'all' ? days(t) : [day === 'pre' || day === 'trip' ? focusDay(t) : day]
  const done = t.plans.filter((p) => p.done).length
  return (
    <div className="agenda">
      <div className="spread inline section-heading">
        <h2>每日行程</h2>
        <PackLink />
      </div>
      <DayStrip agenda />
      <div className="spread inline agenda-top">
        <small>
          共 {t.plans.length} 个安排 · 已完成 {done} 个
        </small>
        <button className="pill inline" onClick={() => addPlan()}>
          <Plus size={16} />
          添加行程
        </button>
      </div>
      {t.memo && (
        <button className="memo" onClick={() => show({ type: 'trip', trip: t })}>
          <NotebookPen size={18} />
          <span>{t.memo}</span>
          <PencilLine size={14} />
        </button>
      )}
      {list.map((date) => (
        <Schedule date={date} key={date} />
      ))}
    </div>
  )
}
export function PlanForm({ initial }: { initial: Plan }) {
  const { show, t, update, setDay, day, expense } = useWay()
  const [p, set] = useState(initial)
  const [error, warn] = useState('')
  const patch = (changes: Partial<Plan>) => {
    set((prev) => ({ ...prev, ...changes }))
    warn('')
  }
  const existing = t.plans.some((i) => i.id === p.id)
  const linked = t.expenses.filter((e) => e.link === p.id)
  const close = () => {
    if (p === initial || confirm('放弃本次编辑？')) show(null)
  }
  async function save(add = false) {
    if (!p.title.trim()) return warn('请写下行程名称')
    if (p.end < p.date) return warn('结束日期不能早于开始日期')
    if (p.end === p.date && p.time && p.until && p.until < p.time && p.type !== 'flight')
      return warn('如果跨夜，请选择次日结束')
    const item = { ...p, title: p.title.trim() }
    if (await update({ ...t, plans: upsert(t.plans, item) }, '行程已保存')) {
      if (day !== 'all') setDay(item.date)
      if (add) expense(item.date, item.id)
    }
  }
  return (
    <Sheet
      title={existing ? '编辑行程' : '添加行程'}
      close={close}
      action={
        <button className="text-btn" onClick={() => save()}>
          保存
        </button>
      }
    >
      <div className="form-pad">
        <div className="inline wrap plan-type">
          {keys(plans).map((k) => {
            const Icon = planIcons[k]
            return (
              <button
                key={k}
                type="button"
                aria-pressed={k === p.type}
                className="pill inline"
                onClick={() =>
                  patch({
                    type: k,
                    ...(k === 'stay' && p.end === p.date && p.date < t.end
                      ? { end: shift(p.date, 1) }
                      : {}),
                  })
                }
              >
                <Icon size={16} />
                {plans[k]}
              </button>
            )
          })}
        </div>
        <Field
          label={
            p.type === 'stay'
              ? '酒店 / 民宿'
              : p.type === 'flight' || p.type === 'rail'
                ? '起点 → 终点 / 班次'
                : '想做什么？'
          }
        >
          <input
            maxLength={160}
            value={p.title}
            placeholder="可以只写一句话"
            onChange={(v) => patch({ title: v.target.value })}
          />
        </Field>
        <div className="pair">
          <Field label={p.type === 'stay' ? '入住' : '日期'}>
            <select
              value={p.date}
              onChange={(v) => {
                const d = v.target.value,
                  newEnd = shift(d, span(p.date, p.end))
                patch({ date: d, end: newEnd <= t.end ? newEnd : t.end })
              }}
            >
              <DateOptions trip={t} />
            </select>
          </Field>
          <Field label={p.type === 'stay' ? '离店' : '结束日期'}>
            <select value={p.end} onChange={(v) => patch({ end: v.target.value })}>
              {days(t)
                .filter((d) => d >= p.date)
                .map((d) => (
                  <option value={d} key={d}>
                    {d === p.date ? '当天' : dayText(t, d)}
                  </option>
                ))}
            </select>
          </Field>
        </div>
        {!p.time && (
          <div className="inline wrap plan-type">
            {periods.map((k) => (
              <button
                type="button"
                key={k}
                className="pill"
                aria-pressed={p.period === k}
                onClick={() => patch({ period: p.period === k ? undefined : k })}
              >
                {k}
              </button>
            ))}
          </div>
        )}
        <div className="pair">
          <Field label="开始时间（可选）">
            <input
              type="time"
              value={p.time}
              onChange={(v) => patch({ time: v.target.value, period: undefined })}
            />
          </Field>
          <Field label="结束时间（可选）">
            <input type="time" value={p.until} onChange={(v) => patch({ until: v.target.value })} />
          </Field>
        </div>
        {(['flight', 'ride', 'rail'].includes(p.type) || p.actual) && (
          <Field label="实际到达时间（可选）">
            <input type="time" value={p.actual} onChange={(v) => patch({ actual: v.target.value })} />
          </Field>
        )}
        <Field label="补充说明">
          <textarea
            rows={3}
            maxLength={8000}
            placeholder="路线、房型、到店提示、游玩感受…"
            value={p.note}
            onChange={(v) => patch({ note: v.target.value })}
          />
        </Field>
        <Toggle label="已完成" active={p.done} change={() => patch({ done: !p.done })} />
        {!!linked.length && (
          <div>
            <small>
              已关联 {linked.length} 笔 · {money(sum(linked))} · 修改行程不会更改账目日期
            </small>
            {linked.map((e) => (
              <ExpenseRow key={e.id} e={e} />
            ))}
          </div>
        )}
        {error && (
          <div role="alert" className="field-error">
            {error}
          </div>
        )}
        <div className="pair">
          <button className="secondary" onClick={() => save()}>
            <Clock size={17} />
            仅存行程
          </button>
          <button className="primary" onClick={() => save(true)}>
            <Wallet size={17} />
            保存并记账
          </button>
        </div>
        {existing && (
          <button
            className="danger inline"
            onClick={() => {
              if (confirm('删除该行程？已关联的费用会保留在账本。'))
                update(
                  {
                    ...t,
                    plans: t.plans.filter((i) => i.id !== p.id),
                    expenses: t.expenses.map((e) => (e.link === p.id ? { ...e, link: '' } : e)),
                  },
                  '已删除行程',
                )
            }}
          >
            <Trash2 size={16} />
            删除行程
          </button>
        )}
      </div>
    </Sheet>
  )
}
export function Packing() {
  const { t, book, update, expense, show, notify } = useWay()
  const [text, set] = useState('')
  const [editing, edit] = useState(false)
  const done = t.pack.filter((i) => i.done).length
  const add = async (list: string[]) => {
    const extra = Array.from(
      new Set(list.map((s) => s.trim()).filter((s) => s && !t.pack.some((i) => i.title === s))),
    ).map((title) => ({ title, id: uid(), done: false }))
    if (!extra.length) return notify('没有新的清单项')
    if (await update({ ...t, pack: [...t.pack, ...extra] }, '已添加 ' + extra.length + ' 项', true))
      set('')
  }
  const others = book.trips.filter((i) => i.id !== t.id && i.pack.length)
  return (
    <Sheet
      title="行前清单"
      action={
        <button className="text-btn" onClick={() => edit(!editing)}>
          {editing ? '完成' : '管理'}
        </button>
      }
    >
      <div className="form-pad">
        <div className="inline spread">
          <b>{t.name}</b>
          <span>
            {done} / {t.pack.length}
          </span>
        </div>
        <div className="track">
          <i style={{ width: (100 * done) / (t.pack.length || 1) + '%' }} />
        </div>
        <form
          className="inline"
          onSubmit={(v) => {
            v.preventDefault()
            if (text.trim()) add([text])
          }}
        >
          <input
            maxLength={160}
            placeholder="添加要带的物品…"
            aria-label="清单项目"
            value={text}
            onChange={(v) => set(v.target.value)}
          />
          <button className="primary" type="submit">
            添加
          </button>
        </form>
        <div className="inline wrap">
          <button className="pill" onClick={() => add(packBasics)}>
            ＋ 常用物品
          </button>
          <button className="pill" onClick={() => add(packAbroad)}>
            ＋ 出国必备
          </button>
          {!!others.length && (
            <label className="pill currency">
              沿用旧清单
              <select
                value=""
                aria-label="沿用旧清单"
                onChange={(v) => {
                  const old = others.find((i) => i.id === v.target.value)
                  if (old) add(old.pack.map((i) => i.title))
                }}
              >
                <option value="">选择旅程</option>
                {others.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div>
          {t.pack.map((i) => {
            const linked = t.expenses.filter((e) => e.link === i.id)
            return (
              <div className="pack-item" key={i.id}>
                <Toggle
                  label={i.title}
                  active={i.done}
                  change={() =>
                    update({ ...t, pack: upsert(t.pack, { ...i, done: !i.done }) }, '清单已更新', true)
                  }
                />
                {editing ? (
                  <>
                    <button
                      className="circle"
                      aria-label="修改物品"
                      onClick={() => {
                        const name = prompt('修改清单项', i.title)?.trim()
                        if (name)
                          update({ ...t, pack: upsert(t.pack, { ...i, title: name }) }, '已修改', true)
                      }}
                    >
                      <PencilLine size={17} />
                    </button>
                    <button
                      className="circle danger"
                      aria-label="移除物品"
                      onClick={() =>
                        update(
                          {
                            ...t,
                            pack: t.pack.filter((k) => k.id !== i.id),
                            expenses: t.expenses.map((e) => (e.link === i.id ? { ...e, link: '' } : e)),
                          },
                          '已移除，相关账目保留',
                          true,
                        )
                      }
                    >
                      <Trash2 size={17} />
                    </button>
                  </>
                ) : linked.length ? (
                  <button
                    className="pill inline"
                    onClick={() => show({ type: 'filter', filter: 'link:' + i.id, title: i.title })}
                  >
                    <Link2 size={14} />
                    {money(sum(linked), 0)}
                  </button>
                ) : (
                  <button className="pill inline" onClick={() => expense('pre', i.id)}>
                    <Plus size={14} />
                    记账
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </Sheet>
  )
}
