import { unitText } from '../../shared/equipment'
import type { Inventory, RouteMarks } from './inventory'

/** One equipment as a rack draws it: where it sits and how it is marked. */
export interface EquipmentCell {
  equipmentId: string
  /** Lowest unit (the equipment's own `unit`). */
  unit: number
  height: number
  /** Highest unit, `unit + height - 1`. */
  topUnit: number
  onRoute: boolean
  selected: boolean
  /** In a plan and not installed. */
  proposed: boolean
  /** An active device of a network other than the selected one: shown, quieter. */
  muted: boolean
}

export type ElevationRow =
  | { kind: 'free'; unit: number }
  | ({ kind: 'equipment' } & EquipmentCell)
  | {
      /** A unit with a half-width device: its two halves; a missing side is a free half. */
      kind: 'shared'
      unit: number
      left?: EquipmentCell
      right?: EquipmentCell
    }

/** Every equipment a row draws: one, or the halves of a shared unit. */
export const rowCells = (row: ElevationRow): EquipmentCell[] =>
  row.kind === 'equipment'
    ? [row]
    : row.kind === 'shared'
      ? [row.left, row.right].filter((c): c is EquipmentCell => !!c)
      : []

export interface ElevationOptions {
  marks?: RouteMarks
  selectedEquipmentId?: string
  /** The chosen network; its devices stay normal, other active devices are muted. */
  networkId?: string
  /** Equipment that is installed; any other is proposed. Absent: nothing is marked proposed. */
  installedIds?: ReadonlySet<string>
}

/**
 * A rack from the top unit down. Each equipment is one row spanning its full
 * height; units no equipment covers are free rows. Equipment that does not fit
 * the rack or overlaps one already placed is left out here (placement
 * validation rejects it elsewhere), so the rows always add up to the rack's
 * height. Unknown rack: no rows.
 */
export function rackElevation(
  inv: Inventory,
  rackId: string,
  options: ElevationOptions = {},
): ElevationRow[] {
  const rack = inv.racks.get(rackId)
  if (!rack) return []
  const placed = (inv.equipmentByRack.get(rackId) ?? [])
    .map((id) => inv.equipment.get(id)!)
    .filter(
      (e) =>
        e.unit >= 1 && e.height >= 1 && e.unit + e.height - 1 <= rack.units,
    )
    .sort((a, b) => b.unit - a.unit)

  const at = new Map<number, (typeof placed)[number]>()
  const halves = new Map<
    number,
    { left?: (typeof placed)[number]; right?: (typeof placed)[number] }
  >()
  // Full-width equipment first; a half goes only on a unit no full device covers.
  for (const e of placed) {
    if (e.half && e.height === 1) continue
    let clear = true
    for (let u = e.unit; u < e.unit + e.height; u++)
      if (at.has(u)) clear = false
    if (!clear) continue
    for (let u = e.unit; u < e.unit + e.height; u++) at.set(u, e)
  }
  for (const e of placed) {
    if (!e.half || e.height !== 1 || at.has(e.unit)) continue
    const pair = halves.get(e.unit) ?? {}
    if (pair[e.half]) continue
    pair[e.half] = e
    halves.set(e.unit, pair)
  }

  const networksOfDevice = (e: (typeof placed)[number]) =>
    inv.networks.get(e.id) ?? (e.networkId ? [e.networkId] : [])
  const cell = (e: (typeof placed)[number]): EquipmentCell => ({
    equipmentId: e.id,
    unit: e.unit,
    height: e.height,
    topUnit: e.unit + e.height - 1,
    onRoute: options.marks?.equipment.has(e.id) ?? false,
    selected: options.selectedEquipmentId === e.id,
    proposed: !!options.installedIds && !options.installedIds.has(e.id),
    // A router or firewall is muted only when none of its networks is the chosen one.
    muted:
      !!options.networkId &&
      e.role !== 'passive' &&
      e.networkId !== undefined &&
      !networksOfDevice(e).includes(options.networkId),
  })

  const rows: ElevationRow[] = []
  for (let u = rack.units; u >= 1;) {
    const pair = halves.get(u)
    if (pair) {
      rows.push({
        kind: 'shared',
        unit: u,
        ...(pair.left ? { left: cell(pair.left) } : {}),
        ...(pair.right ? { right: cell(pair.right) } : {}),
      })
      u--
      continue
    }
    const e = at.get(u)
    if (!e) {
      rows.push({ kind: 'free', unit: u })
      u--
      continue
    }
    rows.push({ kind: 'equipment', ...cell(e) })
    u = e.unit - 1
  }
  return rows
}

/**
 * The equipment drawn just above (`previous`, the next higher unit) and just
 * below (`next`) one equipment in its rack. Rack items count; so does proposed
 * equipment when the inventory is a plan's.
 */
export function rackNeighbours(
  inv: Inventory,
  rackId: string,
  equipmentId: string,
): { previous?: string; next?: string } {
  const ids = rackElevation(inv, rackId).flatMap((r) =>
    rowCells(r).map((c) => c.equipmentId),
  )
  const at = ids.indexOf(equipmentId)
  if (at < 0) return {}
  return { previous: ids[at - 1], next: ids[at + 1] }
}

export type RackRow =
  ElevationRow | { kind: 'run'; top: number; bottom: number }

/**
 * With `collapse`, every run of three or more consecutive free rows becomes one
 * `run` row (top = highest unit); shorter runs and all equipment stay in
 * order. Without it the rows come back unchanged.
 */
export function compactRack(
  rows: ElevationRow[],
  collapse: boolean,
): RackRow[] {
  if (!collapse) return rows
  const out: RackRow[] = []
  let i = 0
  while (i < rows.length) {
    const row = rows[i]
    if (row.kind !== 'free') {
      out.push(row)
      i++
      continue
    }
    let j = i
    while (j < rows.length && rows[j].kind === 'free') j++
    if (j - i >= 3) {
      out.push({
        kind: 'run',
        top: (rows[i] as { unit: number }).unit,
        bottom: (rows[j - 1] as { unit: number }).unit,
      })
    } else out.push(...rows.slice(i, j))
    i = j
  }
  return out
}

/** A free run's text, low to high with one U (D61 Q6): "U9–11 · 3U free", "U5 · 1U free". */
export const freeText = (bottom: number, top: number): string =>
  `${unitText({ unit: bottom, height: top - bottom + 1 })} · ${top - bottom + 1}U free`

/** A free half on the printed sheet: "U5 right · free". */
export const freeHalfText = (unit: number, half: 'left' | 'right'): string =>
  `${unitText({ unit, half })} · free`
