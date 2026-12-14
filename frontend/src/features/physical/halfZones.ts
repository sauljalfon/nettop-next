/**
 * The free unit's halves in a plan (D61 Q3), pure: where the pointer is over a
 * free unit, and when the unit shows its two halves. Drawing aids only: a
 * click or a drop calls today's handlers with the half that is lit.
 */
export type Zone = 'left' | 'whole' | 'right'

/** The outer thirds are the halves, the middle third the whole unit (the default, D59). */
export function halfZone(x: number, width: number): Zone {
  if (!(width > 0)) return 'whole'
  const at = x / width
  if (at < 1 / 3) return 'left'
  if (at > 2 / 3) return 'right'
  return 'whole'
}

/**
 * Whether a free unit shows its two halves: only in a plan; while a 1U item
 * that is not an HDF is dragged over it; on hover (unless the picked entry
 * cannot be half width); while the add box is open on it with an item that can
 * be half width. Never for an HDF or a 2U+ item.
 */
export function showHalves(input: {
  canEdit: boolean
  /** The pointer (or a drag) is over this unit. */
  hover: boolean
  /** Something is being dragged (`addSession.dragging`). */
  dragging?: { canHalf: boolean; half?: 'left' | 'right' }
  /** A library entry picked by a click. */
  picked?: { canHalf: boolean }
  /** The add box is open on this unit. */
  box?: { canHalf: boolean }
}): boolean {
  const { canEdit, hover, dragging, picked, box } = input
  if (!canEdit) return false
  if (dragging) return dragging.canHalf && hover
  if (box) return box.canHalf
  return hover && (picked?.canHalf ?? true)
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

/**
 * Where a drop lands for the zone under the pointer: the zone itself, except
 * that a half device dragged over the middle keeps its own side (a move keeps
 * the device's half unless dropped on the other one), so what is lit is where it lands.
 */
export function landing(
  zone: Zone,
  dragging: { canHalf: boolean; half?: 'left' | 'right' } | undefined,
): Zone {
  return zone === 'whole' && dragging?.half ? dragging.half : zone
}

/** What the open add box shows on the rack: the units it will take, and the half when Half width is on. */
export interface BoxPreview {
  units: ReadonlySet<number>
  half?: 'left' | 'right'
  /** The box's item can be half width (1U, not an HDF). */
  canHalf: boolean
}
