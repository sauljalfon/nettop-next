import { hasPorts } from '../../shared/equipment'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { faceFor } from './equipmentModel'
import type { FaceEndpoint } from './faces'

/** One port (a panel's or HDF's position) as a dot on its rack block (R6). */
export interface PortDot {
  /** Its own side or, for a position, either side has a cable. */
  cabled: boolean
  /** A cabled port's network (a position's circuit); null when free or unresolved. */
  networkId: string | null
}

/**
 * The dots of an equipment's rack block (R6): one per port in face order (a
 * switch's port order; a panel by position; an HDF row by row, A to D, 1 to
 * 6). A position is one dot, cabled when either side is, as the rack's list
 * counts it. None for a rack item.
 */
export function portDots(index: SnapshotIndex, equipmentId: string): PortDot[] {
  const e = index.equipment.get(equipmentId)
  if (!e || !hasPorts(e)) return []
  const dot = (...cells: FaceEndpoint[]): PortDot => {
    const on = cells.filter((c) => c.cabled)
    return {
      cabled: on.length > 0,
      networkId: on.find((c) => c.networkId)?.networkId ?? null,
    }
  }
  if (e.kind === 'switch') {
    const face = faceFor(index, e, undefined, {})
    return face.kind === 'switch' ? face.rows.flat().map((c) => dot(c)) : []
  }
  const front = faceFor(index, e, 'front', {})
  const rear = faceFor(index, e, 'rear', {})
  if (front.kind === 'panel' && rear.kind === 'panel')
    return front.face.positions.map((c, i) =>
      dot(c, ...(rear.face.positions[i] ? [rear.face.positions[i]] : [])),
    )
  if (front.kind === 'hdf' && rear.kind === 'hdf')
    return front.face.blocks.flatMap((b, i) =>
      b.positions.map((c, j) => dot(c, rear.face.blocks[i].positions[j])),
    )
  return []
}

/** The dots' title and accessible text: "12 of 48 ports used". */
export const dotsLabel = (dots: readonly PortDot[]) =>
  `${dots.filter((d) => d.cabled).length} of ${dots.length} ports used`

/** A dot and the gap between dots: 5 px and 2 px with the rack alone, 4 px and 1 px beside a chosen unit (call 4). */
export const DOT_SIZES = {
  wide: { dot: 5, gap: 2 },
  narrow: { dot: 4, gap: 1 },
} as const

export type DotSize = { dot: number; gap: number }

/** The dots' width: `rows` rows (two; an HDF its row count), filled column by column. */
export function dotsWidth(count: number, rows: number, size: DotSize): number {
  const columns = Math.ceil(count / Math.max(1, rows))
  return columns * size.dot + Math.max(0, columns - 1) * size.gap
}

/**
 * What the compact cabinet's width leaves a block's text and dots: the
 * cabinet's padding (8 + 14), the unit column (26) and its gap (8), the
 * block's padding (12 + 6) and border (2), and the gap before the dots (6).
 * Mirrors `.rack-cabinet.compact` and its `.rack-block` in physical.css.
 */
export const BLOCK_CHROME_PX = 82

/** The least room a block's name keeps beside its dots. */
export const NAME_MIN_PX = 96

/**
 * Whether a block draws its port dots (R6): a block of 1U or more with ports,
 * never a half, and only when its name keeps 96 px beside them.
 */
export function showDots({
  cabinetWidth,
  count,
  rows,
  size,
  half,
  blockHeight,
}: {
  /** The cabinet's inner width (its clientWidth: no scrollbar). */
  cabinetWidth: number
  count: number
  rows: number
  size: DotSize
  half?: 'left' | 'right'
  /** The block's height: the dots' rows must fit inside it (a tall HDF in a short block). */
  blockHeight?: number
}): boolean {
  if (half || count === 0) return false
  const tall = rows * size.dot + Math.max(0, rows - 1) * size.gap
  if (blockHeight !== undefined && tall > blockHeight - 2) return false
  return (
    cabinetWidth - BLOCK_CHROME_PX - dotsWidth(count, rows, size) >= NAME_MIN_PX
  )
}

/**
 * What a node card's mini block leaves its dots at the least place width
 * (`--rack-place-min`, 200): the card's border (1 + 1) and padding (12 + 12),
 * the mini rack's rails (4 + 4) and the block's padding (6 + 4). Mirrors
 * `.rack-room`, `.rack-preview` and `.mini-block` in physical.css.
 */
export const MINI_DOTS_W = 200 - 2 - 24 - 8 - 10

/** The least height of a mini block that draws dots (Task 13). */
export const MINI_DOTS_MIN_H = 6

/** The least room a mini block's drawn name keeps beside its dots. */
export const MINI_NAME_MIN_PX = 64

/**
 * How many rows of dots a node card's mini block draws (Task 13): 4 px dots
 * with a 1 px gap, as many of its `rows` as fit the block's height with 1 px
 * above and below (an HDF, `byRow`, all its rows or none, so a drawn row is a
 * face row); 0 (none) on a block under 6 px high, on a half, with no ports,
 * when the rows are wider than the block, or when a drawn name (`named`)
 * would keep under 64 px.
 */
export function miniDotRows({
  count,
  rows,
  blockHeight,
  half,
  byRow = false,
  named = false,
}: {
  count: number
  rows: number
  blockHeight: number
  half?: 'left' | 'right'
  byRow?: boolean
  named?: boolean
}): number {
  if (half || count === 0 || blockHeight < MINI_DOTS_MIN_H) return 0
  const size = DOT_SIZES.narrow
  const fit = Math.floor((blockHeight - 2 + size.gap) / (size.dot + size.gap))
  const want = Math.max(1, rows)
  if (byRow && fit < want) return 0
  const r = Math.max(1, Math.min(want, fit))
  const room = MINI_DOTS_W - (named ? MINI_NAME_MIN_PX : 0)
  return dotsWidth(count, r, size) <= room ? r : 0
}
