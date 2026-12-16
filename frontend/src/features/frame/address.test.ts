import { describe, expect, it } from 'vitest'
import {
  fromSearch,
  isBackStep,
  isStep,
  withoutPlan,
  placeAddress,
  planGate,
  resolveAddress,
  toSearch,
  type Address,
} from './address'
import type { Snapshot } from '../../shared/types'

describe('AD-01 the address keeps where you are', () => {
  it('round-trips a page, its side and jack, and the plan', () => {
    const search =
      '?view=physical&plan=p1&eq=EDGE-17&side=rear&jack=edge-17%3Ap4'
    const a = fromSearch(search)
    expect(a).toEqual({
      view: 'physical',
      plan: 'p1',
      place: { level: 'equipment', id: 'EDGE-17' },
      side: 'rear',
      jack: 'edge-17:p4',
    })
    expect(fromSearch(toSearch(a))).toEqual(a)
  })

  it('writes only the deepest place', () => {
    const s = toSearch({
      view: 'physical',
      place: { level: 'rack', id: 'rack-1' },
    })
    expect(s).toBe('?view=physical&rack=rack-1')
    expect(toSearch({ view: 'map' })).toBe('')
  })

  it('round-trips net, sel and list', () => {
    const a: Address = {
      view: 'inventory',
      net: 'n1',
      sel: 'e1',
      list: 'cables',
    }
    expect(fromSearch(toSearch(a))).toEqual(a)
  })

  it('drops unknown values; an unknown view reads as map', () => {
    expect(fromSearch('?view=nope&side=up&list=zzz')).toEqual({ view: 'map' })
    expect(fromSearch('')).toEqual({ view: 'map' })
  })

  it('a jack, side, selection, network or list is not a step; plan, view or place is', () => {
    const base: Address = {
      view: 'physical',
      place: { level: 'equipment', id: 'E1' },
      jack: 'a',
    }
    expect(isStep(base, { ...base, jack: 'b' })).toBe(false)
    expect(isStep(base, { ...base, side: 'rear' })).toBe(false)
    expect(isStep(base, { ...base, sel: 'x', net: 'n', list: 'ports' })).toBe(
      false,
    )
    expect(isStep(base, { ...base, place: { level: 'rack', id: 'R2' } })).toBe(
      true,
    )
    expect(isStep(base, { ...base, view: 'inventory' })).toBe(true)
    expect(isStep(base, { ...base, plan: 'p' })).toBe(true)
  })
})

describe('AD-03 a link to what is gone opens the nearest place', () => {
  const snapshot = {
    context: 'installed',
    sites: [{ id: 's1' }],
    nodes: [],
    racks: [{ id: 'r1' }],
    equipment: [{ id: 'e1' }],
    endpoints: [{ id: 'e1:p1', equipmentId: 'e1' }],
    networks: [{ id: 'n1' }],
  } as unknown as Snapshot

  it('keeps what exists', () => {
    const a = fromSearch('?view=physical&eq=e1&side=rear&jack=e1:p1&net=n1')
    const r = resolveAddress(a, snapshot)
    expect(r.address).toEqual(a)
    expect(r.missing).toEqual([])
  })

  it('drops a missing equipment with its side and jack, and says so', () => {
    const r = resolveAddress(
      fromSearch('?view=physical&eq=gone&side=rear&jack=x&sel=nope&net=zz'),
      snapshot,
    )
    expect(r.address).toEqual({ view: 'physical' })
    expect(r.missing).toEqual([
      [{ name: 'gone' }, { text: ' is not in Installed.' }],
      [{ name: 'nope' }, { text: ' is not in Installed.' }],
    ])
  })

  it('drops a jack that is not on that equipment', () => {
    const r = resolveAddress(fromSearch('?eq=e1&jack=other'), snapshot)
    expect(r.address.jack).toBeUndefined()
  })
})

