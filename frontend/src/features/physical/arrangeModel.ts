import type { TextPiece } from '../../shared/textPieces'
import type { RackPlace } from '../../shared/types'
import {
  GRID_COLS,
  moveRack,
  placeRacks,
  toPlaces,
  type Grid,
  type GridDirection,
  type GridPlace,
  type GridRack,
} from './rackGrid'

/**
 * Arrange mode's words and outcomes (C2, the approved demo): what a drop or an
 * arrow key does to the grid, what it says, and which rows are drawn. Names
 * stay pieces; only `aria-label` and `title`, which hold one string, join them.
 */

/** The words of the approved demo, verbatim. */
export const WORDS = {
  entry: 'Arrange racks',
  barLead: 'Arranging racks',
  barRest: ' · drag a rack, or use the arrow keys',
  cancel: 'Cancel',
  done: 'Done',
  newRow: 'New row',
  saved: 'Saved · racks arranged',
  discardQuestion: 'Discard the new arrangement?',
  discardNote: 'The racks go back to where they were. Nothing is saved.',
  keep: 'Keep arranging',
  discard: 'Discard',
  hint: 'Arrow keys move the rack one place; onto another rack swaps them. Done saves; Escape cancels.',
  entered:
    'Arranging racks. Arrow keys move the focused rack; Done saves, Escape cancels.',
  savedAnnounce: 'Racks arranged and saved.',
  nothingToSave: 'No changes to save.',
  cancelled: 'Arranging cancelled; the racks are back where they were.',
  empty: 'Empty',
} as const

/** The bar's count: "No moves yet", "1 rack moved", "2 racks moved". */
export const movedText = (n: number) =>
  n === 0 ? 'No moves yet' : `${n} rack${n > 1 ? 's' : ''} moved`

export const placeText = (p: GridPlace) => `row ${p.row}, place ${p.col}`

const key = (p: GridPlace) => `${p.row},${p.col}`

/** The last used row without one rack (0 for none): the new row is the one below. */
function lastRowWithout(grid: Grid, rackId: string): number {
  let rows = 0
  for (const [id, p] of grid.places)
    if (id !== rackId) rows = Math.max(rows, p.row)
  return rows
}

/** Inside columns 1–5, from row 1, at most one row below every other rack. */
export const canDropAt = (grid: Grid, rackId: string, to: GridPlace) =>
  Number.isInteger(to.row) &&
  Number.isInteger(to.col) &&
  to.row >= 1 &&
  to.col >= 1 &&
  to.col <= GRID_COLS &&
  to.row <= lastRowWithout(grid, rackId) + 1

function rackAt(grid: Grid, to: GridPlace): string | undefined {
  for (const [id, p] of grid.places) if (key(p) === key(to)) return id
  return undefined
}

/** A move and what it says; no message when nothing happens (its own place, out of reach). */
export type MoveOutcome = { grid: Grid; message?: TextPiece[] }

/**
 * A drop on a place: an empty one moves the rack there, another installed rack
 * swaps the two, a draft-only rack refuses (and says so).
 */
export function dropOutcome(
  grid: Grid,
  rackId: string,
  to: GridPlace,
  nameOf: (id: string) => string,
): MoveOutcome {
  const from = grid.places.get(rackId)
  if (!from) return { grid }
  const other = rackAt(grid, to)
  if (other !== undefined && other !== rackId && grid.draftOnly.has(other))
    return {
      grid,
      message: [
        { name: nameOf(other) },
        { text: ' is only in a draft; ' },
        { name: nameOf(rackId) },
        { text: ` stays in ${placeText(from)}.` },
      ],
    }
  const next = moveRack(grid, rackId, to)
  if (next === grid) return { grid }
  if (other !== undefined)
    return {
      grid: next,
      message: [
        { name: nameOf(rackId) },
        { text: ' swapped with ' },
        { name: nameOf(other) },
        { text: '.' },
      ],
    }
  const newRow = to.row > lastRowWithout(grid, rackId)
  return {
    grid: next,
    message: [
      { name: nameOf(rackId) },
      { text: ` moved to ${placeText(to)}${newRow ? ', a new row' : ''}.` },
    ],
  }
}

const STEP: Record<GridDirection, GridPlace> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
}

