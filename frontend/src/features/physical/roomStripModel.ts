import { sortedByName, type FreeRun } from './explorerModel'
import { gridRows, type Grid } from './rackGrid'

/**
 * The node's racks in a row above the rack (Q5, C2): the rack's own row of the
 * room, in column order, `places` keeping the gaps (null) and `row` its number;
 * without a grid (or a rack the grid does not hold) all the node's racks in
 * name order (numbers as numbers). `racks` are the places that hold a rack, and
 * `current` the index of the current rack among them (-1 when it is not there).
 */
export function roomStrip<T extends { rackId: string; name: string }>(
  previews: readonly T[],
  currentRackId: string,
  grid?: Grid,
): { racks: T[]; places: (T | null)[]; current: number; row?: number } {
  const row = grid?.places.get(currentRackId)?.row
  if (grid && row !== undefined) {
    const byId = new Map(previews.map((p) => [p.rackId, p]))
    const places = (gridRows(grid)[row - 1] ?? []).map((id) =>
      id === null ? null : (byId.get(id) ?? null),
    )
    const racks = places.filter((p): p is T => p !== null)
    return {
      racks,
      places,
      current: racks.findIndex((r) => r.rackId === currentRackId),
      row,
    }
  }
  const racks = sortedByName(previews)
  return {
    racks,
    places: racks,
    current: racks.findIndex((r) => r.rackId === currentRackId),
  }
}

/** The strip shows only for a node of two racks or more: one rack would repeat the rack below. */
export const showsStrip = (racks: readonly unknown[]): boolean =>
  racks.length > 1

/**
 * The strip is one Tab stop (roving, like the rail): where ← → Home End move
 * the focus from `at` among `count` racks, wrapping; undefined for any other key.
 */
export function stripKeyTarget(
  key: string,
  at: number,
  count: number,
): number | undefined {
  if (at < 0 || count <= 0) return undefined
  const to =
    key === 'ArrowRight'
      ? at + 1
      : key === 'ArrowLeft'
        ? at - 1
        : key === 'Home'
          ? 0
          : key === 'End'
            ? count - 1
            : undefined
  return to === undefined ? undefined : (to + count) % count
}

/**
 * How the strip draws its racks (the owner, 2026-12-14): the mini racks above
 * the rack while it is shown alone; once a unit is chosen, the rack names on
 * the page heading's line (adding no height), so the face and the path card
 * keep the room (D50, D61 Q1).
 */
export type StripMode = 'racks' | 'names'
export const stripMode = (chosenEquipmentId: string | undefined): StripMode =>
  chosenEquipmentId ? 'names' : 'racks'

/** The strip's racks share one height: at most 6px a unit, a tall rack scaled into 96px. */
export const STRIP_RACK_PX = 96
export const stripUnitPx = (units: number): number =>
  Math.min(6, STRIP_RACK_PX / Math.max(units, 1))

/** A mini rack block shows its name only from 2U, and only when it is this tall. */
export const MINI_NAME_PX = 14
export const miniShowsName = (
  block: { height: number; half?: 'left' | 'right' },
  unitPx: number,
): boolean =>
  !block.half && block.height >= 2 && block.height * unitPx >= MINI_NAME_PX

/** A free run says its size ("9U") when it is this tall (Phys-8). */
export const FREE_LABEL_PX = 18
export function freeRunLabel(run: FreeRun, unitPx: number): string | undefined {
  const size = run.top - run.bottom + 1
  return size * unitPx >= FREE_LABEL_PX ? `${size}U` : undefined
}

/**
 * The focus carried across the strip's change of mount (the heading's names
 * while a unit is chosen, RackLevel's mini racks otherwise): the old mount
 * `leave`s saying whether it held the focus, the new one `take`s it once and
 * focuses its current rack; `expire` drops a hand-off no mount took.
 */
export function focusHandoff() {
  let wanted = false
  return {
    leave(hadFocus: boolean) {
      wanted = hadFocus
    },
    take(): boolean {
      const was = wanted
      wanted = false
      return was
    },
    expire() {
      wanted = false
    },
  }
}

/** The one hand-off every RoomStrip shares. */
export const stripFocus = focusHandoff()
