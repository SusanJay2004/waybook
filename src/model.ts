import { z } from 'zod'

export const themes = {
  rail: '湘南电车',
  bay: '海湾落日',
  valley: '雪山秋色',
  canal: '江南水巷',
  fuji: '樱花富士',
  paris: '塞纳河畔',
  lake: '湖畔春色',
}
export const modes = { solo: '独自出发', family: '家人同行', friends: '朋友同行' }
export const shares = { full: '全额记', split: '多人均分', mine: '已是人均', custom: '自定份额' }
export const cats = {
  food: '美食',
  drink: '饮品',
  ride: '市内交通',
  stay: '住宿',
  ticket: '门票',
  shop: '购物',
  flight: '机票',
  rail: '火车',
  coach: '大巴',
  play: '体验',
  prep: '行前',
  other: '其他',
}
export const plans = {
  spot: '游玩',
  food: '用餐',
  stay: '住宿',
  flight: '航班',
  rail: '火车',
  ride: '交通',
  other: '随记',
}
export const currencies = {
  CNY: '人民币',
  JPY: '日元',
  HKD: '港币',
  MOP: '澳门元',
  TWD: '新台币',
  KRW: '韩元',
  USD: '美元',
  EUR: '欧元',
  GBP: '英镑',
  SGD: '新加坡元',
  MYR: '林吉特',
  THB: '泰铢',
  VND: '越南盾',
  IDR: '印尼盾',
  PHP: '菲律宾比索',
  AUD: '澳元',
  NZD: '新西兰元',
  CAD: '加元',
  CHF: '瑞士法郎',
  AED: '迪拉姆',
  TRY: '土耳其里拉',
  RUB: '卢布',
  INR: '卢比',
  NOK: '挪威克朗',
  SEK: '瑞典克朗',
  DKK: '丹麦克朗',
  ISK: '冰岛克朗',
  MVR: '拉菲亚',
  LKR: '斯里兰卡卢比',
  KZT: '坚戈',
  EGP: '埃及镑',
  KHR: '瑞尔',
  LAK: '基普',
  NPR: '尼泊尔卢比',
  ZAR: '兰特',
  BRL: '雷亚尔',
  MXN: '墨西哥比索',
  QAR: '卡塔尔里亚尔',
}
export type Cat = keyof typeof cats
export type Currency = keyof typeof currencies
export const packBasics = [
  '身份证 / 护照',
  '车票与酒店确认单',
  '学生证等优惠证件',
  '手机、充电器、充电线',
  '充电宝',
  '换洗衣物',
  '洗漱用品',
  '纸巾与常备药',
  '雨伞 / 雨衣',
]
export const packAbroad = [
  '签证及入境材料',
  '保险单离线备份',
  '境外流量卡',
  '转换插头',
  '外币现金 / 银行卡',
  '行李牌',
]
export const keys = <T extends object>(obj: T) => Object.keys(obj) as (keyof T)[]
export const uid = () => crypto.randomUUID()
export const cover = (t: Trip) => t.photo || './covers/' + t.cover + '.webp'
export const pad = (n: number) => String(n).padStart(2, '0')
export const today = () => {
  const d = new Date()
  return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-')
}
const stamp = (date: string) => Date.parse(date + 'T00:00:00Z')
export const shift = (date: string, n: number) =>
  new Date(stamp(date) + n * 86400000).toISOString().slice(0, 10)
export const span = (a: string, b: string) => Math.round((stamp(b) - stamp(a)) / 86400000)
export const days = (t: Pick<Trip, 'start' | 'end'>) =>
  Array.from({ length: Math.min(367, span(t.start, t.end) + 1) }, (_, i) => shift(t.start, i))
export const short = (d: string) =>
  d === 'pre' ? '行前' : d === 'trip' ? '全程' : d.slice(5).replace('-', '.')
export const week = (d: string) => '周' + '日一二三四五六'[new Date(stamp(d)).getUTCDay()]
export const dates = (t: Trip) =>
  t.start.slice(0, 4) +
  '.' +
  short(t.start) +
  (t.start === t.end
    ? ''
    : ' – ' + (t.start.slice(0, 4) === t.end.slice(0, 4) ? '' : t.end.slice(0, 4) + '.') + short(t.end))
