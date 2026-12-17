import { classics, destinations } from './cover-catalog'

export const defaultCover = 'depart'
export const destinationCount = Object.keys(destinations).length
export const gallery = {
  ...destinations,
  ...classics,
  depart: ['', '', '默认封面', '在路上', '出发 公路 自驾 旅行 露营车 纸飞机 default'],
}
export type CoverId = keyof typeof gallery
export const coverIds = Object.keys(gallery) as CoverId[]
export const coverPath = (id: CoverId) => './covers/' + id + '.webp'
export const coverName = (id: CoverId) => gallery[id][2]
export const coverScene = (id: CoverId) => gallery[id][3]
export const groups = [
  '全部',
  '收藏',
  '中国',
  '日本',
  '亚洲',
  '欧洲',
  '美洲',
  '大洋洲',
  '非洲',
  '经典',
] as const
export type CoverGroup = (typeof groups)[number]

const featured: CoverId[] = [
  'beijing',
  'hokkaido',
  'switzerland',
  'shanghai',
  'tokyo',
  'norway',
  'hongkong',
  'newyork',
  'dalian',
  'greece',
  'canada',
  'bali',
  'australia',
  'egypt',
]
const browse = [...featured, ...coverIds.filter((id) => id !== defaultCover && !featured.includes(id))]

export function browseCovers(group: CoverGroup, likes: CoverId[]) {
  if (group === '收藏') return likes
  if (group === '全部') return browse
  if (group === '经典') return coverIds.filter((id) => Object.hasOwn(classics, id))
  return coverIds.filter((id) => gallery[id][0] === group || gallery[id][1] === group)
}

// Common alternative spellings. A country term resolves to every scene in that country.
const regions: Record<string, string> = {
  亚洲: 'asia',
  欧洲: 'europe',
  美洲: 'americas',
  大洋洲: 'oceania',
  非洲: 'africa',
}
const countries: Record<string, string> = {
  中国: '国内 china zhongguo cn',
  日本: '日本国 japan nippon nihon riben jp',
  美国: '美利坚 美利坚合众国 america unitedstates unitedstatesofamerica usa us meiguo',
  加拿大: 'canada jianada',
  泰国: 'thailand taiguo',
  法国: '法兰西 france faguo',
  澳大利亚: '澳洲 australia aozhou aodaliya',
}
// prettier-ignore
const traditional: Record<string, string> = {
  臺: '台', 灣: '湾', 國: '国', 門: '门', 廣: '广', 東: '东', 連: '连', 歐: '欧', 區: '区', 亞: '亚',
  紐: '纽', 約: '约', 磯: '矶', 舊: '旧', 華: '华', 溫: '温', 頓: '顿', 維: '维', 達: '达', 圖: '图',
  蘭: '兰', 爾: '尔', 邁: '迈', 奧: '奥', 聖: '圣', 蘇: '苏', 長: '长', 風: '风', 盧: '卢', 鄉: '乡',
  羅: '罗', 濟: '济', 龍: '龙', 麗: '丽', 鐵: '铁', 麥: '麦', 鎮: '镇', 愛: '爱', 櫻: '樱', 橋: '桥',
  興: '兴', 慶: '庆', 內: '内', 島: '岛', 峽: '峡', 沖: '冲', 繩: '绳', 縄: '绳', 馬: '马', 來: '来',
  鎌: '镰', 韓: '韩', 廈: '厦', 賽: '赛', 雲: '云', 遼: '辽', 陽: '阳', 倫: '伦', 寧: '宁', 萬: '万',
  燈: '灯', 頭: '头', 園: '园', 館: '馆', 倉: '仓', 薩: '萨', 莊: '庄', 溝: '沟', 開: '开', 藍: '蓝',
  貓: '猫', 關: '关', 夢: '梦', 岡: '冈', 邊: '边', 饒: '饶', 銀: '银', 運: '运', 貢: '贡', 時: '时',
  閣: '阁', 氣: '气', 濱: '滨', 紅: '红', 樓: '楼',
}
function norm(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
    .replace(/[\u3400-\u9fff]/g, (c) => traditional[c] || c)
}
const terms = (value = '') => value.split(' ').map(norm).filter(Boolean)
// Index whole names first. A direct match for 印度 excludes 印度尼西亚 and 印度洋.
const index = new Map<string, CoverId[]>()
for (const id of coverIds) {
  const [region, country, name, scene, aliases] = gallery[id]
  const words = [
    name,
    scene,
    region,
    country,
    ...terms(regions[region]),
    ...terms(countries[country]),
    ...terms(aliases),
    ...(Object.hasOwn(classics, id) ? ['经典'] : []),
  ]
  for (const word of new Set(words.map(norm).filter(Boolean))) {
    const list = index.get(word) || []
    if (name === word) list.unshift(id)
    else list.push(id)
    index.set(word, list)
  }
}

// Match the longest place at each position. This keeps 京都 out of 东京都 and 西亚
// out of 印度尼西亚. Prefix buckets avoid scanning every keyword on every keystroke.
const prefixes = new Map<string, string[]>()
for (const word of index.keys()) {
  if (word.length < 2) continue
  const bucket = prefixes.get(word[0]) || []
  bucket.push(word)
  prefixes.set(word[0], bucket)
}
for (const words of prefixes.values()) words.sort((a, b) => b.length - a.length)

function itinerary(text: string, strict: boolean): CoverId[] {
  const result = new Set<CoverId>()
  let current: CoverId[] = []
  for (let i = 0; i < text.length;) {
    const word = prefixes.get(text[i])?.find((term) => {
      // Don't pick up short airport/country codes inside English trip names.
      if (
        !strict &&
        /^[a-z]{2,3}$/.test(term) &&
        /[a-z]/.test((text[i - 1] || '') + (text[i + term.length] || ''))
      )
        return false
      return text.startsWith(term, i)
    })
    if (!word) {
      if (strict && !(current.length && '省市县府区'.includes(text[i]))) return []
      i++
      continue
    }
    const hits = index.get(word)!
    // Narrow compound place names such as 日本小樽, combine separate stops like 东京大阪.
    const shared = current.filter((id) => hits.includes(id))
    if (shared.length) current = shared
    else {
      for (const id of current) result.add(id)
      current = hits
    }
    i += word.length
  }
  return [...new Set([...result, ...current])]
}

export function searchCovers(query: string): CoverId[] {
  const q = norm(query)
  if (!q) return query.trim() ? [] : browse
  const exact = index.get(q)
  if (exact) return exact
  const route = itinerary(q, true)
  if (route.length) return route
  const partial = new Set<CoverId>()
  for (const [word, matches] of index) {
    if (word.startsWith(q) || (q.length > 1 && word.includes(q))) {
      for (const id of matches) partial.add(id)
    }
  }
  return [...partial]
}

// Recommendations are local hints, never a write to the trip draft.
export function suggestCovers(title: string): CoverId[] {
  return itinerary(norm(title), false)
    .filter((id) => id !== defaultCover)
    .slice(0, 3)
}
