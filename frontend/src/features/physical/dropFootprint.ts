import { unitText } from '../../shared/equipment'
import type { TextPiece } from '../../shared/textPieces'
import type { Equipment } from '../../shared/types'
import {
  canHalf,
  defaultRackItemHeight,
  occupiedUnits,
  startHeight,
  type NewItem,
} from '../planning/boxModel'
import { canTakeHalf } from '../planning/placement'
import type { Side, Zone } from './halfZones'

/**
 * What is dragged over a rack in a plan, for its footprint (M5d part 5): its
 * height, its side when it is a half device, whether it can take one half of
 * a unit, and the equipment itself when it is moved (absent: a library item).
 */
export interface Dragged {
  height: number
  half?: Side
  canHalf: boolean
  /** A move: the equipment, whose own units are free to it; it goes up from the unit dropped on (its lowest). */
  equipmentId?: string
  /** A library HDF: its box opens at the largest height up to `height` that fits there (D51). */
  shrinks?: boolean
}

/** A moved equipment as dragged. */
export const draggedEquipment = (
  e: Pick<Equipment, 'id' | 'height' | 'kind' | 'half'>,
): Dragged => ({
  height: e.height,
  ...(e.half ? { half: e.half } : {}),
  canHalf: canTakeHalf(e),
  equipmentId: e.id,
})

/** A library item as dragged: a model's height, a rack item's default height, an HDF's (the last one added, or the default), else 1U. */
export function draggedItem(
  item: NewItem,
  heights: { modelHeight?: number; hdfHeight?: number },
): Dragged {
  if (item.type === 'hdf')
    return { height: heights.hdfHeight ?? 1, canHalf: false, shrinks: true }
  const height =
    item.type === 'model'
      ? (heights.modelHeight ?? 1)
      : item.type === 'rack_item'
        ? defaultRackItemHeight(item.itemType)
        : 1
  return { height, canHalf: canHalf(item, height) }
}

/** The units a drop would cover (inside the rack, low to high), its half, and why it does not fit. */
export interface Footprint {
  units: number[]
  half?: Side
  fits: boolean
  why?: TextPiece[]
}

/**
 * The footprint of a drop on unit `unit`: a library item stacks down from it
 * (the add box's top), a moved device goes up from it (its lowest unit); a
 * half device covers the half the drop zone gives, and an item that can take
 * a half covers the free half of a shared unit it is dropped on; everything
 * else the full width. It does not fit when a unit is taken by other
 * equipment (the one nearest the unit dropped on is named) or when it runs
 * past the top or bottom of the rack. Pure; a drawing aid and the drop's guard.
 */
export function dropFootprint(input: {
  equipment: readonly Pick<
    Equipment,
    'id' | 'name' | 'rackId' | 'unit' | 'height' | 'half'
  >[]
  rackId: string
  rackUnits: number
  unit: number
  /** On a wholly free unit, the zone `dropZone` gives; on the free half of a shared unit, that half. */
  zone: Zone
  /** Dropped on the free half of a shared unit. */
  onHalf?: boolean
  dragged: Dragged
}): Footprint {
  const { rackId, rackUnits, unit, zone, onHalf, dragged } = input
  const others = input.equipment.filter(
    (e) => e.rackId === rackId && e.id !== dragged.equipmentId,
  )
  const zoneHalf = zone === 'whole' ? undefined : zone
  const half: Side | undefined = onHalf
    ? dragged.half || dragged.canHalf
      ? zoneHalf
      : undefined
    : dragged.half
      ? (zoneHalf ?? dragged.half)
      : undefined
  const height = half
    ? 1
    : dragged.shrinks
      ? startHeight(
          occupiedUnits(others as Equipment[], rackId),
          { units: rackUnits },
          unit,
          dragged.height,
        )
      : dragged.height
  const up = dragged.equipmentId !== undefined
  const low = up ? unit : unit - height + 1
  const high = low + height - 1
  const units: number[] = []
  for (let u = Math.max(low, 1); u <= Math.min(high, rackUnits); u++)
    units.push(u)
  const at = { units, ...(half ? { half } : {}) }
  // Nearest the unit dropped on first: up for a move, down for a library item.
  const order = up ? units : [...units].reverse()
  for (const u of order) {
    const taker = others.find(
      (e) =>
        u >= e.unit &&
        u < e.unit + e.height &&
        (!half || !e.half || e.half === half),
    )
    if (taker)
      return {
        ...at,
        fits: false,
        why: [
          { text: `${unitText({ unit: u })} is taken by ` },
          { name: taker.name },
        ],
      }
  }
  if (units.length < height) {
    const past = height - units.length
    const edge = high > rackUnits ? 'top' : 'bottom'
    return {
      ...at,
      fits: false,
      why: [
        {
          text: `Needs ${height}U, only ${units.length}U free here: ${past}U past the ${edge} of the rack`,
        },
      ],
    }
  }
  return { ...at, fits: true }
}

/** Whether the drag says enough (its height) for a footprint: a drag from elsewhere does not. */
export const isDragged = (d: Partial<Dragged> | undefined): d is Dragged =>
  d?.height !== undefined && d.canHalf !== undefined