export const onDay = (t: Trip) => t.start <= today() && t.end >= today()
export const focusDay = (t: Trip) => (onDay(t) ? today() : t.start)
export const dayText = (t: Trip, date: string) =>
  date === 'pre'
    ? '临行准备'
    : date === 'trip'
      ? '全程费用'
      : '第 ' + (1 + span(t.start, date)) + ' 天 · ' + short(date) + ' ' + week(date)
export const dayOrder = (date: string) => (date === 'pre' ? '0' : date === 'trip' ? '9' : date)
export const byDay = (a: { date: string; time: string }, b: typeof a) =>
  dayOrder(a.date).localeCompare(dayOrder(b.date)) || a.time.localeCompare(b.time)
export const fmt = (n: number, digits = 2) =>
  (n / 100).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: 2 })
export const money = (n: number, digits = 2) =>
  (n < 0 ? '−' : '') + '¥' + fmt(Math.abs(n), n % 100 ? 2 : digits)
export const numeric = (v: number) => String(v / 100)
export const isFx = (code: Currency) => code !== 'CNY'
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/)
const date = z.iso
  .date()
  .refine((d) => d >= '1900-01-01' && d <= '2200-12-31', '日期需在 1900 至 2200 年之间')
const time = z.union([z.literal(''), z.iso.time({ precision: -1 })])
const expDate = z.union([date, z.literal('pre'), z.literal('trip')])
const name = z.string().trim().min(1, '请填写名称').max(160, '名称最多 160 字')
const note = z.string().max(8000, '备注最多 8000 字')
const group = z.int().min(1).max(999)
const minor = z.int().min(0).max(999999999999)
const rate = z
  .string()
  .regex(/^\d{1,5}(\.\d{1,8})?$/, '请填正确的汇率，最多 8 位小数')
  .refine((v) => Number(v) > 0, '汇率须大于 0')
const fields = z.object({
  id,
  date: expDate,
  time,
  title: name,
  cat: z.enum(keys(cats)),
  note,
  kind: z.enum(['cost', 'refund', 'pending', 'transfer']),
  amount: minor,
  currency: z.enum(keys(currencies)),
  rate,
  share: z.enum(keys(shares)),
  count: group,
  part: minor,
  paid: z.enum(['settled', 'owe', 'lent']),
  who: z.string().max(80),
  link: id.or(z.literal('')),
})
const entry = fields
  .refine((e) => e.share !== 'split' || e.count >= 2, '均分人数至少为 2')
  .refine((e) => e.share !== 'custom' || e.part <= e.amount, '自己的份额不能超过原价')
  .refine((e) => e.currency !== 'CNY' || e.rate === '1', '人民币汇率须为 1')
  .refine(
    (e) =>
      e.paid === 'settled' ||
      (e.kind === 'cost' && (e.paid !== 'lent' || ['split', 'custom'].includes(e.share))),
    '请检查垫付方式',
  )
  .refine((e) => e.kind !== 'pending' || e.amount === 0, '待补金额请留空')
  .refine((e) => Number.isSafeInteger(value(e)) && Math.abs(value(e)) <= 999999999999, '折算金额过大')

