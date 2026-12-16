/**
 * A free unit's halves in a plan (D61, amended 2026-12-16), pure. A wholly
 * free unit is one whole unit wherever it is clicked or dropped on; Half width
 * is chosen in the add box. Its halves are drawn only while a half device is
 * dragged over it (it lands on the side it is dropped on) and while the add
 * box is open on it with Half width on. Drawing aids only.
 */
export type Zone = 'left' | 'whole' | 'right'
export type Side = 'left' | 'right'

/**
 * Where a drop lands on a wholly free unit: the whole unit, except for a half
 * device, which lands on the half under the pointer (the outer thirds), over
 * the middle third keeping its own side.
 */
export function dropZone(
  x: number,
  width: number,
  dragging: { half?: Side } | undefined,
): Zone {
  const own = dragging?.half
  if (!own) return 'whole'
  if (!(width > 0)) return own
  const at = x / width
  if (at < 1 / 3) return 'left'
  if (at > 2 / 3) return 'right'
  return own
}

/**
 * Whether a free unit shows its two halves: only in a plan, while a half
 * device is dragged over it, or while the add box is open on it with Half
 * width on (`boxHalf`, the side it lights).
 */
export function showHalves(input: {
  canEdit: boolean
  /** The pointer (or a drag) is over this unit. */
  hover: boolean
  /** Something is being dragged (`addSession.dragging`). */
  dragging?: { half?: Side }
  /** The add box is open on this unit with Half width on: its side. */
  boxHalf?: Side
}): boolean {
  const { canEdit, hover, dragging, boxHalf } = input
  if (!canEdit) return false
  if (dragging) return !!dragging.half && hover
  return !!boxHalf
}

/** The halves a zone lights: one half, or both together for the whole unit. */
export function litHalves(zone: Zone | undefined): {
  left: boolean
  right: boolean
} {
  return {
    left: zone === 'left' || zone === 'whole',
    right: zone === 'right' || zone === 'whole',
  }
}

/** What the open add box shows on the rack: the units it will take, and the half when Half width is on. */
export interface BoxPreview {
  units: ReadonlySet<number>
  half?: Side
}
