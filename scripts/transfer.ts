/**
 * Produce a standalone local QR viewer from a backup. No server or API.
 * Usage: npx tsx scripts/transfer.ts INPUT.json OUTPUT.html APP_URL
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, relative } from 'node:path'
import QRCode from 'qrcode'
import { encodeTripCodes } from '../src/sequence'
import { backupSchema } from '../src/model'

const [file, output, link] = process.argv.slice(2)
if (!file || !output || !link) throw Error('请提供备份、输出路径与安装地址')
const url = new URL(link)
if (
  url.protocol !== 'https:' ||
  url.search ||
  url.hash ||
  !/^https:\/\/[a-zA-Z0-9._~/-]+$/.test(url.href)
)
  throw Error('请使用 HTTPS 安装地址')
if (!relative(process.cwd(), resolve(output)).startsWith('..'))
  throw Error('含有个人账目的文件请保存到项目仓库外')
const { trips } = backupSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
const codes = await encodeTripCodes(trips)
function bitmap(value: string) {
  const m = QRCode.create(value, { errorCorrectionLevel: 'L' }).modules
  const bits = Buffer.alloc(Math.ceil(m.data.length / 8))
  for (let i = 0; i < m.data.length; i++) if (m.data[i]) bits[i >> 3] |= 1 << (i % 8)
  return { width: m.size, data: bits.toString('base64') }
}
const bitmaps = codes.map(bitmap)
const art = 'data:image/webp;base64,' + readFileSync('public/covers/rail.webp').toString('base64')
const logo = 'data:image/png;base64,' + readFileSync('public/icon-180.png').toString('base64')
const appCode = await QRCode.toDataURL(url.href, { margin: 3, width: 490, errorCorrectionLevel: 'Q' })
const template = readFileSync('scripts/transfer.html', 'utf8')
const values: Record<string, string> = {
  art,
  logo,
  appCode,
  url: url.href,
  frames: JSON.stringify(bitmaps),
  count: String(trips.length),
  expenses: String(trips.reduce((s, t) => s + t.expenses.length, 0)),
  number: String(codes.length),
}
writeFileSync(
  output,
  template.replace(/@@(\w+)@@/g, (_, key) => values[key]),
  { flag: 'wx' },
)
console.log('已在本机生成安装与传账页，共 ' + codes.length + ' 张码。')