export const periods = ['清晨', '上午', '中午', '下午', '傍晚', '晚上'] as const
const plan = z.object({
  id,
  date,
  end: date,
  time,
  period: z.enum(periods).optional(),
  until: time,
  actual: time,
  type: z.enum(keys(plans)),
  title: name,
  note,
  done: z.boolean(),
})
const item = z.object({ id, title: name, done: z.boolean() })
export type Expense = z.infer<typeof fields>
export type Plan = z.infer<typeof plan>
const anchors = ['06:00', '09:00', '12:00', '14:00', '17:00', '19:00']
export function periodOf(p: Plan) {
  return p.period ?? periods.find((k) => p.note.startsWith(k) || p.title.startsWith(k))
}
export function orderPlans(a: Plan, b: Plan) {
  const key = (p: Plan) => p.time || anchors[periods.findIndex((x) => x === periodOf(p))] || '99:99'
  return a.date.localeCompare(b.date) || key(a).localeCompare(key(b))
}
export type Item = z.infer<typeof item>
const unique = (arr: { id: string }[]) => new Set(arr.map((i) => i.id)).size === arr.length
export const tripSchema = z
  .object({
    id,
    name,
    start: date,
    end: date,
    people: group,
    mode: z.enum(keys(modes)),
    cover: z.enum(keys(themes)),
    photo: z
      .string()
      .max(1200000)
      .regex(/^data:image\/(?:jpeg|webp);base64,[A-Za-z0-9+/]+=*$/)
      .optional(),
    budget: minor,
    currency: z.enum(keys(currencies)),
    rate,
    memo: note,
    reference: minor.optional(),
    demo: z.boolean().optional(),
    expenses: z.array(entry).max(30000),
    plans: z.array(plan).max(5000),
    pack: z.array(item).max(1000),
  })
  .refine((t) => t.end >= t.start && span(t.start, t.end) < 366, '旅程为 1 至 366 天，请检查起止日期')
  .refine((t) => (t.mode === 'solo' ? t.people === 1 : t.people >= 2), '结伴出游至少 2 人')
  .refine((t) => t.currency !== 'CNY' || t.rate === '1', '人民币汇率须为 1')
  .refine((t) => unique([...t.expenses, ...t.plans, ...t.pack]), '记录编号重复')
  .refine(
    (t) =>
      t.expenses.every(
        (e) => ['pre', 'trip'].includes(e.date) || (e.date >= t.start && e.date <= t.end),
      ) && t.plans.every((p) => p.date >= t.start && p.end >= p.date && p.end <= t.end),
    '有记录超出旅程日期，请先调整日期或移动记录',
  )
  .refine((t) => {
    const ids = new Set([...t.plans, ...t.pack].map((i) => i.id))
    return t.expenses.every((e) => !e.link || ids.has(e.link))
  }, '关联的行程或清单不存在')
  .refine(
    (t) => t.expenses.reduce((s, e) => s + Math.abs(value(e)), 0) < Number.MAX_SAFE_INTEGER,
    '超出账本金额范围',
  )
export const backupSchema = z.object({
  format: z.literal('waybook-1'),
  trips: z.array(tripSchema).max(1000).refine(unique, '旅程编号重复'),
})
export type Trip = z.infer<typeof tripSchema>
export type Book = { trips: Trip[]; active: string }
export function newTrip(): Trip {
  return {
    id: uid(),
    name: '',
    start: today(),
    end: shift(today(), 2),
    mode: 'solo',
    people: 1,
    budget: 0,
    cover: 'rail',
    currency: 'CNY',
    rate: '1',
    memo: '',
    expenses: [],
    plans: [],
    pack: [],
  }
}
export function blank(t: Trip, date: string, link = ''): Expense {
  const p = t.plans.find((i) => i.id === link),
    k = t.pack.find((i) => i.id === link)
  const cat = p ? (p.type === 'spot' ? 'ticket' : p.type) : k ? 'prep' : 'food'
  const now = new Date()
  const time = date === today() ? pad(now.getHours()) + ':' + pad(now.getMinutes()) : ''
  return {
    id: uid(),
    date,
    time: p?.time || time,
    cat,
    kind: 'cost',
    amount: 0,
    currency: t.currency,
    rate: t.rate,
    part: 0,
    title: p?.title || k?.title || '',
    paid: 'settled',
    count: Math.max(2, t.people),
    share: t.mode === 'friends' && cat === 'stay' ? 'split' : t.mode === 'friends' ? 'mine' : 'full',
    note: '',
    who: '',
    link,
  }
}
export function changeDates(t: Trip, start: string, end: string, relative: boolean): Trip {
  if (!relative || t.start === start) return { ...t, start, end }
  const diff = span(t.start, start)
  const move = (d: string) => (d === 'pre' || d === 'trip' ? d : shift(d, diff))
  return {
    ...t,
    start,
    end,
    plans: t.plans.map((p) => ({ ...p, date: move(p.date), end: move(p.end) })),
    expenses: t.expenses.map((e) => ({ ...e, date: move(e.date) })),
  }
}
export function upsert<T extends { id: string }>(arr: T[], item: T) {
  return arr.some((i) => i.id === item.id)
    ? arr.map((i) => (i.id === item.id ? item : i))
    : [...arr, item]
}

