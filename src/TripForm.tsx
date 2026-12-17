import { useRef, useState } from 'react'
import {
  UsersRound,
  UserRound,
  Heart,
  ImagePlus,
  Check,
  Trash2,
  Copy,
  ChevronDown,
  CalendarDays,
} from 'lucide-react'
import {
  type Trip,
  type Currency,
  type Item,
  keys,
  changeDates,
  shift,
  days,
  span,
  uid,
  calculate,
  numeric,
  tripSchema,
  themes,
  modes,
  today,
  upsert,
  packBasics,
} from './model'
import { scaleCover } from './export'
import { CurrencyOptions, RateField } from './ExpenseForm'
import { Sheet, Toggle, Field, Stepper, useWay } from './ui'

const People = { solo: UserRound, family: Heart, friends: UsersRound }
function asTemplate(t: Trip): Trip {
  const copy = changeDates(t, today(), shift(today(), span(t.start, t.end)), true)
  return {
    ...copy,
    id: uid(),
    demo: false,
    name: '',
    expenses: [],
    reference: undefined,
    memo: '',
    pack: copy.pack.map((i) => ({ ...i, done: false })),
    plans: copy.plans.map((p) => ({ ...p, actual: '', done: false })),
  }
}
export function TripForm({ initial }: { initial: Trip }) {
  const { book, commit, go, setDay, show, notify } = useWay()
  const editing = book.trips.some((x) => x.id === initial.id)
  const [t, set] = useState(initial)
  const [budget, setBudget] = useState(t.budget ? numeric(t.budget) : '')
  const [ref, setRef] = useState(t.reference === undefined ? '' : numeric(t.reference))
  const [start, setStart] = useState(t.start)
  const [end, setEnd] = useState(t.end)
  const [relative, preserve] = useState(true)
  const [basics, addBasics] = useState(false)
  const [problem, setProblem] = useState('')
  const [dirty, touch] = useState(false)
  const [imageLoading, load] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  function patch(p: Partial<Trip>) {
    touch(true)
    setProblem('')
    set((s) => ({ ...s, ...p }))
  }
  const changeStart = (d: string) => {
    setStart(d)
    touch(true)
    if (
      d &&
      start &&
      end &&
      relative &&
      span(start, end) >= 0 &&
      d.length === 10 &&
      d.slice(0, 4) >= '1900' &&
      d.slice(0, 4) <= '2200'
    )
      setEnd(shift(d, span(start, end)))
    else if (d > end) setEnd(d)
  }
  function pickFriends(mode: Trip['mode']) {
    patch({ mode, people: mode === 'solo' ? 1 : Math.max(2, t.people) })
  }
  async function save() {
    if (!t.name.trim()) return setProblem('给这趟旅行起个名字吧')
    if (!start || !end || span(start, end) < 0 || span(start, end) > 365)
      return setProblem('请检查起止日期，支持 1 至 366 天')
    try {
      const pack: Item[] = basics
        ? packBasics.map((title) => ({ title, id: uid(), done: false }))
        : t.pack
      const result = tripSchema.safeParse({
        ...changeDates(t, start, end, relative),
        pack,
        name: t.name.trim(),
        budget: budget ? calculate(budget) : 0,
        reference: ref ? calculate(ref) : undefined,
      })
      if (!result.success) return setProblem(result.error.issues[0].message)
      const trip = result.data
      if (
        await commit(
          { trips: editing ? upsert(book.trips, trip) : [trip, ...book.trips], active: t.id },
          editing ? '旅程已更新' : '已创建「' + trip.name + '」',
        )
      ) {
        setDay(start <= today() && end >= today() ? today() : start)
        go('ledger')
      }
    } catch (x) {
      setProblem((x as Error).message)
    }
  }
  const close = () => {
    if (!dirty || confirm('放弃本次修改？')) show(null)
  }
  return (
    <Sheet
      title={editing ? '编辑旅程' : '新建旅程'}
      close={close}
      action={
        <button className="text-btn" disabled={imageLoading} onClick={save}>
          {editing ? '保存' : '创建'}
        </button>
      }
    >
      <div className="form-pad">
        {t.demo && <div className="notice">这是一趟体验用的示例旅程，和你的正式账本分开统计。</div>}
        <Field label="旅程名称">
          <input
            placeholder="例如，大理的风和洱海"
            maxLength={48}
            value={t.name}
            onChange={(v) => patch({ name: v.target.value })}
          />
        </Field>
        <div className="pair">
          <Field label="出发">
            <input
              type="date"
              min="1900-01-01"
              max="2200-12-31"
              value={start}
              onChange={(v) => changeStart(v.target.value)}
            />
          </Field>
          <Field label="返回">
            <input
              type="date"
              min={start}
              max="2200-12-31"
              value={end}
              onChange={(v) => {
                setEnd(v.target.value)
                touch(true)
              }}
            />
          </Field>
        </div>
        {(editing || t.plans.length > 0) && (
          <Toggle
            active={relative}
            label="改出发日时，行程和账目一起平移"
            change={() => preserve(!relative)}
          />
        )}
        <div className="spread inline">
          <b>和谁一起去？</b>
          {start && end && end >= start && (
            <small className="inline">
              <CalendarDays size={15} />
              {span(start, end) + 1} 天 {span(start, end)} 晚
            </small>
          )}
        </div>
        <div className="mode-select">
          {keys(modes).map((m) => {
            const Icon = People[m]
            return (
              <button key={m} type="button" aria-pressed={m === t.mode} onClick={() => pickFriends(m)}>
                <Icon size={20} />
                {modes[m]}
              </button>
            )
          })}
        </div>
        <div className="inline spread">
          <small>
            {t.mode === 'friends'
              ? '住宿默认均分，其余默认已是人均。'
              : t.mode === 'family'
                ? '按全家实付记，不自动除人数。'
                : '按实际花费记账。'}
            每笔都能改。
          </small>
          {t.mode !== 'solo' && <Stepper count={t.people} change={(people) => patch({ people })} />}
        </div>
        <Field label={(t.mode === 'family' ? '全家' : '个人') + '预算 · 人民币（选填）'}>
          <input
            inputMode="decimal"
            placeholder="不设上限"
            value={budget}
            onChange={(v) => {
              setBudget(v.target.value)
              touch(true)
            }}
          />
        </Field>
        <div className="spread inline">
          <b>封面</b>
          <button className="text-btn inline" type="button" onClick={() => picker.current?.click()}>
            <ImagePlus size={17} />
            {imageLoading ? '处理中…' : '选照片'}
          </button>
        </div>
        <div className="covers">
          {keys(themes).map((c) => (
            <button
              key={c}
              type="button"
              aria-label={themes[c]}
              aria-pressed={t.cover === c && !t.photo}
              onClick={() => patch({ cover: c, photo: undefined })}
            >
              <img src={'./covers/' + c + '.webp'} alt="" />
              {t.cover === c && !t.photo && <Check size={19} />}
            </button>
          ))}
          {t.photo ? (
            <div className="picked">
              <img src={t.photo} alt="自己的照片" />
              <Check size={19} />
            </div>
          ) : (
            <button type="button" aria-label="上传封面" onClick={() => picker.current?.click()}>
              <ImagePlus size={23} />
            </button>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          hidden
          accept="image/*"
          onChange={async (v) => {
            const f = v.target.files?.[0]
            v.target.value = ''
            if (!f) return
            load(true)
            try {
              patch({ photo: await scaleCover(f) })
            } catch {
              notify('照片读取失败，请换一张 JPG 或 PNG')
            } finally {
              load(false)
            }
          }}
        />
        {!editing && !t.pack.length && (
          <Toggle
            label="加入常用行前清单（证件、充电器等）"
            active={basics}
            change={() => {
              addBasics(!basics)
              touch(true)
            }}
          />
        )}
        <details open={t.currency !== 'CNY' || t.reference !== undefined || !!t.memo}>
          <summary>
            外币、旅程备注与对账 <ChevronDown size={17} />
          </summary>
          <Field label="默认记账币种（历史费用不变）">
            <select
              value={t.currency}
              onChange={(v) => {
                const currency = v.target.value as Currency
                patch({
                  currency,
                  rate: currency === 'CNY' ? '1' : currency === initial.currency ? initial.rate : '',
                })
              }}
            >
              <CurrencyOptions />
            </select>
          </Field>
          {t.currency !== 'CNY' && (
            <RateField code={t.currency} rate={t.rate} change={(rate) => patch({ rate })} />
          )}
          <Field label="旅程备注">
            <textarea
              rows={3}
              placeholder="想去的地方、预约提醒…"
              maxLength={8000}
              value={t.memo}
              onChange={(v) => patch({ memo: v.target.value })}
            />
          </Field>
          <Field label="对账用的原始合计 · 人民币（选填）">
            <input
              inputMode="decimal"
              placeholder="用于和明细进行对比，不计入支出"
              value={ref}
              onChange={(v) => {
                setRef(v.target.value)
                touch(true)
              }}
            />
          </Field>
        </details>
        {problem && (
          <div className="field-error" role="alert">
            {problem}
          </div>
        )}
        <button className="primary wide" disabled={imageLoading} onClick={save}>
          <Check size={19} />
          {editing ? '保存修改' : '开始旅程'}
        </button>
        {editing && (
          <div className="inline spread bottom-line">
            <button
              className="inline danger"
              onClick={async () => {
                if (
                  !confirm(
                    '删除「' +
                      initial.name +
                      '」和其中的 ' +
                      initial.expenses.length +
                      ' 笔账、' +
                      initial.plans.length +
                      ' 个行程？建议先导出备份。',
                  )
                )
                  return
                const trips = book.trips.filter((i) => i.id !== t.id)
                if (
                  await commit(
                    { trips, active: t.id === book.active ? trips[0]?.id || '' : book.active },
                    '旅程已删除',
                  )
                )
                  go('trips')
              }}
            >
              <Trash2 size={16} />
              删除旅程
            </button>
            <button
              type="button"
              className="inline green"
              onClick={() => show({ type: 'trip', trip: asTemplate(initial) })}
            >
              <Copy size={16} />
              沿用行程和清单（{days(initial).length} 天）
            </button>
          </div>
        )}
      </div>
    </Sheet>
  )
}
export function BudgetForm() {
  const { t, update } = useWay()
  const [value, set] = useState(t.budget ? numeric(t.budget) : '')
  const [error, warn] = useState('')
  return (
    <Sheet title="旅行预算">
      <div className="form-pad">
        <Field label={(t.mode === 'family' ? '全家' : '个人') + '预算 · 人民币'}>
          <input
            inputMode="decimal"
            placeholder="留空为不设预算"
            value={value}
            onChange={(v) => set(v.target.value)}
          />
        </Field>
        {error && <div className="field-error">{error}</div>}
        <button
          className="primary wide"
          onClick={() => {
            try {
              update({ ...t, budget: value ? calculate(value) : 0 }, '预算已更新')
            } catch {
              warn('金额格式有误')
            }
          }}
        >
          保存预算
        </button>
      </div>
    </Sheet>
  )
}
