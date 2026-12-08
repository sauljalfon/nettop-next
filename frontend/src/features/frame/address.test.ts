import { describe, expect, it } from 'vitest'
import {
  fromSearch,
  isStep,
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
