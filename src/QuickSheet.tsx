import { useState } from 'react'
import { ArrowRight, Check, ChevronLeft } from 'lucide-react'
import { parseLines, type QuickItem } from './quick'
import { sum, money, keys, cats, short, value, shareInfo, expenseLabel, type Cat } from './model'
import { Sheet, Field, Toggle, DateOptions, useWay } from './ui'

export function QuickSheet() {
  const { t, day, setDay, update, show } = useWay()
  const [date, setDate] = useState(day === 'all' ? t.start : day)
  const [text, setText] = useState('')
  const [preview, showPreview] = useState<ReturnType<typeof parseLines>>()
  const rows = preview?.rows || []
  const selected = rows.filter((x) => x.selected).map((x) => x.entry)
  const [problem, setProblem] = useState('')
  const example = '早餐 28\n酒店 900 /3人\n咖啡 19.5\n门票 待补\n退款 改签 36'
  const close = () => {
    if (!text.trim() || confirm('退出并放弃这批未保存的内容？')) show(null)
  }
  function modify(item: QuickItem, data: Partial<QuickItem>) {
    if (preview) showPreview({ ...preview, rows: rows.map((x) => (x === item ? { ...x, ...data } : x)) })
  }
  function parse() {
    if (!text.trim()) return setProblem('先写下要记的项目')
    if (text.length > 16000 || text.split('\n').length > 200)
      return setProblem('请分批粘贴，每次最多 200 行、16000 字')
    const res = parseLines(text, t, date)
    setProblem('')
    showPreview(res)
  }
  async function save() {
    if (
      await update({ ...t, expenses: [...t.expenses, ...selected] }, '已添加 ' + selected.length + ' 笔')
    ) {
      setDay(new Set(selected.map((x) => x.date)).size === 1 ? selected[0].date : 'all')
    }
  }
  return (
    <Sheet
      title="批量速记"
      close={close}
      action={
        preview ? (
          <button className="text-btn" disabled={!selected.length} onClick={save}>
            记入
          </button>
        ) : undefined
      }
    >
      <div className="form-pad">
        {!preview ? (
          <>
            <div className="notice">
              一行一笔，按人民币记。分摊写「/3人」，不写就按原额。可从备忘录粘贴，提交前逐笔确认。
            </div>
            <Field label="起始记账日">
              <select value={date} onChange={(e) => setDate(e.target.value)}>
                <DateOptions trip={t} all />
              </select>
            </Field>
            <Field label="项目和金额">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={example}
                rows={7}
                maxLength={16000}
              />
            </Field>
            <small>
              日期请单独一行，如「{short(t.start)}
              」或「行前」「全程」。小计、换汇和外币请单独处理。每次最多 200 行。
            </small>
            {problem && <div className="field-error">{problem}</div>}
            <button className="primary wide" onClick={parse}>
              预览明细
              <ArrowRight size={18} />
            </button>
          </>
        ) : (
          <>
            <div className="inline spread">
              <button className="inline text-btn" onClick={() => showPreview(undefined)}>
                <ChevronLeft size={16} />
                修改内容
              </button>
              <b>
                已选 {selected.length} 笔 · {money(sum(selected))}
              </b>
            </div>
            {!!preview.skipped.length && (
              <div className="skip">
                <b>以下 {preview.skipped.length} 行不计入</b>
                {preview.skipped.map(({ raw, reason }, i) => (
                  <p key={i}>
                    {raw} · {reason}
                  </p>
                ))}
              </div>
            )}
            {!rows.length && <p className="explain">没有识别到可记入的明细。返回后试试「咖啡 25」。</p>}
            {rows.map((x) => {
              const e = x.entry
              return (
                <div className="quick-item" key={e.id}>
                  <div className="inline spread">
                    <Toggle
                      label={e.title}
                      active={x.selected}
                      change={() => modify(x, { selected: !x.selected })}
                    />
                    <strong>{e.kind === 'pending' ? '待补' : money(value(e))}</strong>
                  </div>
                  <div className="inline spread">
                    <small>
                      {short(e.date)} · {expenseLabel(e)} · {shareInfo(e)}
                      {x.duplicate && <b className="warn"> · 疑似重复</b>}
                    </small>
                    <select
                      aria-label={e.title + '分类'}
                      value={e.cat}
                      onChange={(ev) => modify(x, { entry: { ...e, cat: ev.target.value as Cat } })}
                    >
                      {keys(cats).map((c) => (
                        <option value={c} key={c}>
                          {cats[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )
            })}
            <button className="primary" disabled={!selected.length} onClick={save}>
              <Check size={17} />
              确认记入 {selected.length} 笔
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}
