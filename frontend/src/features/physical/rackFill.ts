import { unitText } from '../../shared/equipment'
import type { TextPiece } from '../../shared/textPieces'

/** How full a rack is: its units, the units used and free (a half is 0.5), and its largest free gap. */
export interface RackFill {
  units: number
  used: number
  free: number
  /** The largest run of whole free units, the lowest of equal ones; none when the rack has no free unit. */
  largest?: { bottom: number; top: number; size: number }
}

/**
 * How full a rack of `units` is with the equipment placed in it. A half counts
 * 0.5 and two halves of one unit 1; a unit with a half taken is not part of the
 * largest gap (a full-width device cannot go there). Units outside 1…`units`
 * are not counted; equipment that overlaps counts once.
 */
export function rackFill(
  units: number,
  placed: readonly {
    unit: number
    height?: number
    half?: 'left' | 'right'
  }[],
): RackFill {
  const weight = new Map<number, number>()
  for (const e of placed) {
    const height = e.half ? 1 : Math.max(1, e.height ?? 1)
    for (let u = Math.max(1, e.unit); u < e.unit + height && u <= units; u++)
      weight.set(u, Math.min(1, (weight.get(u) ?? 0) + (e.half ? 0.5 : 1)))
  }
  let used = 0
  for (const w of weight.values()) used += w
  let largest: RackFill['largest']
  let run = 0
  for (let u = 1; u <= units; u++) {
    if (weight.has(u)) {
      run = 0
      continue
    }
    run++
    if (!largest || run > largest.size)
      largest = { bottom: u - run + 1, top: u, size: run }
  }
  return { units, used, free: units - used, ...(largest ? { largest } : {}) }
}

const gapUnits = (gap: NonNullable<RackFill['largest']>) =>
  unitText({ unit: gap.bottom, height: gap.size })

/** The rack heading's facts: "24U · 9U used · 15U free · largest gap 8U (U3–10)"; "largest gap none" when full. */
export function fillPieces(fill: RackFill): TextPiece[] {
  const gap = fill.largest
    ? `${fill.largest.size}U (${gapUnits(fill.largest)})`
    : 'none'
  return [
    {
      text: `${fill.units}U · ${fill.used}U used · ${fill.free}U free · largest gap ${gap}`,
    },
  ]
}

/**
 * The rack head's facts strip (R6): "42U" height · "9U" used · "33U" free ·
 * "30U" largest gap (U3–32); "none" when the rack is full. Units through `unitText`.
 */
export function rackFacts(fill: RackFill): { value: string; label: string }[] {
  return [
    { value: `${fill.units}U`, label: 'height' },
    { value: `${fill.used}U`, label: 'used' },
    { value: `${fill.free}U`, label: 'free' },
    fill.largest
      ? {
          value: `${fill.largest.size}U`,
          label: `largest gap (${gapUnits(fill.largest)})`,
        }
      : { value: 'none', label: 'largest gap' },
  ]
}

/** The node's rack card (Task 13): "5U used · 37U free"; a half counts 0.5. */
export const usedFree = (fill: RackFill) =>
  `${fill.used}U used · ${fill.free}U free`

/** The used part of the rack card's bar, 0 to 1. */
export const usedShare = (fill: RackFill) =>
  fill.units > 0 ? Math.min(1, fill.used / fill.units) : 0

/** The Inventory's largest gap: "8U, U3–10"; "Full" when the rack has no free unit. */
export const gapText = (fill: RackFill) =>
  fill.largest ? `${fill.largest.size}U, ${gapUnits(fill.largest)}` : 'Full'
