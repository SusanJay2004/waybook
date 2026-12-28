import test from 'node:test'
import assert from 'node:assert/strict'
import { sample } from '../src/demo'
import { blank, newTrip, type Trip } from '../src/model'
import { reconcile } from '../src/reconcile'
import {
  derive,
  exchange,
  newCode,
  parseCode,
  personal,
  seal,
  unseal,
  RevisionChanged,
  SyncError,
} from '../src/vault'

const example = (): Trip => ({ ...sample(), id: 'ocean', name: '海边的周末', demo: false })
const other = (): Trip => ({ ...newTrip(), id: 'desert', name: '沙漠之旅' })

test('pairing codes are canonical, random, and separate from the access capability', async () => {
  const a = newCode()
  const b = newCode()
  assert.notEqual(a, b)
  assert.equal(parseCode(' ' + a + '\n').length, 32)
  for (const bad of [a + '!', a.slice(0, -1), a.slice(0, -1) + 'B', a.replace('wb1', 'wb2'), 'password'])
    assert.throws(() => parseCode(bad), SyncError)
  const first = await derive(a)
  assert.equal(first.key.extractable, false)
  assert.notEqual(first.token, a.slice(4))
  assert.equal(first.token, (await derive(a)).token)
  assert.notEqual(first.token, (await derive(b)).token)
})

test('encrypted snapshots preserve travel data but never include the local sample', async () => {
  const a = newCode(),
    b = newCode()
  const trip = example()
  trip.photo = 'data:image/jpeg;base64,aW1hZ2U='
  const list = [sample(), trip, other()]
  const { key } = await derive(a)
  const one = await seal(key, list)
  const two = await seal(key, list)
  assert.notDeepEqual(new Uint8Array(one), new Uint8Array(two))
  assert.equal(Buffer.from(one).includes(Buffer.from(trip.name)), false)
  assert.deepEqual(await unseal((await derive(a)).key, one), personal(list))
  assert.equal((await unseal(key, one)).length, 2)
  await assert.rejects(unseal((await derive(b)).key, one), SyncError)
  for (const i of [0, 2, 3, 15, one.byteLength - 1]) {
    const damaged = one.slice(0)
    new Uint8Array(damaged)[i] ^= 1
    await assert.rejects(unseal(key, damaged), SyncError)
  }
  await assert.rejects(unseal(key, one.slice(0, -4)), SyncError)
  assert.deepEqual(await unseal(key, await seal(key, [])), [])
})

test('merge preserves separate offline edits to the same trip and date', () => {
  const base = example()
  const local = structuredClone(base)
  const remote = structuredClone(base)
  local.expenses.push({ ...blank(base, base.start), title: '新账', amount: 5200 })
  remote.expenses.push({ ...blank(base, base.start), title: '另一笔', amount: 3200 })
  local.budget += 100
  remote.memo = '记得带伞'
  local.pack[0].done = false
  remote.plans[1].done = false
  const { trips, conflicts } = reconcile([base], [local], [remote])
  assert.deepEqual(conflicts, [])
  assert.equal(trips[0].expenses.length, base.expenses.length + 2)
  assert.equal(trips[0].memo, remote.memo)
  assert.equal(trips[0].budget, local.budget)
  assert.equal(trips[0].pack[0].done, false)
  assert.equal(trips[0].plans[1].done, false)
  assert.deepEqual(reconcile(trips, trips, trips).trips, trips)
})

test('clean deletions propagate; edits against deletions require confirmation', () => {
  const a = example(),
    b = other()
  assert.deepEqual(reconcile([a, b], [a], [a, b]).trips, [a])
  assert.deepEqual(reconcile([a, b], [a, b], [b]).trips, [b])
  assert.equal(reconcile([a], [], [{ ...a, name: '改名' }]).conflicts.length, 1)
  assert.deepEqual(reconcile([a], [], [{ ...a, name: '改名' }], new Map([[a.id, 'local']])).trips, [])
  assert.equal(reconcile([], [a], [b]).trips.length, 2)
  assert.equal(reconcile([], [a], [a]).trips.length, 1)
})

test('concurrent edits to a bill pause for a choice or explicit copy', () => {
  const base = example(),
    local = structuredClone(base),
    remote = structuredClone(base)
  local.expenses[0].amount += 1300
  remote.expenses[0].amount -= 700
  assert.equal(reconcile([base], [local], [remote]).conflicts.length, 1)
  const choose = (choice: 'local' | 'remote' | 'both') =>
    reconcile([base], [local], [remote], new Map([[base.id, choice]])).trips
  assert.deepEqual(choose('local'), [local])
  assert.deepEqual(choose('remote'), [remote])
  const both = choose('both')
  assert.equal(both.length, 2)
  assert.notEqual(both[0].id, both[1].id)
  assert.deepEqual(both[1].expenses, local.expenses)
})

test('a plan removed on one phone cannot leave a dangling bill on another', () => {
  const base = other(),
    local = structuredClone(base),
    remote = structuredClone(base)
  base.pack = remote.pack = [{ id: 'passport', title: '护照', done: false }]
  remote.expenses = [{ ...blank(base, 'pre'), link: 'passport', title: '护照' }]
  assert.equal(reconcile([base], [local], [remote]).conflicts.length, 1)
})

test('the transport uses a fixed URL, no cookies, and refuses stale writes', async (t) => {
  const code = newCode()
  const { key, token } = await derive(code)
  const body = await seal(key, [example()])
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    const headers = new Headers(options.headers)
    assert.equal(new URL(url).pathname, '/api/v1/vault')
    assert.equal(new URL(url).search, '')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.credentials, 'omit')
    assert.equal(options.redirect, 'error')
    assert.equal(headers.get('Authorization'), 'Bearer ' + token)
    assert.equal(headers.get('X-Waybook-Revision'), 'old')
    assert.ok(!JSON.stringify(options).includes(code))
    assert.equal(options.body, body)
    return new Response(null, { status: 409 })
  })
  await assert.rejects(exchange(token, 'PUT', 'old', body), RevisionChanged)
})
