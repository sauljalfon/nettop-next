import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import {
  barLabel,
  canDropAt,
  draftTitle,
  draftWhy,
  dragPreview,
  drawnRows,
  dropOutcome,
  fitGrid,
  keyOutcome,
  movedText,
  placesToSave,
  rowsToDraw,
} from './arrangeModel'
import { placeRacks, type GridRack } from './rackGrid'

// The demo's node: A01 A02 · A05 · on row 1, he1 · · he2 · on row 2; A03 and
// A04 have no place and fill row 1's places 3 and 5. A06 only in a draft.
const racks: GridRack[] = [
  { rackId: 'a01', name: 'A01', draftOnly: false },
  { rackId: 'a02', name: 'A02', draftOnly: false },
  { rackId: 'a03', name: 'A03', draftOnly: false },
  { rackId: 'a04', name: 'A04', draftOnly: false },
  { rackId: 'a05', name: 'A05', draftOnly: false },
  { rackId: 'he1', name: 'ארון-מזרחי', draftOnly: false },
  { rackId: 'he2', name: 'ארון-מערבי', draftOnly: false },
  { rackId: 'a06', name: 'A06', draftOnly: true },
]
const saved = [
  { rackId: 'a01', row: 1, col: 1 },
  { rackId: 'a02', row: 1, col: 2 },
  { rackId: 'a05', row: 1, col: 4 },
  { rackId: 'he1', row: 2, col: 1 },
  { rackId: 'he2', row: 2, col: 4 },
]
const grid = placeRacks(racks, saved)
const names = new Map(racks.map((r) => [r.rackId, r.name]))
const nameOf = (id: string) => names.get(id) ?? id
const text = (o: { message?: readonly { text: string }[] | unknown }) =>
  o.message ? piecesText(o.message as never) : undefined

describe('the bar’s count', () => {
  it('says how many racks moved', () => {
    expect(movedText(0)).toBe('No moves yet')
    expect(movedText(1)).toBe('1 rack moved')
    expect(movedText(2)).toBe('2 racks moved')
  })
})

describe('where a rack may land', () => {
  it('inside columns 1–5, from row 1, at most one row below the others', () => {
    // A06 (draft) is at row 2 place 2: the last row is 2, so row 3 is the new row.
    expect(canDropAt(grid, 'a03', { row: 3, col: 5 })).toBe(true)
    expect(canDropAt(grid, 'a03', { row: 4, col: 1 })).toBe(false)
    expect(canDropAt(grid, 'a03', { row: 0, col: 1 })).toBe(false)
    expect(canDropAt(grid, 'a03', { row: 1, col: 6 })).toBe(false)
    expect(canDropAt(grid, 'a03', { row: 2, col: 5 })).toBe(true)
  })
})

describe('a drop', () => {
  it('on an empty place moves the rack and says where', () => {
    const o = dropOutcome(grid, 'a03', { row: 2, col: 5 }, nameOf)
    expect(o.grid.places.get('a03')).toEqual({ row: 2, col: 5 })
    expect(text(o)).toBe('A03 moved to row 2, place 5.')
  })

  it('on the new row says so', () => {
    const o = dropOutcome(grid, 'a03', { row: 3, col: 1 }, nameOf)
    expect(text(o)).toBe('A03 moved to row 3, place 1, a new row.')
  })

  it('on another installed rack swaps the two', () => {
    const o = dropOutcome(grid, 'a03', { row: 1, col: 5 }, nameOf)
    expect(o.grid.places.get('a03')).toEqual({ row: 1, col: 5 })
    expect(o.grid.places.get('a04')).toEqual({ row: 1, col: 3 })
    expect(text(o)).toBe('A03 swapped with A04.')
  })

  it('on a draft-only rack is refused and says why, the name kept a piece', () => {
    const o = dropOutcome(grid, 'a03', { row: 2, col: 2 }, nameOf)
    expect(o.grid).toBe(grid)
    expect(text(o)).toBe('A06 is only in a draft; A03 stays in row 1, place 3.')
    expect(o.message).toContainEqual({ name: 'A06' })
  })

  it('on its own place or out of reach says nothing and keeps the grid', () => {
    expect(dropOutcome(grid, 'a03', { row: 1, col: 3 }, nameOf)).toEqual({
      grid,
    })
    expect(dropOutcome(grid, 'a03', { row: 5, col: 1 }, nameOf)).toEqual({
      grid,
    })
  })
})

describe('the arrow keys', () => {
  it('move one place and say so', () => {
    const o = keyOutcome(grid, 'a04', 'left', nameOf)
    expect(o.grid.places.get('a04')).toEqual({ row: 1, col: 4 })
    expect(text(o)).toBe('A04 swapped with A05.')
  })

  it('say when the rack is at an edge', () => {
    expect(text(keyOutcome(grid, 'a01', 'left', nameOf))).toBe(
      'A01 is already at the start of row 1.',
    )
    expect(text(keyOutcome(grid, 'a04', 'right', nameOf))).toBe(
      'A04 is already at the end of row 1.',
    )
    expect(text(keyOutcome(grid, 'a01', 'up', nameOf))).toBe(
      'A01 is already in the first row.',
    )
    // he1 down to row 3 (the new row), then down again: the last row.
    const once = keyOutcome(grid, 'he1', 'down', nameOf)
    expect(text(once)).toBe('ארון-מזרחי moved to row 3, place 1, a new row.')
    expect(text(keyOutcome(once.grid, 'he1', 'down', nameOf))).toBe(
      'ארון-מזרחי is already in the last row.',
    )
  })

  it('never move a draft-only rack', () => {
    expect(keyOutcome(grid, 'a06', 'right', nameOf).grid).toBe(grid)
  })
})