// Integer fractions keep the original bill, exchange and division exact until the final cent.
function rounded(n: bigint, d: bigint) {
  return Number((2n * n + d) / (2n * d))
}
function decimal(s: string) {
  const [a, b = ''] = s.split('.')
  return [BigInt(a + b), 10n ** BigInt(b.length)] as const
}
export function calculate(input: string) {
  const s = input.trim().replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-')
  if (s.length > 64 || !/^\d+(?:\.\d{0,2})?(?:[+*/-]\d+(?:\.\d{0,2})?)*$/.test(s))
    throw Error('请填完整金额，每项最多两位小数')
  let total = 0n,
    den = 1n,
    num = 0n,
    base = 1n
  for (const [, op, numStr] of ('+' + s).matchAll(/([+*/-])(\d+(?:\.\d*)?)/g)) {
    const [x, y] = decimal(numStr)
    if (op === '*') {
      num *= x
      base *= y
    } else if (op === '/') {
      if (!x) throw Error('除数不能为零')
      num *= y
      base *= x
    } else {
      total = total * base + num * den
      den *= base
      num = op === '-' ? -x : x
      base = y
    }
  }
  total = total * base + num * den
  den *= base
  if (total < 0n) throw Error('负数请用退款记录')
  const result = rounded(total * 100n, den)
  if (result > 999999999999) throw Error('金额过大')
  return result
}
function scaled(e: Expense, fx: boolean) {
  const str = fx ? e.rate : '1'
  if (
    !/^\d{1,5}(\.\d{1,8})?$/.test(str) ||
    Number(str) <= 0 ||
    !Number.isSafeInteger(e.amount) ||
    !Number.isSafeInteger(e.part) ||
    !Number.isInteger(e.count) ||
    e.count < 1
  )
    return NaN
  const [n, d] = decimal(str)
  return rounded(
    BigInt(e.share === 'custom' ? e.part : e.amount) * n,
    d * BigInt(e.share === 'split' ? e.count : 1),
  )
}
export const portion = (e: Expense) => scaled(e, false)
export function value(e: Expense) {
  if (e.kind === 'pending' || e.kind === 'transfer') return 0
  return scaled(e, true) * (e.kind === 'refund' ? -1 : 1)
}
export const balance = (e: Expense) =>
  e.kind !== 'cost' || e.paid === 'settled' ? 0 : e.paid === 'owe' ? -portion(e) : e.amount - portion(e)
export const sum = (entries: Expense[]) => entries.reduce((a, e) => a + value(e), 0)
export const label = (t: Trip) => (t.mode === 'family' ? '全家花费' : '我的花费')
export const scope = (t: Trip) => (t.mode === 'solo' ? '独自出发' : t.people + ' 人 · ' + modes[t.mode])
export const shareInfo = (e: Expense) =>
  e.share === 'split'
    ? fmt(e.amount, 0) + ' ÷ ' + e.count + ' 人'
    : e.share === 'custom'
      ? '个人份额 / ' + fmt(e.amount, 0)
      : shares[e.share]
export const expenseLabel = (e: Expense) =>
  e.kind === 'pending'
    ? '待补'
    : e.kind === 'transfer'
      ? '不计入'
      : e.kind === 'refund'
        ? '退款'
        : e.amount === 0
          ? '零元'
          : '支出'
export function groups(rows: Expense[]) {
  return keys(cats)
    .map((cat) => {
      const all = rows.filter((x) => x.cat === cat && ['cost', 'refund'].includes(x.kind))
      return { cat, count: all.length, total: sum(all) }
    })
    .filter((x) => x.count)
    .sort((a, b) => b.total - a.total)
}
export function reconcile(t: Trip) {
  const count = t.expenses.filter((e) => e.kind === 'pending').length
  const diff = t.reference === undefined ? null : sum(t.expenses) - t.reference
  return { count, diff }
}
