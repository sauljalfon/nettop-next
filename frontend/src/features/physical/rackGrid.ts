import type { RackPlace } from '../../shared/types'

/** The rack places of one node: a pure model for the node screen's arrange mode. */

/** At most this many places per row. */
export const GRID_COLS = 5

export type GridRack = { rackId: string; name: string; draftOnly: boolean }
export type GridPlace = { row: number; col: number }
/**
 * Every shown rack's place (rows and columns from 1; gaps kept). `rows` is the
 * last used row. `draftOnly` holds the racks that exist only in a draft: they
 * have a place but never move, and nothing swaps onto them.
 */
export type Grid = {
  places: Map<string, GridPlace>
  rows: number
  draftOnly: ReadonlySet<string>
}
export type GridDirection = 'up' | 'down' | 'left' | 'right'

const collator = new Intl.Collator(undefined, { numeric: true })
const byName = (a: GridRack, b: GridRack) => collator.compare(a.name, b.name)
const key = (p: GridPlace) => `${p.row},${p.col}`
const inColumns = (p: GridPlace) =>
  Number.isInteger(p.row) &&
  Number.isInteger(p.col) &&
  p.row >= 1 &&
  p.col >= 1 &&
  p.col <= GRID_COLS

/** The last used row, leaving out one rack (0 for none). */
function lastRow(places: Map<string, GridPlace>, without?: string): number {
  let rows = 0
  for (const [id, p] of places) if (id !== without) rows = Math.max(rows, p.row)
  return rows
}

/**
 * Saved places of this node's installed racks first (a place for a rack not in
 * the list, a draft-only rack, outside columns 1–5 or already taken is ignored),
 * then the other installed racks by name into the first free places, row by
 * row, then the draft-only racks by name.
 */
export function placeRacks(racks: GridRack[], saved: RackPlace[]): Grid {
  const installed = new Set(
    racks.filter((r) => !r.draftOnly).map((r) => r.rackId),
  )
  const places = new Map<string, GridPlace>()
  const taken = new Set<string>()
  for (const s of saved) {
    const p = { row: s.row, col: s.col }
    if (!installed.has(s.rackId) || places.has(s.rackId)) continue
    if (!inColumns(p) || taken.has(key(p))) continue
    places.set(s.rackId, p)
    taken.add(key(p))
  }
  const rest = [
    ...racks.filter((r) => !r.draftOnly && !places.has(r.rackId)).sort(byName),
    ...racks.filter((r) => r.draftOnly).sort(byName),
  ]
  let i = 0
  for (const r of rest) {
    if (places.has(r.rackId)) continue
    const at = () => ({
      row: Math.floor(i / GRID_COLS) + 1,
      col: (i % GRID_COLS) + 1,
    })
    while (taken.has(key(at()))) i++
    const p = at()
    places.set(r.rackId, p)
    taken.add(key(p))
  }
  return {
    places,
    rows: lastRow(places),
    draftOnly: new Set(racks.filter((r) => r.draftOnly).map((r) => r.rackId)),
  }
}

/**
 * Moves an installed rack: onto an empty place it moves, onto another installed
 * rack the two swap. A draft-only rack (moved or in the way), a place outside
 * columns 1–5, or more than one row below every other rack: the same grid.
 */
export function moveRack(grid: Grid, rackId: string, to: GridPlace): Grid {
  const from = grid.places.get(rackId)
  if (!from || grid.draftOnly.has(rackId) || !inColumns(to)) return grid
  if (to.row > lastRow(grid.places, rackId) + 1) return grid
  let other: string | undefined
  for (const [id, p] of grid.places) if (key(p) === key(to)) other = id
  if (other === rackId) return grid
  if (other !== undefined && grid.draftOnly.has(other)) return grid
  const places = new Map(grid.places)
  places.set(rackId, { row: to.row, col: to.col })
  if (other !== undefined) places.set(other, from)
  return { places, rows: lastRow(places), draftOnly: grid.draftOnly }
}

const STEP: Record<GridDirection, GridPlace> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
}

/** One place in a direction, by `moveRack`'s rules. */
export function keyMove(grid: Grid, rackId: string, dir: GridDirection): Grid {
  const from = grid.places.get(rackId)
  if (!from) return grid
  const step = STEP[dir]
  return moveRack(grid, rackId, {
    row: from.row + step.row,
    col: from.col + step.col,
  })
}

/** How many installed racks have another place in `after` than in `before`. */
export function movedCount(before: Grid, after: Grid): number {
  let n = 0
  for (const [id, p] of after.places) {
    if (after.draftOnly.has(id)) continue
    const q = before.places.get(id)
    if (!q || key(q) !== key(p)) n++
  }
  return n
}

/** The places to save: installed racks only, by row, then column. */
export function toPlaces(grid: Grid, racks: GridRack[]): RackPlace[] {
  const out: RackPlace[] = []
  for (const r of racks) {
    const p = grid.places.get(r.rackId)
    if (!r.draftOnly && p)
      out.push({ rackId: r.rackId, row: p.row, col: p.col })
  }
  return out.sort((a, b) => a.row - b.row || a.col - b.col)
}

/** The grid as rows of 5 for drawing; an empty place is null. */
export function gridRows(grid: Grid): (string | null)[][] {
  const rows = Array.from({ length: grid.rows }, () =>
    Array<string | null>(GRID_COLS).fill(null),
  )
  for (const [id, p] of grid.places) rows[p.row - 1]![p.col - 1] = id
  return rows
}

/** The rack's row, in column order (for the rack level's strip); [] if unknown. */
export function rowOf(grid: Grid, rackId: string): string[] {
  const row = grid.places.get(rackId)?.row
  if (row === undefined) return []
  return [...grid.places]
    .filter(([, p]) => p.row === row)
    .sort(([, a], [, b]) => a.col - b.col)
    .map(([id]) => id)
}
