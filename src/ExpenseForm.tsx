import { useRef, useState, type KeyboardEvent } from 'react'
import {
  ChevronDown,
  ChevronUp,
  CalendarDays,
  Delete,
  Trash2,
  Copy,
  ArrowRight,
  Check,
  SlidersHorizontal,
} from 'lucide-react'
import {
  type Currency,
  type Expense,
  keys,
  calculate,
  fmt,
  money,
  numeric,
  currencies,
  cats,
  shares,
  isFx,
  balance,
  value,
  upsert,
  uid,
  focusDay,
  blank,
} from './model'
import { Field, DateOptions, Sheet, Stepper, Badge, useWay } from './ui'

const kinds = { cost: '支出', refund: '退款', pending: '待补', transfer: '不计入' }
export function CurrencyOptions() {
  return (
    <>
      {keys(currencies).map((c) => (
        <option key={c} value={c}>
          {c} · {currencies[c]}
        </option>
      ))}
    </>
  )
}
export function RateField({
  code,
  rate,
  change,
}: {
  code: Currency
  rate: string
  change: (v: string) => void
}) {
  return (
    <div className="inline rate">
      <span>1 {code} = </span>
      <input
        aria-label="折合人民币"
        placeholder="填汇率"
        value={rate}
        inputMode="decimal"
        onChange={(ev) => change(ev.target.value)}
      />
      <span>元人民币</span>
    </div>
  )
}
function keypad(input: string, key: string) {
  if (key === 'C') return ''
  if (key === '←') return input.slice(0, -1)
  if (input.length >= 64) return input
  if (/[+\-×÷]/.test(key)) return input.replace(/[+\-×÷]+$/, '').replace(/\.$/, '') + key
  const last = input.split(/[+\-×÷]/).pop() || ''
  if (key === '.') return last.includes('.') ? input : input + (last ? '' : '0') + '.'
  if (last.includes('.') && last.split('.')[1].length >= 2) return input
  if (last === '0') return input.slice(0, -1) + key
  return input + key
}
export function ExpenseForm({ initial }: { initial: Expense }) {
  const { t, show, update, notify, day, setDay } = useWay()
  const existing = t.expenses.some((e) => e.id === initial.id)
  const [e, set] = useState(initial)
  const [input, enter] = useState(
    (existing || initial.amount > 0) && initial.kind !== 'pending' ? numeric(initial.amount) : '',
  )
  const [part, setPart] = useState(initial.part ? numeric(initial.part) : '')
  const [manual, setManual] = useState(existing || !!initial.amount)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')
  const [touched, touch] = useState(!existing && !initial.amount)
  const [repeat, again] = useState(false)
  const [allowDuplicate, allow] = useState(false)
  const [dirty, setDirty] = useState(false)
  const display = useRef<HTMLButtonElement>(null)
  function patch(data: Partial<Expense>) {
    setDirty(true)
    setError('')
    allow(false)
    set((x) => ({ ...x, ...data }))
  }
  function selectMoney(currency: Currency) {
    const rate =
      currency === 'CNY'
        ? '1'
        : t.expenses
            .slice()
            .reverse()
            .find((x) => x.currency === currency)?.rate || (currency === t.currency ? t.rate : '')
    patch({ currency, rate })
  }
  function selectCat(cat: Expense['cat']) {
    const auto = blank(t, e.date)
    patch({
      cat,
      ...(manual ? {} : { share: t.mode === 'friends' && cat === 'stay' ? 'split' : auto.share }),
    })
  }
  function applyKey(key: string) {
    touch(true)
    setDirty(true)
    setError('')
    allow(false)
    enter((s) => keypad(!touched && /^[\d.]$/.test(key) ? '' : s, key))
    requestAnimationFrame(() => {
      if (display.current) display.current.scrollLeft = display.current.scrollWidth
    })
  }
  function onKey(event: KeyboardEvent) {
    if (
      ['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement).tagName) ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return
    const k = event.key
    if (k === 'Enter' && event.target instanceof HTMLDialogElement) {
      event.preventDefault()
      void save()
      return
    }
    if (pending) return
    if (/^[\d.+\-*/]$/.test(k) || k === 'Backspace' || k === 'Delete') {
      event.preventDefault()
      applyKey(k === 'Backspace' ? '←' : k === 'Delete' ? 'C' : k === '*' ? '×' : k === '/' ? '÷' : k)
    }
  }
  const pending = e.kind === 'pending',
    excluded = e.kind === 'transfer',
    canLend = e.share === 'split' || e.share === 'custom'
  let problem = ''
  const item = { ...e, title: e.title.trim() || cats[e.cat], who: e.who.trim(), rate: e.rate.trim() }
  try {
    item.amount = pending ? 0 : calculate(input)
    item.part = e.share === 'custom' && !pending && !excluded ? calculate(part) : 0
    if (item.part > item.amount) problem = '自己的份额超过了账单总额'
  } catch (x) {
    problem = (x as Error).message
  }
  if (!/^\d{1,5}(\.\d{1,8})?$/.test(item.rate) || Number(item.rate) <= 0)
    problem = '请填写有效汇率，最多 8 位小数'
  if (item.kind !== 'cost' || (item.paid === 'lent' && !canLend) || !item.amount) item.paid = 'settled'
  if (excluded) item.share = 'full'
  if (pending && problem) {
    item.rate = '1'
    item.currency = 'CNY'
    problem = ''
  }
  if (item.paid === 'settled' && e.paid !== 'settled') item.who = ''
  const converted = value(item)
  const close = () => {
    if (!dirty || confirm('放弃这次未保存的编辑？')) show(null)
  }
  async function save() {
    if (!pending && !input) return setError('输入金额，或选择「待补」。免费项目可以填 0。')
    if (problem) return setError(problem)
    if (
      !existing &&
      !allowDuplicate &&
      t.expenses.some(
        (x) =>
          x.date === item.date &&
          x.title === item.title &&
          x.currency === item.currency &&
          x.amount === item.amount &&
          x.kind === item.kind &&
          x.cat === item.cat,
      )
    ) {
      allow(true)
      return setError('当天有同名同价记录。如确实是另一笔，再点一次保存。')
    }
    const another = !existing && repeat
    const ok = await update(
      { ...t, expenses: upsert(t.expenses, item) },
      existing
        ? '已更新账目'
        : pending
          ? '已放入待补'
          : excluded
            ? '已记录，未计入合计'
            : '已记 ' + money(converted),
      another,
    )
    if (ok) {
      if (day !== 'all' && day !== item.date) setDay(item.date)
      if (another) {
        set({ ...blank(t, item.date), currency: item.currency, rate: item.rate })
        enter('')
        setPart('')
        setManual(false)
        touch(true)
        setMore(false)
        allow(false)
        setError('')
        setDirty(false)
      }
    }
  }
  function duplicate() {
    const date = ['trip', 'pre'].includes(day) ? day : day === 'all' ? focusDay(t) : day
    const other = {
      ...e,
      id: uid(),
      date,
      time: blank(t, date).time,
      link: '',
      paid: 'settled' as const,
      who: '',
      amount: input && !problem ? item.amount : e.amount,
      part: item.part,
    }
    show({ type: 'expense', entry: other })
    notify('已复制到新账目，保存后生效')
  }
  const modeText =
    e.share === 'split'
      ? '账单总额'
      : e.share === 'custom'
        ? '账单总额'
        : e.share === 'mine'
          ? '我的金额'
          : '金额'
  return (
    <Sheet
      title={existing ? '编辑账目' : '记一笔'}
      close={close}
      className="bill-sheet"
      onKeyDown={onKey}
      action={
        <button className="text-btn" onClick={save}>
          {allowDuplicate ? '确认保存' : '保存'}
        </button>
      }
    >
      <div className="bill-body">
        <div className="inline spread">
          <label className="select-link">
            <CalendarDays size={16} />
            <select
              aria-label="记账日期"
              value={e.date}
              onChange={(v) => patch({ date: v.target.value })}
            >
              <DateOptions trip={t} all />
            </select>
            <ChevronDown size={14} />
          </label>
          <div className="segments tiny">
            {keys(kinds).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={k === e.kind}
                onClick={() => patch({ kind: k })}
              >
                {kinds[k]}
              </button>
            ))}
          </div>
        </div>
        {!pending ? (
          <>
            <div className="amount-line">
              <label className="currency">
                {e.currency}
                <ChevronDown size={14} />
                <select
                  aria-label="记账币种"
                  value={e.currency}
                  onChange={(v) => selectMoney(v.target.value as Currency)}
                >
                  <CurrencyOptions />
                </select>
              </label>
              <button
                type="button"
                title="点选金额可重新输入"
                className={'amount-display ' + (!input ? 'zero ' : '') + (!touched ? 'highlight' : '')}
                aria-label={modeText}
                ref={display}
                onClick={() => touch(!touched)}
              >
                {input || '0.00'}
              </button>
            </div>
            {isFx(e.currency) && (
              <RateField code={e.currency} rate={e.rate} change={(rate) => patch({ rate })} />
            )}
          </>
        ) : (
          <p className="explain">先记下项目，知道金额后把「待补」改为「支出」。</p>
        )}
        <div className="categories">
          {keys(cats).map((cat) => (
            <button type="button" key={cat} aria-pressed={cat === e.cat} onClick={() => selectCat(cat)}>
              <Badge cat={cat} size={20} />
              <span>{cats[cat]}</span>
            </button>
          ))}
        </div>
        <div className="title-input">
          <input
            aria-label="消费项目"
            placeholder={'这笔' + cats[e.cat] + '记点什么？（选填）'}
            maxLength={160}
            value={e.title}
            onChange={(v) => patch({ title: v.target.value })}
            onKeyDown={(v) => {
              if (v.key === 'Enter' && !v.nativeEvent.isComposing) v.currentTarget.blur()
            }}
          />
          <button
            type="button"
            className={'inline ' + (more ? 'green' : '')}
            onClick={() => setMore(!more)}
            aria-expanded={more}
          >
            <SlidersHorizontal size={15} />
            更多{more ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>
        </div>
        {!pending && !excluded && (
          <>
            <div className="segments share">
              {keys(shares).map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={k === e.share}
                  onClick={() => {
                    setManual(true)
                    patch({ share: k })
                  }}
                >
                  {shares[k]}
                </button>
              ))}
            </div>
            <div className="share-detail inline spread">
              {e.share === 'split' ? (
                <Stepper count={e.count} change={(count) => patch({ count })} />
              ) : e.share === 'custom' ? (
                <label>
                  我的份额{' '}
                  <input
                    inputMode="decimal"
                    placeholder={e.currency}
                    value={part}
                    onChange={(v) => {
                      setPart(v.target.value)
                      patch({})
                    }}
                  />
                </label>
              ) : (
                <span>
                  {e.share === 'mine'
                    ? '已折算，不再均分'
                    : t.mode === 'family'
                      ? '全家按实付记录'
                      : '按输入金额记录'}
                </span>
              )}
              <strong>
                {e.kind === 'refund' ? '冲减' : '计入'} {problem ? '—' : money(Math.abs(converted))}
              </strong>
            </div>
          </>
        )}
        {excluded && <p className="explain">只留流水，不计入花费。适合已逐笔记账的换汇、充值等。</p>}
        {more && (
          <div className="detail-fields">
            {e.kind === 'cost' && (
              <>
                <Field label="谁先付的钱？">
                  <select
                    value={canLend || e.paid !== 'lent' ? e.paid : 'settled'}
                    onChange={(v) => patch({ paid: v.target.value as Expense['paid'] })}
                  >
                    <option value="settled">无往来 / 已结清</option>
                    {canLend && <option value="lent">我先垫全款 · 待收</option>}
                    <option value="owe">同伴先付 · 待付我的份额</option>
                  </select>
                </Field>
                {item.paid !== 'settled' && (
                  <Field
                    label={
                      (balance(item) > 0 ? '待收 ' : '待付 ') +
                      item.currency +
                      ' ' +
                      fmt(Math.abs(balance(item)))
                    }
                  >
                    <input
                      placeholder="同行人或群组（选填）"
                      value={e.who}
                      maxLength={80}
                      onChange={(v) => patch({ who: v.target.value })}
                    />
                  </Field>
                )}
              </>
            )}
            <div className="pair">
              <Field label="时间">
                <input type="time" value={e.time} onChange={(v) => patch({ time: v.target.value })} />
              </Field>
              <Field label="关联行程 / 准备">
                <select value={e.link} onChange={(v) => patch({ link: v.target.value })}>
                  <option value="">无关联</option>
                  {[...t.plans, ...t.pack].map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="备注">
              <textarea
                rows={2}
                maxLength={8000}
                placeholder="如积分兑换、朋友请客、改签费…"
                value={e.note}
                onChange={(v) => patch({ note: v.target.value })}
              />
            </Field>
          </div>
        )}
        {existing && !more && e.note && (
          <button onClick={() => setMore(true)} className="sub-note">
            {e.note}
          </button>
        )}
        {error && (
          <p role="alert" className="field-error">
            {error}
          </p>
        )}
        {!pending && (
          <div className="keypad">
            {['7', '8', '9', '←', '4', '5', '6', '+', '1', '2', '3', '−', '.', '0', 'C', '×', '÷'].map(
              (k) => (
                <button
                  key={k}
                  type="button"
                  className={/[0-9.]/.test(k) ? 'digit' : 'operator'}
                  onClick={() => applyKey(k === '−' ? '-' : k)}
                  aria-label={k === '←' ? '退格' : k === 'C' ? '清空' : k}
                >
                  {k === '←' ? <Delete size={21} /> : k}
                </button>
              ),
            )}
            <button type="button" className="save-key" onClick={save}>
              <Check size={19} />
              {allowDuplicate ? '再次确认' : repeat ? '保存，再记一笔' : '保存账目'}
            </button>
          </div>
        )}
        {pending && (
          <button className="primary wide" onClick={save}>
            存入待补
            <ArrowRight size={18} />
          </button>
        )}
        {existing ? (
          <div className="spread inline bottom-line">
            <button
              type="button"
              className="danger inline"
              onClick={() => {
                if (confirm('删除「' + initial.title + '」这笔记录？'))
                  update({ ...t, expenses: t.expenses.filter((x) => x.id !== initial.id) }, '已删除账目')
              }}
            >
              <Trash2 size={16} />
              删除
            </button>
            <button className="green inline" type="button" onClick={duplicate}>
              <Copy size={16} />
              再记一笔相同的
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={'repeat ' + (repeat ? 'green' : '')}
            aria-pressed={repeat}
            onClick={() => again(!repeat)}
          >
            <span className={'box ' + (repeat ? 'on' : '')}>{repeat && <Check size={13} />}</span>
            连续记账
          </button>
        )}
      </div>
    </Sheet>
  )
}
