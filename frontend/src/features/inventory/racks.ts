import type { Equipment, Snapshot } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { gapText, rackFill } from '../physical/rackFill'
import type { InventoryRow } from './rows'

/** The heights a Fits pill offers. */
export const FIT_HEIGHTS = [1, 2, 4, 8] as const

/**
 * One row per rack from the snapshot: the units its equipment covers (unit to
 * unit + height − 1, as the snapshot has them, so in a plan the proposed
 * places), the free units and the largest free gap ("8U, U3–10"), and which
 * heights fit in it. The counts are `rackFill`'s, as the rack's heading reads.
 */
export function buildRackRows(
  snapshot: Snapshot,
  index: SnapshotIndex,
): InventoryRow[] {
  const byRack = new Map<string, Equipment[]>()
  for (const e of snapshot.equipment) {
    const list = byRack.get(e.rackId)
    if (list) list.push(e)
    else byRack.set(e.rackId, [e])
  }
  return snapshot.racks.map((r, i): InventoryRow => {
    const placed = byRack.get(r.id) ?? []
    const fill = rackFill(r.units, placed)
    const best = fill.largest?.size ?? 0
    const fits = FIT_HEIGHTS.filter((h) => best >= h).map((h) => `${h}U`)
    const node = index.nodes.get(r.nodeId)
    return {
      key: r.id,
      equipmentId: '',
      rackId: r.id,
      icon: 'rack',
      proposed: false,
      i,
      values: {
        rack: r.name,
        site: index.sites.get(node?.siteId ?? '')?.name ?? '',
        node: node?.name ?? '',
        units: String(r.units),
        used: String(fill.used),
        free: String(fill.free),
        gap: gapText(fill),
        count: String(placed.length),
        fits: fits.join(', '),
      },
      raw: { gap: String(best) },
      pieces: {},
      lists: { fits },
    }
  })
}
