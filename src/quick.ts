import { blank, days, calculate, type Trip, type Cat, type Expense } from './model'

const dictionary: [Cat, RegExp][] = [
  ['flight', /✈|机票|航班|飞机/],
  ['rail', /🚄|🚆|高铁|新干线|火车|动车|改签|[GDCZTK]\d{2,}/i],
  ['stay', /🏨|民宿|旅馆|酒店|住宿|房费|客栈|青旅|宾馆/],
  ['coach', /🚌|大巴|长途车/],
  ['ride', /🚗|🚕|🚇|🚲|🚙|地铁|公交|打车|网约车|滴滴|骑行|停车|油费|单车|出租车|租车|交通/],
  ['ticket', /🎫|门票|缆车|球票|景区票|入场券/],
  ['drink', /🥤|☕|咖啡|饮料|矿泉水|奶茶|果汁|星巴克|吃茶|茗|茶饮|^水$/],
  [
    'food',
    /🍚|🍕|🍪|🍰|🍜|🍣|🍔|🍖|🥘|餐|吃|饭|面馆|火锅|烧烤|小吃|外卖|甜品|麦当劳|食堂|寿司|水饺|甜点|早茶/,
  ],
  ['play', /🎨|游船|租赁|体验|乐园|游乐场|讲解器/],
  ['prep', /🎒|签证|保险|电话卡|转换插头|护照/],
  ['shop', /购物|伴手礼|纪念品|文创|买|服饰|衣服|🛍/],
]
export function guessCategory(title: string): Cat {
  return dictionary.find(([, rule]) => rule.test(title))?.[0] ?? 'other'
}
export type QuickItem = { entry: Expense; selected: boolean; duplicate: boolean }
type Skipped = { raw: string; reason: string }
export function parseLines(text: string, t: Trip, defaultDate: string) {
  const rows: QuickItem[] = [],
    skipped: Skipped[] = []
  let date = defaultDate
  const dates = days(t)
  for (const raw of text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)) {
    let s = raw
      .normalize('NFKC')
      .replace(/[💰\uFE0F]/gu, '')
      .trim()
    const skip = (reason: string) => skipped.push({ raw, reason })
    if (/^【?(?:行前|临行准备|行前准备)】?:?$/.test(s)) {
      date = 'pre'
      continue
    }
    if (/^【?全程(?:费用)?】?:?$/.test(s)) {
      date = 'trip'
      continue
    }
    const d = s.match(
      /^(?:🗓|📅)?\s*(?:(\d{4})[年./-])?(\d{1,2})[月./-](\d{1,2})(?:日)?(?:\s*\([^)]*\))?\s*:?$/u,
    )
    if (d) {
      date =
        dates.find(
          (day) =>
            (!d[1] || day.slice(0, 4) === d[1]) &&
            Number(day.slice(5, 7)) === Number(d[2]) &&
            Number(day.slice(8)) === Number(d[3]),
        ) || ''
      if (!date) skip('日期在旅程外，后续行请补正确日期')
      continue
    }
    if (!date) {
      skip('缺少有效日期')
      continue
    }
    if (/合计|汇总|小计|总计|总花|total|累计|预算|换汇|现金兑换|结清|还款/i.test(s)) {
      skip('小计或资金往来，避免重复')
      continue
    }
    if (/日元|日币|美金|美元|港币|港元|欧元|英镑|韩元|JPY|YEN|KRW|USD|HKD|EUR|THB|[$€£₩]/i.test(s)) {
      skip('含外币，请单笔填汇率')
      continue
    }
    const split = s.match(/(?:[÷/]|均分)\s*(\d{1,3})\s*人?$/)
    const per = /(?:\/人|每人|人均)$/.test(s)
    if (split || per) s = s.replace(/(?:(?:[÷/]|均分)\s*\d{1,3}\s*人?|\/人|每人|人均)$/, '').trim()
    const match = s.match(
      /^(.+?)(?:\s*[:¥]\s*¥?\s*|\s+)([0-9]+(?:\.\d{1,2})?(?:[+×*]\d+(?:\.\d{1,2})?)*|[?❓]|待补)\s*元?$/u,
    )
    if (!match || !match[1].trim() || /[:¥]\s*\d+|^\d+[.月/-]\d+(?!\d)/.test(match[1])) {
      skip('请分行填写日期和单笔金额')
      continue
    }
    const title = match[1]
      .trim()
      .replace(/[:¥]+$/, '')
      .trim()
    const pending = /[?❓]|待补/.test(match[2])
    if (!title || title.length > 160 || title.includes('¥')) {
      skip('项目名过长或含其他金额')
      continue
    }
    if (split && Number(split[1]) < 2) {
      skip('均分人数至少为 2')
      continue
    }
    if (/退款|退回|退票|返现|收入|报销/.test(title) && !/^退款/.test(title)) {
      skip('退款请在行首注明')
      continue
    }
    let amount = 0
    try {
      amount = pending ? 0 : calculate(match[2])
    } catch {
      skip('检查金额')
      continue
    }
    const e: Expense = {
      ...blank(t, date),
      title,
      cat: guessCategory(title),
      time: '',
      amount,
      currency: 'CNY',
      rate: '1',
      share: split ? 'split' : per || t.mode === 'friends' ? 'mine' : 'full',
      count: split ? Number(split[1]) : Math.max(2, t.people),
      kind: pending ? 'pending' : title.startsWith('退款') ? 'refund' : 'cost',
    }
    const similar = (x: Expense) =>
      x.date === date &&
      x.title === title &&
      x.amount === amount &&
      x.currency === e.currency &&
      x.kind === e.kind
    const duplicate = t.expenses.some(similar) || rows.some((x) => similar(x.entry))
    rows.push({ entry: e, duplicate, selected: !duplicate })
  }
  return { rows, skipped }
}