describe('AD-08 a deleted equipment falls back to its rack', () => {
  const snapshot = {
    context: 'installed',
    sites: [{ id: 's1' }],
    nodes: [],
    racks: [{ id: 'r1' }],
    equipment: [],
    endpoints: [],
    networks: [],
  } as unknown as Snapshot

  it('writes the rack beside the equipment, and reads it back', () => {
    const a: Address = {
      view: 'physical',
      place: { level: 'equipment', id: 'e1' },
      rack: 'r1',
    }
    expect(toSearch(a)).toBe('?view=physical&eq=e1&rack=r1')
    expect(fromSearch(toSearch(a))).toEqual(a)
    expect(isStep(a, { ...a, rack: 'r2' })).toBe(false)
  })

  it('placeAddress adds the equipment’s rack', () => {
    expect(
      placeAddress({ level: 'equipment', equipmentId: 'e1' }, (id) =>
        id === 'e1' ? 'r1' : undefined,
      ),
    ).toEqual({ place: { level: 'equipment', id: 'e1' }, rack: 'r1' })
  })

  it('opens the rack when the equipment is gone and the rack exists', () => {
    const r = resolveAddress(
      fromSearch('?view=physical&eq=gone&rack=r1&side=rear&jack=x'),
      snapshot,
    )
    expect(r.address).toEqual({
      view: 'physical',
      place: { level: 'rack', id: 'r1' },
    })
    expect(r.missing).toEqual([
      [{ name: 'gone' }, { text: ' is not in Installed.' }],
    ])
  })

  it('opens Sites when the rack is gone too', () => {
    const r = resolveAddress(
      fromSearch('?view=physical&eq=gone&rack=zz'),
      snapshot,
    )
    expect(r.address).toEqual({ view: 'physical' })
  })
})

describe('AD-09 a link to a plan that is not an open draft', () => {
  const drafts = new Set(['d1'])
  it('waits for the drafts, then asks, then is done', () => {
    expect(planGate('d1', undefined, undefined, false)).toBe('wait')
    expect(planGate('d1', undefined, drafts, false)).toBe('ask')
    expect(planGate('d1', undefined, drafts, true)).toBe('wait')
    expect(planGate('d1', 'd1', drafts, true)).toBe('ok')
    expect(planGate(undefined, undefined, drafts, false)).toBe('ok')
  })
  it('a plan that is recorded or deleted is gone, whatever was asked before', () => {
    expect(planGate('old', undefined, drafts, false)).toBe('gone')
    expect(planGate('old', undefined, drafts, true)).toBe('gone')
  })
  it('leaving a plan to Installed is a plain ask', () => {
    expect(planGate(undefined, 'd1', drafts, false)).toBe('ask')
  })
})

describe('M7 the account pages are views in the address', () => {
  it('round-trips requests, users and audit as views, with the plan', () => {
    for (const view of ['requests', 'users', 'audit'] as const) {
      const a: Address = { view, plan: 'p1' }
      expect(toSearch(a)).toBe(`?view=${view}&plan=p1`)
      expect(fromSearch(toSearch(a))).toEqual(a)
    }
    expect(fromSearch('?view=users')).toEqual({ view: 'users' })
  })
  it('ignores a view it does not know (the Trace page is not in the address)', () => {
    expect(fromSearch('?view=trace')).toEqual({ view: 'map' })
  })
  it('opening or closing a page is a step', () => {
    expect(isStep({ view: 'map' }, { view: 'audit' })).toBe(true)
    expect(isStep({ view: 'audit' }, { view: 'map' })).toBe(true)
  })
})

describe('the Device models page is a view in the address (2026-12-16)', () => {
  it('round-trips view=models, with the plan, so a reload and Back keep it', () => {
    const a: Address = { view: 'models', plan: 'p1' }
    expect(toSearch(a)).toBe('?view=models&plan=p1')
    expect(fromSearch(toSearch(a))).toEqual(a)
    expect(fromSearch('?view=models')).toEqual({ view: 'models' })
  })
  it('opening or closing it is a step', () => {
    expect(isStep({ view: 'map', net: 'n' }, { view: 'models' })).toBe(true)
    expect(isStep({ view: 'models' }, { view: 'map', net: 'n' })).toBe(true)
  })
})

describe('4c R9 (call 5): Review is a view of the address', () => {
  it('round-trips view=review with its plan', () => {
    const a: Address = { view: 'review', plan: 'p1' }
    expect(toSearch(a)).toBe('?view=review&plan=p1')
    expect(fromSearch('?view=review&plan=p1')).toEqual(a)
  })
  it('opening Review is a browser step; leaving it for where Changes was is Back', () => {
    const changes: Address = { view: 'physical', plan: 'p1' }
    const review: Address = { view: 'review', plan: 'p1' }
    expect(isStep(changes, review)).toBe(true)
    expect(isStep(review, changes)).toBe(true)
    expect(isBackStep(review, changes)).toBe(true)
    // A switch of view elsewhere stays a new step.
    expect(isBackStep({ view: 'map', plan: 'p1' }, changes)).toBe(false)
  })
  it('with no draft it falls back to the plan’s default place (the map)', () => {
    expect(fromSearch('?view=review')).toEqual({ view: 'map' })
    expect(withoutPlan({ view: 'review', plan: 'p1' })).toEqual({
      view: 'map',
    })
    expect(withoutPlan({ view: 'physical', plan: 'p1', net: 'A' })).toEqual({
      view: 'physical',
      net: 'A',
    })
  })
})
