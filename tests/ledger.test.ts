import test from 'node:test'
import assert from 'node:assert/strict'
import { sample } from '../src/demo'
import {
  backupSchema,
  blank,
  balance,
  calculate,
  changeDates,
  days,
  fmt,
  groups,
  money,
  newTrip,
  portion,
  reconcile,
  shift,
  sum,
  tripSchema,
  uid,
  upsert,
  value,
  type Expense,
  type Trip,
} from '../src/model'
import { csv, memo, readFile, backup } from '../src/export'
import { encodeTripCodes, Receiver } from '../src/sequence'
import { mergeBooks } from '../src/store'

const t: Trip = { ...newTrip(), name: '测试', start: '2028-02-28', end: '2028-03-02' }
const sampleEntry = (): Expense => ({ ...blank(t, t.start), title: '饮品', amount: 2690 })

test('exact keypad arithmetic, precedence and strict errors', () => {
  for (const [s, target] of Object.entries({
    '0.1+0.2': 30,
    '0': 0,
    '11-2×4+5÷2': 550,
    '100/3*3': 10000,
    '10/6': 167,
    '120+40+10+23': 19300,
    '9999999999.99': 999999999999,
  }))
    assert.equal(calculate(s), target)
  for (const invalid of [
    '.',
    '2/0',
    '0.001',
    '2-3',
    '1e8',
    '-45',
    '2*',
    '1,222',
    '1+',
    '',
    '11111111111',
    'a',
    '2**3',
  ])
    assert.throws(() => calculate(invalid))
  assert.equal(fmt(100000), '1,000.00')
  assert.equal(money(2480, 0), '¥24.80')
})
test('family pays full, shared total is split only once, manual amounts are bounded', () => {
  const full = { ...sampleEntry(), amount: 100001 }
  assert.equal(value(full), 100001)
  assert.equal(value({ ...full, share: 'mine', count: 5 }), 100001)
  assert.equal(value({ ...full, share: 'split', count: 3 }), 33334)
  assert.equal(value({ ...full, share: 'custom', part: 19000 }), 19000)
  assert.ok(
    !tripSchema.safeParse({ ...t, expenses: [{ ...full, share: 'custom', part: 100002 }] }).success,
  )
})
test('currency uses original rate and rounds once in CNY', () => {
  const e: Expense = {
    ...sampleEntry(),
    amount: 150000,
    currency: 'JPY',
    rate: '0.0509',
    share: 'split',
    count: 2,
  }
  assert.equal(value(e), 3818)
  assert.equal(portion(e), 75000)
  assert.equal(value({ ...e, amount: 1, rate: '3' }), 2)
  assert.equal(value({ ...e, kind: 'refund' }), -3818)
})
test('settlement is separate from trip spending', () => {
  const e: Expense = { ...sampleEntry(), share: 'split', amount: 10000, count: 3, paid: 'lent' }
  assert.equal(balance(e), 6667)
  assert.equal(balance({ ...e, paid: 'owe' }), -3333)
  assert.equal(balance({ ...e, paid: 'settled' }), 0)
  assert.equal(value(e), value({ ...e, paid: 'settled' }))
  assert.equal(balance({ ...e, paid: 'lent', share: 'custom', part: 3900 }), 6100)
})
test('refunds, pending amounts, zero-price items and transfers remain distinct', () => {
  const list: Expense[] = [
    sampleEntry(),
    { ...sampleEntry(), amount: 190, kind: 'refund' },
    { ...sampleEntry(), amount: 0, kind: 'pending' },
    { ...sampleEntry(), amount: 0 },
    { ...sampleEntry(), kind: 'transfer' },
  ]
  assert.equal(sum(list), 2500)
  assert.deepEqual(groups(list), [{ cat: 'food', count: 3, total: 2500 }])
  assert.deepEqual(reconcile({ ...t, expenses: list, reference: 2502 }), { count: 1, diff: -2 })
})
test('itinerary rebasing follows the calendar over leap years, while pre-trip charges stay separate', () => {
  assert.deepEqual(days(t), ['2028-02-28', '2028-02-29', '2028-03-01', '2028-03-02'])
  const original = sample()
  const trip = changeDates(original, '2027-12-30', '2028-01-02', true)
  assert.equal(trip.plans[0].date, '2027-12-30')
  assert.equal(trip.expenses[0].date, 'pre')
  assert.equal(trip.plans.find((p) => p.type === 'stay')?.end, '2028-01-02')
  assert.equal(sum(original.expenses), sum(trip.expenses))
  assert.equal(shift(trip.start, 3), trip.end)
  assert.ok(!tripSchema.safeParse({ ...trip, end: '2027-12-30' }).success)
  assert.ok(tripSchema.safeParse(trip).success)
})
test('invalid backup data cannot overwrite the current book', () => {
  const base = sample()
  for (const bad of [
    { ...base, id: '../id' },
    { ...base, photo: 'https://example.org/foo.png' },
    { ...base, people: 0 },
    { ...base, rate: 'xyz' },
    { ...base, expenses: [{ ...sampleEntry(), date: base.start, link: 'missing' }] },
    { ...base, expenses: [{ ...sampleEntry(), date: base.start, amount: -1 }] },
  ]) {
    assert.equal(backupSchema.safeParse({ format: 'waybook-1', trips: [bad] }).success, false)
  }
  assert.throws(() => backup([base, base]))
  const book = { trips: [base], active: base.id }
  assert.deepEqual(mergeBooks(book, [base], false), book)
  assert.notEqual(mergeBooks(book, [base], true).trips[0].id, base.id)
  assert.equal(mergeBooks(book, [t], false).active, t.id)
})
test('plaintext, spreadsheet-safe CSV and JSON round trips', async () => {
  const trip = { ...t, expenses: [{ ...sampleEntry(), title: '=SUM(B3:B4)', note: '"小店"\n下一行' }] }
  assert.ok(csv(trip).includes(`"'=SUM(B3:B4)"`))
  assert.ok(csv(trip).includes('""小店""'))
  assert.ok(memo(trip).includes('Total  ¥26.90'))
  const f = new File([backup([trip])], 't.json')
  assert.deepEqual(await readFile(f), [trip])
  await assert.rejects(readFile(new File(['{}'], 'bad.json')))
})
test('transmission accepts reversed, repeated and missing frames without premature import', async () => {
  const trip = sample()
  const frames = await encodeTripCodes([trip])
  assert.ok(frames.length > 1)
  const r = new Receiver()
  assert.equal(await r.add('https://example.org/'), null)
  for (const part of frames.slice(1).reverse()) {
    const first = await r.add(part)
    const second = await r.add(part)
    assert.equal(first?.received, second?.received)
    assert.equal(first?.items, undefined)
  }
  assert.deepEqual((await r.add(frames[0]))?.items, [trip])
  const bad = new Receiver()
  for (const c of frames.slice(0, -1)) await bad.add(c)
  const last = frames
    .at(-1)!
    .replace(/:([a-zA-Z0-9+/])([^:]+)$/, (unused: string, a: string, b: string) => {
      void unused
      return ':' + (a === 'A' ? 'B' : 'A') + b
    })
  await assert.rejects(bad.add(last))
})
test('upsert retains one record, random cent allocations reconcile', () => {
  const first = sampleEntry()
  assert.equal(upsert([first], { ...first, amount: 3 }).length, 1)
  assert.equal(upsert([first], { ...first, id: uid() }).length, 2)
  for (let i = 1; i < 1000; i++) {
    const e: Expense = { ...first, share: 'split', count: 2 + (i % 8), amount: i * 943, paid: 'lent' }
    assert.equal(portion(e) + balance(e), e.amount)
    assert.equal(value(e) + value({ ...e, kind: 'refund' }), 0)
  }
})
