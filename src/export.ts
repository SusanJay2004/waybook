import {
  backupSchema,
  type Trip,
  type Expense,
  dates,
  label,
  scope,
  dayText,
  money,
  sum,
  groups,
  cats,
  numeric,
  shares,
  expenseLabel,
  balance,
  byDay,
  days,
  cover,
  reconcile,
  orderPlans,
  periodOf,
  fmt,
  type Cat,
} from './model'

export function backup(trips: Trip[]) {
  return JSON.stringify(backupSchema.parse({ format: 'waybook-1', trips }), null, 2)
}
export async function readFile(file: File) {
  if (file.size > 64 * 1024 * 1024) throw Error('备份大于 64 MB，请分批导入')
  const data = backupSchema.safeParse(JSON.parse(await file.text()))
  if (!data.success || !data.data.trips.length)
    throw Error('请选择「沿途」导出的 JSON 备份，文件中需有有效旅程')
  return data.data.trips
}
export function getFile(name: string, body: string | Blob, mime: string) {
  return new File([body], name.replace(/[\\/:*?"<>|]/g, '_'), { type: mime })
}
export function download(file: File) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export async function sendFile(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return
    }
  }
  download(file)
}
const icons: Record<Cat, string> = {
  food: '🍜',
  stay: '🏨',
  drink: '🥤',
  flight: '✈️',
  rail: '🚄',
  ride: '🚕',
  ticket: '🎫',
  shop: '🛍️',
  coach: '🚌',
  prep: '🎒',
  play: '🎨',
  other: '📌',
}
const costText = (e: Expense) =>
  e.kind === 'pending'
    ? '待补'
    : (e.kind === 'transfer' ? '不计入 ' + e.currency + ' ' + numeric(e.amount) : money(sum([e]))) +
      (e.share === 'split'
        ? '（' + e.currency + ' ' + numeric(e.amount) + ' ÷ ' + e.count + ' 人）'
        : '')
export function memo(t: Trip) {
  const lines = [t.name, dates(t) + '  ·  ' + scope(t), label(t) + ' ' + money(sum(t.expenses))]
  if (t.pack.length)
    lines.push('', '🎒 临行准备', ...t.pack.map((k) => (k.done ? '☑ ' : '☐ ') + k.title))
  for (const date of ['pre', ...days(t), 'trip']) {
    const plans = t.plans.filter((p) => p.date === date).sort(orderPlans)
    const expenses = t.expenses.filter((p) => p.date === date).sort(byDay)
    if (!plans.length && !expenses.length) continue
    lines.push('', '🗓 ' + dayText(t, date) + '   ' + money(sum(expenses)))
    for (const p of plans) {
      lines.push(
        '▸ ' +
          [p.time || periodOf(p), p.end !== date ? p.end.slice(5) : '', p.until]
            .filter(Boolean)
            .join(' – ') +
          ' ' +
          p.title +
          (p.actual ? '（实际到达 ' + p.actual + '）' : ''),
      )
      if (p.note) lines.push('   ' + p.note)
    }
    for (const e of expenses)
      lines.push(icons[e.cat] + ' ' + e.title + '  ' + costText(e) + (e.note ? ' · ' + e.note : ''))
  }
  lines.push(
    '',
    '【分类合计】',
    ...groups(t.expenses).map((g) => icons[g.cat] + ' ' + cats[g.cat] + '  ' + money(g.total)),
    '',
    'Total  ' + money(sum(t.expenses)),
  )
  const { count, diff } = reconcile(t)
  if (count) lines.push('另有 ' + count + ' 笔金额待补')
  if (diff !== null) lines.push('原始合计 ' + money(t.reference!) + '，差额 ' + money(diff))
  if (t.memo) lines.push('', t.memo)
  return lines.join('\n')
}
function safeCSV(v: string | number) {
  if (typeof v === 'number') return String(v)
  return '"' + (/^[\s\uFEFF]*[=+@-]/.test(v) ? "'" : '') + v.replaceAll('"', '""') + '"'
}
export function csv(t: Trip) {
  const rows: (string | number)[][] = [
    [
      '旅程',
      '日期',
      '时间',
      '分类',
      '项目',
      '状态',
      '币种',
      '原始金额',
      '1 单位折人民币',
      '分摊方式',
      '均分人数',
      '自定份额',
      '计入人民币',
      '未结算原币（正应收负应付）',
      '同行人',
      '关联事项',
      '备注',
    ],
  ]
  for (const e of t.expenses.slice().sort(byDay))
    rows.push([
      t.name,
      e.date === 'pre' ? '行前' : e.date === 'trip' ? '全程' : e.date,
      e.time,
      cats[e.cat],
      e.title,
      expenseLabel(e),
      e.currency,
      e.kind === 'pending' ? '' : e.amount / 100,
      Number(e.rate),
      shares[e.share],
      e.share === 'split' ? e.count : '',
      e.share === 'custom' ? e.part / 100 : '',
      sum([e]) / 100,
      balance(e) / 100,
      e.who,
      [...t.plans, ...t.pack].find((i) => i.id === e.link)?.title || '',
      e.note,
    ])
  return '\uFEFF' + rows.map((r) => r.map(safeCSV).join(',')).join('\r\n')
}
export const palette: Record<Cat, string> = {
  food: '#ef8154',
  drink: '#c58a43',
  ride: '#3893ba',
  stay: '#7167b7',
  ticket: '#db6987',
  shop: '#a46198',
  flight: '#4283c1',
  rail: '#3a9a81',
  coach: '#5d83a0',
  play: '#e19b26',
  prep: '#7c9954',
  other: '#788482',
}
async function loadImage(src: string) {
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = reject
    img.src = src
  })
  return img
}
export async function scaleCover(file: File) {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImage(url)
    const c = document.createElement('canvas')
    c.width = 1400
    c.height = 600
    drawFill(c.getContext('2d')!, img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.82)
  } finally {
    URL.revokeObjectURL(url)
  }
}
function drawFill(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / img.width, h / img.height)
  ctx.drawImage(
    img,
    (img.width - w / scale) / 2,
    (img.height - h / scale) / 2,
    w / scale,
    h / scale,
    x,
    y,
    w,
    h,
  )
}
export async function postcard(t: Trip) {
  const rows = groups(t.expenses)
  const total = sum(t.expenses)
  const height = 940 + rows.length * 72
  const c = document.createElement('canvas')
  c.width = 1080
  c.height = height
  const ctx = c.getContext('2d')!
  const paint = (
    s: string,
    x: number,
    y: number,
    size = 32,
    bold = false,
    color = '#193b37',
    align: CanvasTextAlign = 'left',
    width = 900,
  ) => {
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.font =
      (bold ? 'bold ' : '') + size + 'px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif'
    let text = s
    while (ctx.measureText(text).width > width && text.length > 1)
      text = Array.from(text).slice(0, -2).join('') + '…'
    ctx.fillText(text, x, y)
  }
  ctx.fillStyle = '#fcf9ef'
  ctx.fillRect(0, 0, 1080, height)
  drawFill(ctx, await loadImage(cover(t)), 0, 0, 1080, 462)
  paint(t.name, 68, 558, 62, true)
  paint(dates(t) + '   /   ' + days(t).length + ' 天   /   ' + scope(t), 70, 618, 32, false, '#58736b')
  paint(label(t), 70, 729, 38, true)
  paint(money(total), 1010, 729, 69, true, '#087461', 'right', 640)
  ctx.setLineDash([9, 9])
  ctx.strokeStyle = '#a5b6aa'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(70, 784)
  ctx.lineTo(1010, 784)
  ctx.stroke()
  const max = Math.max(...rows.map((r) => r.total), 1)
  rows.forEach((g, i) => {
    const y = 850 + 72 * i
    paint(cats[g.cat], 70, y, 32, true)
    const w = (420 * Math.max(g.total, 0)) / max
    if (w) {
      ctx.fillStyle = palette[g.cat]
      ctx.beginPath()
      ctx.roundRect(245, y - 22, w, 16, 9)
      ctx.fill()
    }
    paint('¥ ' + fmt(g.total), 1010, y, 32, true, '#193b37', 'right', 320)
  })
  const pending = reconcile(t).count
  paint('沿途    /    WAYBOOK', 70, height - 54, 26, true, '#087461')
  paint(
    t.expenses.length + ' 笔' + (pending ? ' · ' + pending + ' 笔待补' : ''),
    1010,
    height - 54,
    27,
    false,
    '#58736b',
    'right',
  )
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(Error('生成失败'))), 'image/png'),
  )
}