describe('the live preview while dragging', () => {
  it('shows the move where the pointer is', () => {
    const p = dragPreview(grid, 'a03', { row: 1, col: 5 })
    expect(p.shown.places.get('a04')).toEqual({ row: 1, col: 3 })
    expect(p.refusedBy).toBeUndefined()
  })

  it('shows nothing moved over a draft-only rack, and names it', () => {
    const p = dragPreview(grid, 'a03', { row: 2, col: 2 })
    expect(p.shown).toBe(grid)
    expect(p.refusedBy).toBe('a06')
  })

  it('without a target shows the grid', () => {
    expect(dragPreview(grid, 'a03', undefined).shown).toBe(grid)
  })
})

describe('the rows drawn', () => {
  it('adds the new row only while arranging', () => {
    expect(drawnRows(grid, grid, false)).toBe(2)
    expect(drawnRows(grid, grid, true)).toBe(3)
  })

  it('keeps every row without a search, only rows with a match with one', () => {
    expect(rowsToDraw(grid, 3)).toEqual([1, 2, 3])
    expect(rowsToDraw(grid, 2, new Set(['he2']))).toEqual([2])
    expect(rowsToDraw(grid, 2, new Set())).toEqual([])
  })
})

describe('a grid kept while the racks change', () => {
  it('stays the same object when the racks are the same', () => {
    expect(fitGrid(grid, racks)).toBe(grid)
  })

  it('places a new rack in the first free place and drops a gone one, keeping the rest', () => {
    const moved = dropOutcome(grid, 'a01', { row: 3, col: 1 }, nameOf).grid
    const next = fitGrid(moved, [
      ...racks.filter((r) => r.rackId !== 'a02'),
      { rackId: 'b01', name: 'B01', draftOnly: false },
    ])
    expect(next.places.has('a02')).toBe(false)
    expect(next.places.get('a01')).toEqual(moved.places.get('a01'))
    // Row 1 place 1 (left by A01) is the first free place.
    expect(next.places.get('b01')).toEqual({ row: 1, col: 1 })
  })
})

describe('words for a draft-only rack and the name bar', () => {
  it('says why it cannot be arranged', () => {
    expect(draftTitle('A06', 'Expansion')).toBe(
      'A06 is only in the plan Expansion. It can be arranged once the plan is recorded.',
    )
    expect(piecesText(draftWhy('A06', 'Expansion'))).toBe(
      'A06 is only in the plan Expansion; it gets a place once the plan is recorded.',
    )
    expect(draftWhy('A06', 'Expansion')).toContainEqual({ name: 'Expansion' })
  })

  it('names the rack and its place while arranging', () => {
    expect(barLabel('A03', { row: 1, col: 3 }, false)).toBe(
      'A03, row 1, place 3',
    )
    expect(barLabel('A06', { row: 2, col: 2 }, true)).toBe(
      'A06, row 2, place 2, proposed, not movable',
    )
  })
})

describe('the places Done saves in a plan that hides installed racks (I2)', () => {
  const shown: GridRack[] = [
    { rackId: 'a01', name: 'A01', draftOnly: false },
    { rackId: 'a02', name: 'A02', draftOnly: false },
    { rackId: 'new', name: 'A00', draftOnly: true },
  ]
  const savedHere = [
    { rackId: 'a01', row: 1, col: 1 },
    { rackId: 'a02', row: 1, col: 2 },
    { rackId: 'gone', row: 2, col: 1 }, // installed, deleted in this draft
    { rackId: 'lost', row: 1, col: 4 }, // installed, deleted, its place now taken
  ]

  it('keeps a hidden installed rack’s saved place, unless a shown rack now stands there', () => {
    let g = placeRacks(shown, savedHere)
    g = dropOutcome(g, 'a02', { row: 1, col: 4 }, nameOf).grid
    expect(placesToSave(g, shown, savedHere)).toEqual([
      { rackId: 'a01', row: 1, col: 1 },
      { rackId: 'a02', row: 1, col: 4 },
      { rackId: 'gone', row: 2, col: 1 },
    ])
  })

  it('never saves a draft-only rack, and with nothing hidden is the shown places', () => {
    const g = placeRacks(shown, savedHere.slice(0, 2))
    expect(placesToSave(g, shown, savedHere.slice(0, 2))).toEqual([
      { rackId: 'a01', row: 1, col: 1 },
      { rackId: 'a02', row: 1, col: 2 },
    ])
  })
})
