import test from 'node:test'
import assert from 'node:assert/strict'
import { sum, type Trip, newTrip, tripSchema } from '../src/model'
import { parseLines } from '../src/quick'
const t: Trip = {
  ...newTrip(),
  start: '2026-12-30',
  end: '2027-01-02',
  name: '新年出行',
  mode: 'friends',
  people: 4,
}
test('batch notes process CNY dates, emoji, shares, arithmetic, refunds, transfers and unknowns locally', () => {
  const { rows, skipped } = parseLines(
    '行前\n转换插头 12.5\n🗓12.31（沿海）\n🏨旅店：￥900💰/3人\n🍜牛肉面：¥37.5💰/人\n机票 200+10\n1.1\n退款 差额 5\n车费 ❓\n酒店合计 900\n消费 JPY 225\n1.3\n水 9',
    t,
    t.start,
  )
  assert.equal(rows.length, 6)
  assert.deepEqual(
    rows.map((x) => x.entry.date),
    ['pre', '2026-12-31', '2026-12-31', '2026-12-31', '2027-01-01', '2027-01-01'],
  )
  assert.equal(rows[1].entry.cat, 'stay')
  assert.equal(rows[1].entry.count, 3)
  assert.equal(rows[2].entry.share, 'mine')
  assert.equal(rows[5].entry.kind, 'pending')
  assert.equal(skipped.length, 4)
  assert.equal(sum(rows.map((x) => x.entry)), 55500)
  assert.equal(tripSchema.safeParse({ ...t, expenses: rows.map((x) => x.entry) }).success, true)
})
test('paste preview flags duplicates and ignores malformed lines', () => {
  const { rows, skipped } = parseLines(
    '水 6\n水 6\n门票 0\n门票 2 /0人\n💧水 价格未知\n饭钱 ¥6 余款 ¥9\n合计 88',
    t,
    t.start,
  )
  assert.deepEqual(
    rows.map((x) => x.selected),
    [true, false, true],
  )
  assert.equal(skipped.length, 4)
})
