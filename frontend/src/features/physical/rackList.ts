import { hasPorts, unitText } from '../../shared/equipment'
import { networksOf } from '../../shared/networks'
import type { TextPiece } from '../../shared/textPieces'
import type { Equipment } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { blockLines, typePieces, type BlockFacts } from './blockLines'

/** One row of the rack's list (R6, "In this rack"). */
export interface RackListRow {
  equipmentId: string
  /** The stored kind, for the Type column's icon (Identity A). */
  kind: Equipment['kind']
  /** "U33–35", "U36 left": `unitText`. */
  unit: string
  name: string
  /** The type's first word group: "Switch", "Patch panel", "HDF", "UPS"; an Other device's text is a name piece. */
  type: TextPiece[]
  /** Ports (a panel's or HDF's positions) with a cable, of all; null for a rack item. */
  ports: { used: number; total: number } | null
  /** An active device's networks, its own first; none for a passive or a rack item. */
  networkIds: string[]
}

const HALF_ORDER = { left: 0, right: 1 } as const

/**
 * The rack's list beside the rack alone (R6): every item, top unit first (a
 * tall device by its top unit), the two halves of a unit left then right. Ports
 * used from the snapshot index's summaries (a position cabled on either side
 * counts once), as the Inventory counts them.
 */
export function rackList(index: SnapshotIndex, rackId: string): RackListRow[] {
  const items = [...index.equipment.values()].filter((e) => e.rackId === rackId)
  const top = (e: Equipment) =>
    e.unit + (e.half ? 0 : Math.max(1, e.height) - 1)
  items.sort(
    (a, b) =>
      top(b) - top(a) ||
      (a.half ? HALF_ORDER[a.half] : -1) - (b.half ? HALF_ORDER[b.half] : -1) ||
      a.name.localeCompare(b.name),
  )
  return items.map((e) => {
    const summary = index.summaries.get(e.id)
    return {
      equipmentId: e.id,
      kind: e.kind,
      unit: unitText(e),
      name: e.name,
      type: typePieces(e),
      ports: hasPorts(e)
        ? { used: summary?.cabled ?? 0, total: summary?.total ?? 0 }
        : null,
      networkIds:
        e.role !== 'passive' && hasPorts(e) ? networksOf(index, e) : [],
    }
  })
}

/** The list's head after "In this rack": "6 items, top unit first · a row chooses its unit". */
export const rackListHead = (rows: readonly RackListRow[]) =>
  `${rows.length} ${rows.length === 1 ? 'item' : 'items'}, top unit first · a row chooses its unit`

/** The line under the list (the rack's old floating hint goes, R6). */
export function rackHint(canEdit: boolean, empty: boolean): string {
  if (empty)
    return canEdit
      ? 'Click a free unit, or drag from the library.'
      : 'This rack is empty.'
  return 'Click a unit to see it here. Double-click a unit to open its page.'
}

/**
 * The chosen unit's line in its head (R6): the block's second line, its height
 * and its unit, "Switch · 48 ports · 1U · U39", "UPS · 2U · U1–2".
 */
export function unitLine(e: Equipment, facts: BlockFacts): TextPiece[] {
  const { second } = blockLines(e, facts)
  return [...second, { text: ` · ${e.half ? 1 : e.height}U · ${unitText(e)}` }]
}
