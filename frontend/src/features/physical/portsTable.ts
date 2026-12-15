import { hasPorts } from '../../shared/equipment'
import type { TextPiece } from '../../shared/textPieces'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { readableEndpointPieces } from '../pathfinding/hops'
import { faceFor } from './equipmentModel'
import type { FaceEndpoint } from './faces'

/** One row of the equipment page's ports table (R7). */
export interface PortRow {
  endpointId: string
  /** "Port 1" (a port's own label, a name), "3" (a panel position), "1A/3" (an HDF position). */
  port: TextPiece[]
  state: 'cabled' | 'free'
  /** The cable's label, else its ID; null when free. */
  cable: string | null
  /** The far end: its equipment's name and its port, apart. */
  far: { name: TextPiece[]; port: TextPiece[] } | null
  /** The network of a cabled jack (its circuit's on a passive); null when free. */
  networkId: string | null
  /** The port reaches an AGG or BB (the uplinks summary's ↑). */
  up: boolean
}

/**
 * The rows of the ports table (R7): every port of the equipment, or every
 * position of the side shown on a panel or HDF, cabled first, then in the
 * face's order (a switch's port order; an HDF row by row, A to D, 1 to 6).
 * Built from the face the page already draws, so the table and the jacks
 * agree: the same endpoints, states and networks. None for a rack item.
 */
export function portsTable(
  index: SnapshotIndex,
  equipmentId: string,
  side?: 'front' | 'rear',
  uplinkIds?: ReadonlySet<string>,
): PortRow[] {
  const e = index.equipment.get(equipmentId)
  if (!e || !hasPorts(e)) return []
  const face = faceFor(index, e, side, {})
  const cells: { cell: FaceEndpoint; port: TextPiece[] }[] =
    face.kind === 'switch'
      ? face.rows.flat().map((cell) => ({ cell, port: [{ name: cell.label }] }))
      : face.kind === 'panel'
        ? face.face.positions.map((cell) => ({
            cell,
            port: [{ text: String(cell.position) }],
          }))
        : face.face.blocks.flatMap((b) =>
            b.positions.map((cell) => ({
              cell,
              port: [{ text: `${b.label}/${cell.position}` }],
            })),
          )
  const rows: PortRow[] = []
  for (const { cell, port } of cells) {
    if (!cell.endpointId) continue
    const link = cell.cable && index.cableById.get(cell.cable.linkId)
    const farPieces = cell.cable
      ? readableEndpointPieces(index, cell.cable.farEndpointId)
      : undefined
    rows.push({
      endpointId: cell.endpointId,
      port,
      state: cell.cabled ? 'cabled' : 'free',
      cable: link ? link.label || link.id : null,
      far: farPieces
        ? { name: farPieces.slice(0, 1), port: farPieces.slice(2) }
        : null,
      networkId: cell.cabled ? (cell.networkId ?? null) : null,
      up: !!uplinkIds?.has(cell.endpointId),
    })
  }
  // Cabled first; the sort is stable, so each half keeps the face's order.
  return [
    ...rows.filter((r) => r.state === 'cabled'),
    ...rows.filter((r) => r.state === 'free'),
  ]
}

/** The table's head after "Ports": "48 · 12 cabled · 36 free · a row chooses its jack". */
export function portsHead(rows: readonly PortRow[]): string {
  const cabled = rows.filter((r) => r.state === 'cabled').length
  return `${rows.length} · ${cabled} cabled · ${rows.length - cabled} free · a row chooses its jack`
}

/**
 * The line under the face when a free jack is chosen (R7): "Port 4 has no
 * cable, so it has no path." A switch port's label is said as it is unless it
 * is a bare number; a position is "Position …".
 */
export function noPathLine(
  kind: 'switch' | 'panel' | 'hdf',
  label: string,
): string {
  const what =
    kind !== 'switch'
      ? `Position ${label}`
      : /^\d+$/.test(label)
        ? `Port ${label}`
        : label
  return `${what} has no cable, so it has no path.`
}

/** A row moved to with the arrows, and the chosen jack it was moved under. */
export interface RowFocus {
  id: string
  under: string | undefined
}

/**
 * The table's one tab stop: the row last moved to with the arrows while the
 * choice has not changed since, else the chosen row, else the first. A jack
 * chosen on the face later wins, so Tab never lands on a stale row.
 */
export function tabStop(
  rows: readonly PortRow[],
  focus: RowFocus | undefined,
  selected: string | undefined,
): string | undefined {
  const has = (id?: string) => !!id && rows.some((r) => r.endpointId === id)
  if (focus && focus.under === selected && has(focus.id)) return focus.id
  return has(selected) ? selected : rows[0]?.endpointId
}

/**
 * The table box's new scrollTop that brings a row into view below its sticky
 * head, or undefined when it is in view. Only the box scrolls, never the page.
 */
export function revealRow(
  row: { top: number; bottom: number },
  box: { top: number; bottom: number; scrollTop: number; head: number },
): number | undefined {
  const top = box.top + box.head
  if (row.top < top) return box.scrollTop - (top - row.top)
  if (row.bottom > box.bottom) return box.scrollTop + (row.bottom - box.bottom)
  return undefined
}

/**
 * The row a roving key moves to in a table of `count` rows (the ports table, the
 * rack's list): ↑ ↓ one row, stopping at the ends; Home and End the first and last.
 * Undefined for any other key, or an empty table.
 */
export function rovingTo(
  key: string,
  at: number,
  count: number,
): number | undefined {
  if (count === 0) return undefined
  switch (key) {
    case 'ArrowDown':
      return Math.min(count - 1, at + 1)
    case 'ArrowUp':
      return Math.max(0, at - 1)
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return undefined
  }
}
