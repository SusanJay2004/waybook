import { tripSchema, uid, type Trip } from './model'

// Inputs are schema-normalized. Compare rows by value, not device clocks.
export const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
export type Choice = 'local' | 'remote' | 'both'
export type Conflict = { id: string; local?: Trip; remote?: Trip }
const collision = Symbol('conflict')
function select<T>(base: T, here: T, there: T) {
  if (equal(here, there) || equal(base, there)) return here
  if (equal(base, here)) return there
  return collision
}

function rows<T extends { id: string }>(
  from: T[],
  local: T[],
  remote: T[],
  combine: (a: T | undefined, b: T | undefined, c: T | undefined, id: string) => T[],
) {
  const index = (items: T[]) => new Map(items.map((t) => [t.id, t]))
  const base = index(from),
    here = index(local),
    there = index(remote)
  const ids = new Set([...there.keys(), ...here.keys()])
  return [...ids].flatMap((id) => combine(base.get(id), here.get(id), there.get(id), id))
}

function details(base: Trip, here: Trip, there: Trip): Trip | undefined {
  let conflict = false
  const join = <T extends { id: string }>(a: T[], b: T[], c: T[]) =>
    rows(a, b, c, (prev, l, r) => {
      const result = select(prev, l, r)
      if (result === collision) {
        conflict = true
        return []
      }
      return result ? [result] : []
    })
  const merged: Record<string, unknown> = {
    expenses: join(base.expenses, here.expenses, there.expenses),
    plans: join(base.plans, here.plans, there.plans),
    pack: join(base.pack, here.pack, there.pack),
  }
  if (conflict) return
  // A rate belongs to its currency. Dates and party size also move in pairs.
  for (const group of [
    ['start', 'end'],
    ['mode', 'people'],
    ['currency', 'rate'],
    ['cover', 'photo'],
  ] as const) {
    const get = (t: Trip) => group.map((k) => t[k])
    const chosen = select(get(base), get(here), get(there))
    if (chosen === collision) return
    group.forEach((key, i) => {
      merged[key] = chosen[i]
    })
  }
  for (const k of ['id', 'name', 'budget', 'memo', 'reference', 'demo'] as const) {
    const result = select(base[k], here[k], there[k])
    if (result === collision) return
    merged[k] = result
  }
  // Catch cross-record conflicts, e.g. editing dates on one phone while
  // recording expenses outside the new range on the other.
  const parsed = tripSchema.safeParse(merged)
  return parsed.success ? parsed.data : undefined
}

export function reconcile(
  base: Trip[],
  local: Trip[],
  remote: Trip[],
  choices = new Map<string, Choice>(),
) {
  const conflicts: Conflict[] = []
  const trips = rows(base, local, remote, (before, here, there, id) => {
    const selected = select(before, here, there)
    if (selected !== collision) return selected ? [selected] : []
    if (before && here && there) {
      const merged = details(before, here, there)
      if (merged) return [merged]
    }
    const choice = choices.get(id)
    if (choice === 'both' && here && there)
      return [there, { ...here, id: uid(), name: here.name.slice(0, 150) + ' · 本机副本' }]
    if (choice === 'local') return here ? [here] : []
    if (choice === 'remote') return there ? [there] : []
    conflicts.push({ id, local: here, remote: there })
    return []
  })
  return { trips, conflicts }
}
