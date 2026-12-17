import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import sharp from 'sharp'
import { destinations } from '../src/cover-catalog'
import {
  browseCovers,
  coverIds,
  coverName,
  coverScene,
  coverPath,
  defaultCover,
  searchCovers,
  suggestCovers,
} from '../src/covers'
import { sample } from '../src/demo'
import { backupSchema, cover, newTrip, tripSchema } from '../src/model'

test('the catalog maps to distinct, valid wide WebPs and every name and scene is searchable', async () => {
  assert.ok(Object.keys(destinations).length >= 108)
  const names = new Set<string>()
  const hashes = new Set<string>()
  const files = readdirSync('public/covers').sort()
  assert.deepEqual(files, coverIds.map((id) => id + '.webp').sort())
  for (const id of coverIds) {
    const file = readFileSync('public/' + coverPath(id))
    const { width, height, format } = await sharp(file).metadata()
    assert.equal(format, 'webp')
    assert.ok(width >= 720 && height >= 292 && width / height > 1.8, id + ' ' + width + 'x' + height)
    hashes.add(createHash('sha256').update(file).digest('hex'))
    names.add(coverName(id))
    assert.ok(searchCovers(coverName(id)).includes(id), id)
    assert.ok(searchCovers(coverScene(id)).includes(id), id)
  }
  assert.equal(hashes.size, coverIds.length)
  assert.equal(names.size, coverIds.length)
  assert.deepEqual(new Set([...browseCovers('全部', []), defaultCover]), new Set(coverIds))
})
test('new trips and trips without artwork have a neutral default, all backup IDs and photos round trip', () => {
  const trip = { ...newTrip(), name: '今天出发' }
  assert.equal(trip.cover, defaultCover)
  assert.equal(tripSchema.parse({ ...trip, cover: undefined }).cover, defaultCover)
  assert.equal(sample().cover, 'rail')
  assert.deepEqual(browseCovers('经典', []), ['rail', 'bay', 'valley', 'canal', 'fuji', 'paris', 'lake'])
  for (const id of coverIds) {
    const backup = { format: 'waybook-1', trips: [{ ...trip, cover: id }] }
    const restored = backupSchema.parse(JSON.parse(JSON.stringify(backup)))
    assert.equal(cover(restored.trips[0]), coverPath(id))
  }
  const photo = 'data:image/jpeg;base64,AA=='
  assert.equal(cover(tripSchema.parse({ ...trip, cover: 'valley', photo })), photo)
  assert.ok(!tripSchema.safeParse({ ...trip, cover: '../../file' }).success)
})
test('regions, countries, cities, familiar names, romanization, traditional characters, and landmark search', () => {
  const result = (q: string) => searchCovers(q).map(coverName)
  for (const name of [
    '北京',
    '上海',
    '广州',
    '深圳',
    '香港',
    '澳门',
    '台湾',
    '东京',
    '大阪',
    '北海道',
    '挪威',
    '瑞典',
    '丹麦',
    '芬兰',
    '冰岛',
    '加拿大',
    '纽约',
    '洛杉矶',
  ]) {
    assert.equal(result(name)[0], name, name)
  }
  for (const name of [
    '英国',
    '爱尔兰',
    '法国',
    '荷兰',
    '比利时',
    '德国',
    '瑞士',
    '奥地利',
    '卢森堡',
    '摩纳哥',
    '列支敦士登',
  ])
    assert.ok(result('西欧').includes(name))
  assert.deepEqual(result('北欧五国'), ['挪威', '瑞典', '丹麦', '芬兰', '冰岛'])
  assert.deepEqual(result('北上广深'), ['北京', '上海', '广州', '深圳'])
  assert.deepEqual(result('港澳台'), ['香港', '澳门', '台湾'])
  assert.deepEqual(result('臺灣'), ['台湾'])
  assert.deepEqual(result('北京故宫'), ['北京'])
  assert.deepEqual(result('日本'), result('Japan'))
  assert.deepEqual(result('日本').slice(0, 3), ['东京', '大阪', '北海道'])
  assert.deepEqual(result('美国'), result('U.S.A.'))
  assert.equal(result('美国').length, 10)
  assert.deepEqual(result('加拿大'), result('Canada'))
  assert.deepEqual(result('印度'), ['印度'])
  assert.deepEqual(result('巴黎'), ['塞纳河畔'])
  for (const q of [
    '札幌',
    '小樽',
    '日本小樽',
    'Sapporo',
    '日本 北海道',
    '富良野',
    'HOKKAIDŌ',
    'bei hai dao',
  ])
    assert.deepEqual(result(q), ['北海道'], q)
  for (const q of ['New York', 'NEW-YORK CITY', '美国纽约', '紐約', '纽约市', 'niǔ yuē', '自由女神像'])
    assert.deepEqual(result(q), ['纽约'], q)
  assert.deepEqual(result('中国·香港'), ['香港'])
  assert.deepEqual(result('San Francisco'), ['旧金山'])
  assert.deepEqual(result('大阪府'), ['大阪'])
  assert.deepEqual(result('日本关西'), ['大阪', '京都', '奈良'])
  assert.deepEqual(result('東京'), ['东京'])
  assert.deepEqual(result('香港、澳门'), ['香港', '澳门'])
  assert.deepEqual(result('北欧极光'), ['挪威', '芬兰', '冰岛'])
  assert.deepEqual(result('中国·西藏·拉萨'), ['西藏'])
  assert.deepEqual(result('中国台湾台北'), ['台湾'])
  assert.deepEqual(result('山东青岛'), ['青岛'])
  assert.deepEqual(result('日本从未收录的小城'), [])
  assert.deepEqual(result('暫未到過的星系'), [])
  assert.deepEqual(result('火星基地'), [])
  assert.deepEqual(result('👩‍🚀'), [])
  assert.deepEqual(browseCovers('收藏', ['tokyo', 'sanya']), ['tokyo', 'sanya'])
})
test('title suggestions recognize a destination within a longer title, preferring a specific place', () => {
  assert.deepEqual(suggestCovers('日本 · 小樽和札幌滑雪'), ['hokkaido'])
  assert.equal(suggestCovers('东京五日游')[0], 'tokyo')
  assert.equal(suggestCovers('大连海滨')[0], 'dalian')
  assert.equal(suggestCovers('周末去北上广深').length, 3)
  assert.equal(suggestCovers('法国巴黎之夏')[0], 'paris')
  assert.equal(suggestCovers('大理的风和洱海')[0], 'yunnan')
  assert.equal(suggestCovers('夏日去 NEW YORK')[0], 'newyork')
  assert.deepEqual(suggestCovers('东京、大阪之行'), ['tokyo', 'osaka'])
  assert.deepEqual(suggestCovers('东京都'), ['tokyo'])
  assert.deepEqual(suggestCovers('印度尼西亚家庭游'), ['bali'])
  assert.deepEqual(suggestCovers('意大利威尼斯'), ['italy'])
  assert.deepEqual(suggestCovers('周末出发'), [])
  assert.deepEqual(suggestCovers(''), [])
})
