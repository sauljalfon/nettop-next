import { describe, expect, it } from 'vitest'
import type { RackPlace } from '../../shared/types'
import {
  type GridRack,
  gridRows,
  keyMove,
  moveRack,
  movedCount,
  placeRacks,
  rowOf,
  toPlaces,
} from './rackGrid'

const rack = (rackId: string, name: string, draftOnly = false): GridRack => ({
  rackId,
  name,
  draftOnly,
})

// The approved demo's node: A03 and A04 have no saved place; A06 is draft-only.
const RACKS: GridRack[] = [
  rack('a01', 'A01'),
  rack('a02', 'A02'),
  rack('a03', 'A03'),
  rack('a04', 'A04'),
  rack('a05', 'A05'),
  rack('he1', 'ארון-תקשורת-מזרחי-קומה-שלישית'),
  rack('he2', 'ארון-שרתים-מערבי-ליד-חדר-החשמל'),
]
const SAVED: RackPlace[] = [
  { rackId: 'a01', row: 1, col: 1 },
  { rackId: 'a02', row: 1, col: 2 },
  { rackId: 'a05', row: 1, col: 4 },
  { rackId: 'he1', row: 2, col: 1 },
  { rackId: 'he2', row: 2, col: 4 },
]
const WITH_DRAFT = [...RACKS, rack('a06', 'A06', true)]

const at = (row: number, col: number) => ({ row, col })

describe('placeRacks', () => {
  it('keeps saved places and fills the gaps in name order (the demo start)', () => {
    const g = placeRacks(RACKS, SAVED)
    expect(g.places.get('a03')).toEqual(at(1, 3))
    expect(g.places.get('a04')).toEqual(at(1, 5))
    expect(g.places.get('he2')).toEqual(at(2, 4))
    expect(g.rows).toBe(2)
    expect(gridRows(g)).toEqual([
      ['a01', 'a02', 'a03', 'a05', 'a04'],
      ['he1', null, null, 'he2', null],
    ])
  })

  it('sorts unplaced racks by name with numeric compare, whatever the input order', () => {
    const g = placeRacks(
      [rack('x', 'R10'), rack('y', 'R2'), rack('z', 'R1')],
      [],
    )
    expect(gridRows(g)).toEqual([['z', 'y', 'x', null, null]])
  })

  it('fills row by row past 5 places', () => {
    const racks = ['1', '2', '3', '4', '5', '6'].map((n) => rack(n, `R${n}`))
    const g = placeRacks(racks, [])
    expect(g.places.get('6')).toEqual(at(2, 1))
    expect(g.rows).toBe(2)
  })

  it('puts a draft-only rack in the first free place after the installed ones', () => {
    const racks = [rack('d', 'A00', true), rack('b', 'B'), rack('c', 'C')]
    const g = placeRacks(racks, [{ rackId: 'c', row: 1, col: 1 }])
    expect(g.places.get('b')).toEqual(at(1, 2))
    expect(g.places.get('d')).toEqual(at(1, 3))
  })

  it('takes the demo draft A06 into the first free place', () => {
    const g = placeRacks(WITH_DRAFT, SAVED)
    expect(g.places.get('a06')).toEqual(at(2, 2))
  })

  it('ignores a saved place for a rack not in the list (gone or moved) — no ghost', () => {
    const g = placeRacks(RACKS, [{ rackId: 'gone', row: 1, col: 3 }, ...SAVED])
    expect(g.places.has('gone')).toBe(false)
    expect(g.places.get('a03')).toEqual(at(1, 3))
  })

  it('a newly installed rack takes the first free place by name; saved ones stay', () => {
    const g = placeRacks([...RACKS, rack('a00', 'A00')], SAVED)
    expect(g.places.get('a00')).toEqual(at(1, 3))
    expect(g.places.get('a03')).toEqual(at(1, 5))
    expect(g.places.get('a04')).toEqual(at(2, 2))
    for (const p of SAVED)
      expect(g.places.get(p.rackId)).toEqual(at(p.row, p.col))
  })

  it('ignores invalid or clashing saved places, and a draft rack’s place', () => {
    const g = placeRacks(
      [rack('a', 'A'), rack('b', 'B'), rack('c', 'C'), rack('d', 'D', true)],
      [
        { rackId: 'a', row: 1, col: 6 },
        { rackId: 'b', row: 1, col: 2 },
        { rackId: 'c', row: 1, col: 2 },
        { rackId: 'd', row: 3, col: 3 },
      ],
    )
    expect(g.places.get('b')).toEqual(at(1, 2))
    expect(g.places.get('a')).toEqual(at(1, 1))
    expect(g.places.get('c')).toEqual(at(1, 3))
    expect(g.places.get('d')).toEqual(at(1, 4))
  })
})

