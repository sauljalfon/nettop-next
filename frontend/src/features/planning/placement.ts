import { unitText } from '../../shared/equipment'
import type { Equipment, Placement, Snapshot } from '../../shared/types'
import type { SiteBranch } from '../patching/patching'

/** Whether the equipment can take one half of a unit: 1U and not an HDF (D59). */
export const canTakeHalf = (e: Pick<Equipment, 'height' | 'kind'>): boolean =>
  e.height === 1 && e.kind !== 'hdf'

/**
 * The lowest unit of a rack where the equipment fits (its height, inside the rack, off every
 * other piece of equipment); the unit above the rack when none does. Never changes topology.
 */
export function lowestFreeUnit(
  snapshot: Pick<Snapshot, 'equipment' | 'racks'>,
  rackId: string,
  equipmentId: string,
): number {
  const item = snapshot.equipment.find((e) => e.id === equipmentId)
  const rack = snapshot.racks.find((r) => r.id === rackId)
  if (!item || !rack) return 1
  const occupied = new Set(
    snapshot.equipment
      .filter((e) => e.rackId === rackId && e.id !== equipmentId)
      .flatMap((e) => Array.from({ length: e.height }, (_, i) => e.unit + i)),
  )
  const first = Array.from({ length: rack.units }, (_, i) => i + 1).find(
    (u) =>
      u + item.height - 1 <= rack.units &&
      Array.from({ length: item.height }, (_, i) => u + i).every(
        (slot) => !occupied.has(slot),
      ),
  )
  return first ?? rack.units + 1
}

/**
 * The `move_equipment` placement of every move flow (a drag, ⋯ Move to another rack…): the
 * unit asked for, else the rack's lowest free one. `half` given: that half (a drop on a free
 * half, the Move form's To list); `null`: the whole unit (the Move form with Half width off);
 * omitted: the device's current half, so a half device keeps its side (a move without `half`
 * would put it on the whole unit).
 */
export function movePlacement(
  snapshot: Pick<Snapshot, 'equipment' | 'racks'>,
  equipmentId: string,
  rackId: string,
  unit?: number,
  half?: 'left' | 'right' | null,
): Placement | undefined {
  const item = snapshot.equipment.find((e) => e.id === equipmentId)
  if (!item || !snapshot.racks.some((r) => r.id === rackId)) return undefined
  const side = half === undefined ? item.half : (half ?? undefined)
  return {
    equipmentId,
    rackId,
    unit: unit ?? lowestFreeUnit(snapshot, rackId, equipmentId),
    ...(side ? { half: side } : {}),
  }
}

export interface FreeHalf {
  unit: number
  half: 'left' | 'right'
}

/**
 * Every free half of a rack (the Move form's To list with Half width on): a unit that holds
 * no full-width device, and a half of it nothing sits on, ignoring the device itself;
 * bottom up, left before right.
 */
export function freeHalves(
  snapshot: Pick<Snapshot, 'equipment' | 'racks'>,
  rackId: string,
  equipmentId: string,
): FreeHalf[] {
  const rack = snapshot.racks.find((r) => r.id === rackId)
  if (!rack) return []
  const whole = new Set<number>()
  const taken = new Set<string>()
  for (const e of snapshot.equipment) {
    if (e.rackId !== rackId || e.id === equipmentId) continue
    if (e.half) taken.add(`${e.unit}:${e.half}`)
    else for (let i = 0; i < e.height; i++) whole.add(e.unit + i)
  }
  const out: FreeHalf[] = []
  for (let unit = 1; unit <= rack.units; unit++) {
    if (whole.has(unit)) continue
    for (const half of ['left', 'right'] as const)
      if (!taken.has(`${unit}:${half}`)) out.push({ unit, half })
  }
  return out
}

/** A free half as the To list names it: "U7 right half". */
export const halfOptionText = (h: FreeHalf): string =>
  `${unitText({ unit: h.unit, half: h.half })} half`

/** The rack's place as separate names, site › node › rack (the Move form's "Now:" line). */
export function rackPlace(
  tree: readonly SiteBranch[],
  rackId: string,
): string[] {
  for (const site of tree)
    for (const node of site.nodes)
      for (const rack of node.racks)
        if (rack.id === rackId) return [site.name, node.name, rack.name]
  return []
}
