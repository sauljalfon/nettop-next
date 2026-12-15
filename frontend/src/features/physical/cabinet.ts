export const MIN_UNIT_PX = 26
export const MAX_UNIT_PX = 30

/**
 * The height of one rack unit and the gap between units (D33): the height that
 * fits `available` pixels, never below 26 px and never above 30 px, with a 2 px
 * gap. A rack that does not fit at 26 px scrolls; a name is never clipped.
 */
export function rackMetrics(
  available: number,
  units: number,
): { unitPx: number; gap: number } {
  if (units <= 0 || available <= 0) return { unitPx: MIN_UNIT_PX, gap: 2 }
  const fit = Math.floor(available / units) - 2
  return { unitPx: Math.min(MAX_UNIT_PX, Math.max(MIN_UNIT_PX, fit)), gap: 2 }
}

/** Every unit is labeled from 18 px up; below that, only every fifth. */
export const labelEvery = (unitPx: number): 1 | 5 => (unitPx >= 18 ? 1 : 5)

/** Whether a unit's number is drawn, and whether it is bold (every fifth is). */
export function unitLabel(unit: number, every: 1 | 5) {
  const fifth = unit % 5 === 0
  return { show: every === 1 || fifth, strong: fifth }
}

/**
 * What a block shows on its face: its name and the small line "role · network ·
 * nU at Ux–y" ('full', from 30 px), the name alone ('name', from 12 px), or
 * nothing ('none'). What does not fit is in the tooltip.
 */
export function blockDetail(blockPx: number): 'full' | 'name' | 'none' {
  if (blockPx >= 30) return 'full'
  if (blockPx >= 12) return 'name'
  return 'none'
}

/** A node card's mini rack is this high whatever its U (Task 13), its steel 4px above and below the units. */
export const MINI_RACK_PX = 180
export const MINI_RACK_PAD = 4

/** The unit height of a node card's mini rack: its units scaled into the 180 px. */
export const previewUnitPx = (units: number): number =>
  (MINI_RACK_PX - 2 * MINI_RACK_PAD) / Math.max(units, 1)

/** The theme's `--rack-unit-min` and `--rack-unit-max` (Q1, D61): every block has room for two lines. */
export const COMPACT_MIN_UNIT_PX = 32
export const COMPACT_MAX_UNIT_PX = 40

/**
 * The unit height of the rack level's rack (D50, sizes from D61 Q1): what
 * `rows` unit-high rows fit in `room` pixels with a 2 px gap between them, from
 * 32 to 40 px. Never smaller: a rack taller than the room scrolls inside its box.
 */
export function compactUnitPx(room: number, rows: number): number {
  if (rows <= 0) return COMPACT_MAX_UNIT_PX
  const fit = Math.floor((room - (rows - 1) * 2) / rows)
  return Math.min(
    COMPACT_MAX_UNIT_PX,
    Math.max(COMPACT_MIN_UNIT_PX, Number.isFinite(fit) ? fit : 0),
  )
}

/** The number column's text for a block (a ruler, bare numbers, D61): low to high, "4–6"; "8" for 1U. */
export const unitColumnText = (unit: number, height: number): string =>
  height > 1 ? `${unit}–${unit + height - 1}` : String(unit)