describe('moveRack', () => {
  const start = () => placeRacks(WITH_DRAFT, SAVED)

  it('moves to an empty place', () => {
    const g = moveRack(start(), 'a03', at(2, 3))
    expect(g.places.get('a03')).toEqual(at(2, 3))
    expect(rowOf(g, 'a01')).toEqual(['a01', 'a02', 'a05', 'a04'])
  })

  it('swaps with an installed rack', () => {
    const g = moveRack(start(), 'a03', at(1, 4))
    expect(g.places.get('a03')).toEqual(at(1, 4))
    expect(g.places.get('a05')).toEqual(at(1, 3))
  })

  it('refuses a swap onto a draft-only rack', () => {
    const s = start()
    expect(moveRack(s, 'a03', at(2, 2))).toBe(s)
  })

  it('never moves a draft-only rack', () => {
    const s = start()
    expect(moveRack(s, 'a06', at(2, 3))).toBe(s)
  })

  it('refuses places outside columns 1–5 or rows below 1', () => {
    const s = start()
    expect(moveRack(s, 'a03', at(1, 6))).toBe(s)
    expect(moveRack(s, 'a03', at(1, 0))).toBe(s)
    expect(moveRack(s, 'a03', at(0, 1))).toBe(s)
  })

  it('goes at most one row below the other racks', () => {
    const s = start()
    const g = moveRack(s, 'a03', at(3, 1))
    expect(g.places.get('a03')).toEqual(at(3, 1))
    expect(g.rows).toBe(3)
    expect(moveRack(s, 'a03', at(4, 1))).toBe(s)
  })

  it('counts the rows from the others: the only rack of the last row cannot go further', () => {
    const g = moveRack(start(), 'a03', at(3, 1))
    expect(moveRack(g, 'a03', at(4, 1))).toBe(g)
  })

  it('leaves an unknown rack unchanged', () => {
    const s = start()
    expect(moveRack(s, 'nope', at(2, 3))).toBe(s)
  })

  it('does not change the grid it is given', () => {
    const s = start()
    moveRack(s, 'a03', at(2, 3))
    expect(s.places.get('a03')).toEqual(at(1, 3))
  })
})

describe('keyMove', () => {
  const start = () => placeRacks(WITH_DRAFT, SAVED)

  it('moves one place in each direction', () => {
    const s = start()
    expect(keyMove(s, 'he2', 'right').places.get('he2')).toEqual(at(2, 5))
    expect(keyMove(s, 'he2', 'left').places.get('he2')).toEqual(at(2, 3))
    expect(keyMove(s, 'a03', 'down').places.get('a03')).toEqual(at(2, 3))
    expect(keyMove(s, 'he2', 'up').places.get('he2')).toEqual(at(1, 4))
    expect(keyMove(s, 'he2', 'down').places.get('he2')).toEqual(at(3, 4))
  })

  it('refuses at the edges', () => {
    const s = start()
    expect(keyMove(s, 'a01', 'left')).toBe(s)
    expect(keyMove(s, 'a04', 'right')).toBe(s)
    expect(keyMove(s, 'a01', 'up')).toBe(s)
    const g = keyMove(s, 'he2', 'down')
    expect(keyMove(g, 'he2', 'down')).toBe(g)
  })

  it('refuses a step onto a draft-only rack', () => {
    const s = start()
    expect(keyMove(s, 'he1', 'right')).toBe(s)
  })
})

describe('movedCount and toPlaces', () => {
  it('is 0 after a move and back', () => {
    const s = placeRacks(WITH_DRAFT, SAVED)
    const g = moveRack(moveRack(s, 'a03', at(1, 4)), 'a03', at(1, 3))
    expect(movedCount(s, g)).toBe(0)
  })

  it('counts both racks of a swap', () => {
    const s = placeRacks(WITH_DRAFT, SAVED)
    expect(movedCount(s, moveRack(s, 'a03', at(1, 4)))).toBe(2)
    expect(movedCount(s, moveRack(s, 'a03', at(3, 1)))).toBe(1)
  })

  it('returns installed racks only, by row then column', () => {
    const g = placeRacks(WITH_DRAFT, SAVED)
    expect(toPlaces(g, WITH_DRAFT)).toEqual([
      { rackId: 'a01', row: 1, col: 1 },
      { rackId: 'a02', row: 1, col: 2 },
      { rackId: 'a03', row: 1, col: 3 },
      { rackId: 'a05', row: 1, col: 4 },
      { rackId: 'a04', row: 1, col: 5 },
      { rackId: 'he1', row: 2, col: 1 },
      { rackId: 'he2', row: 2, col: 4 },
    ])
  })
})

describe('rowOf and gridRows', () => {
  it('gives the rack’s row in column order, draft racks included', () => {
    const g = placeRacks(WITH_DRAFT, SAVED)
    expect(rowOf(g, 'he2')).toEqual(['he1', 'a06', 'he2'])
    expect(rowOf(g, 'nope')).toEqual([])
  })

  it('draws an empty middle row as nulls', () => {
    const g = placeRacks(
      [rack('a', 'A'), rack('b', 'B')],
      [
        { rackId: 'a', row: 1, col: 1 },
        { rackId: 'b', row: 3, col: 2 },
      ],
    )
    expect(gridRows(g)).toEqual([
      ['a', null, null, null, null],
      [null, null, null, null, null],
      [null, 'b', null, null, null],
    ])
  })

  it('is empty for no racks', () => {
    const g = placeRacks([], [])
    expect(g.rows).toBe(0)
    expect(gridRows(g)).toEqual([])
  })
})