/** An arrow key on a focused name bar: one place, or why not at an edge. */
export function keyOutcome(
  grid: Grid,
  rackId: string,
  dir: GridDirection,
  nameOf: (id: string) => string,
): MoveOutcome {
  const from = grid.places.get(rackId)
  if (!from || grid.draftOnly.has(rackId)) return { grid }
  const edge = (text: string): MoveOutcome => ({
    grid,
    message: [{ name: nameOf(rackId) }, { text }],
  })
  if (dir === 'left' && from.col === 1)
    return edge(` is already at the start of row ${from.row}.`)
  if (dir === 'right' && from.col === GRID_COLS)
    return edge(` is already at the end of row ${from.row}.`)
  if (dir === 'up' && from.row === 1)
    return edge(' is already in the first row.')
  if (dir === 'down' && from.row + 1 > lastRowWithout(grid, rackId) + 1)
    return edge(' is already in the last row.')
  const step = STEP[dir]
  return dropOutcome(
    grid,
    rackId,
    { row: from.row + step.row, col: from.col + step.col },
    nameOf,
  )
}

/**
 * While dragging: the grid as it would stand with the rack dropped where the
 * pointer is; over a draft-only rack nothing moves and that rack is named.
 */
export function dragPreview(
  grid: Grid,
  rackId: string,
  to: GridPlace | undefined,
): { shown: Grid; refusedBy?: string } {
  if (!to) return { shown: grid }
  const other = rackAt(grid, to)
  if (other !== undefined && other !== rackId && grid.draftOnly.has(other))
    return { shown: grid, refusedBy: other }
  return { shown: moveRack(grid, rackId, to) }
}

/** The rows drawn: the grid's, and while arranging one empty row more (New row). */
export const drawnRows = (base: Grid, shown: Grid, arranging: boolean) =>
  arranging ? Math.max(base.rows + 1, shown.rows) : base.rows

/** The row numbers to draw: all of them, or with a search only rows holding a match. */
export function rowsToDraw(
  grid: Grid,
  rows: number,
  keep?: ReadonlySet<string>,
): number[] {
  const all = Array.from({ length: rows }, (_, i) => i + 1)
  if (!keep) return all
  const used = new Set<number>()
  for (const [id, p] of grid.places) if (keep.has(id)) used.add(p.row)
  return all.filter((r) => used.has(r))
}

/**
 * The grid kept while arranging when the node's racks change under it (a
 * refetch): the same grid when nothing changed; otherwise its places are kept,
 * a gone rack is dropped and a new one takes the first free place.
 */
export function fitGrid(grid: Grid, racks: GridRack[]): Grid {
  const same =
    racks.length === grid.places.size &&
    racks.every(
      (r) =>
        grid.places.has(r.rackId) &&
        grid.draftOnly.has(r.rackId) === r.draftOnly,
    )
  return same ? grid : placeRacks(racks, toPlaces(grid, racks))
}

/** The tooltip of a draft-only rack's name bar while arranging (one string: a title). */
export const draftTitle = (name: string, plan: string | undefined) =>
  `${name} is only in ${plan ? `the plan ${plan}` : 'a draft'}. It can be arranged once the plan is recorded.`

/** What a draft-only rack says when it is clicked, dragged or keyed while arranging. */
export const draftWhy = (
  name: string,
  plan: string | undefined,
): TextPiece[] => [
  { name },
  { text: ' is only in ' },
  ...(plan ? [{ text: 'the plan ' }, { name: plan }] : [{ text: 'a draft' }]),
  { text: '; it gets a place once the plan is recorded.' },
]

/** The name bar's accessible name while arranging. */
export const barLabel = (name: string, p: GridPlace, draftOnly: boolean) =>
  `${name}, ${placeText(p)}${draftOnly ? ', proposed, not movable' : ''}`

/**
 * The places Done saves (the whole arrangement replaces the node's): the
 * installed racks on screen, plus the saved place of each installed rack the
 * open plan hides (deleted in the draft), unless a rack on screen now stands
 * in that place. So a draft that may never be recorded loses no shared place.
 */
export function placesToSave(
  grid: Grid,
  racks: GridRack[],
  saved: readonly RackPlace[],
): RackPlace[] {
  const shown = new Set(racks.map((r) => r.rackId))
  const taken = new Set([...grid.places.values()].map(key))
  const kept = saved.filter((s) => !shown.has(s.rackId) && !taken.has(key(s)))
  return [...toPlaces(grid, racks), ...kept].sort(
    (a, b) => a.row - b.row || a.col - b.col,
  )
}
