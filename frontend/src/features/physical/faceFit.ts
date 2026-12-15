import { hdfJackText } from './faces'
import type { HdfNumbering } from './hdfNumbering'

/** Band counts a tall plate may try: 1, plus each of 2, 3, 4, 6, 8 that is at most half the rows. */
export function bandCounts(rows: number): number[] {
  return [1, 2, 3, 4, 6, 8].filter((b) => b === 1 || b <= rows / 2)
}

/**
 * The row numbers, highest first, split into runs of ceil(rows / bands). Band 1
 * holds the highest rows; the last may be shorter. Never an empty band: when
 * the runs run out first, fewer bands come back.
 */
export function bandRows(rows: number, bands: number): number[][] {
  const per = Math.ceil(rows / Math.max(1, bands))
  const out: number[][] = []
  for (let top = rows; top >= 1; top -= per) {
    const run: number[] = []
    for (let r = top; r > Math.max(0, top - per); r--) run.push(r)
    out.push(run)
  }
  return out
}

/** A plate measured with a 20px and a 40px jack (its size is linear in the jack). */
export interface FitTrial {
  bands: number
  w20: number
  h20: number
  w40: number
  h40: number
}

/** The biggest jack for one dimension; Infinity when the plate did not grow (degenerate measure). */
function jackFor(room: number, at20: number, at40: number): number {
  const slope = (at40 - at20) / 20
  if (!(slope > 0)) return Infinity
  return (room - (at20 - 20 * slope)) / slope
}

/**
 * Pick the band count and jack size. Per trial the jack is
 * min(jw, max, max(min(jh, jw), readable)): never wider than the room, never
 * above max, and when the height would make the jacks tiny keep them readable
 * (page scrolls instead) but still never past the width. Trials are taken in
 * order (fewest bands first); a later one wins only when its jack is bigger by
 * more than 0.5px. When the winner is held at the readable floor (the height
 * would give less), the trials that reach the same jack compete on the plate's
 * height instead, so the page scrolls as little as it can. A dimension whose
 * plate did not grow is unconstrained. No trials: 1 band at max. The jack is
 * floored. `sideways` (the patching columns, D66 R1): the width does not hold
 * the jack under `readable` either; the face scrolls sideways instead.
 */
export function chooseFit(
  trials: FitTrial[],
  room: { w: number; h: number },
  max: number,
  readable = 18,
  { sideways = false }: { sideways?: boolean } = {},
): { bands: number; jack: number } {
  const sized = trials.map((t) => {
    const jw = jackFor(room.w, t.w20, t.w40)
    const jh = jackFor(room.h, t.h20, t.h40)
    const fitted = Math.min(jw, max, Math.max(Math.min(jh, jw), readable))
    const jack = sideways ? Math.max(fitted, Math.min(readable, max)) : fitted
    // The plate's height at this jack (it is linear in the jack).
    const height = t.h20 + ((jack - 20) * (t.h40 - t.h20)) / 20
    return { bands: t.bands, jack, floored: jh < jack, wide: jw < jack, height }
  })
  let best: (typeof sized)[number] | undefined
  for (const s of sized) if (!best || s.jack > best.jack + 0.5) best = s
  if (!best) return { bands: 1, jack: Math.floor(max) }
  if (best.floored) {
    // Shorter only among the trials as wide as the best: a band count that only
    // fits by scrolling sideways never wins on height.
    for (const s of sized)
      if (
        s.floored &&
        s.jack >= best.jack - 0.5 &&
        s.height < best.height &&
        (!s.wide || best.wide)
      )
        best = s
  }
  return { bands: best.bands, jack: Math.floor(best.jack) }
}

/**
 * The band counts worth measuring for an HDF of `rows` rows: `bandCounts`
 * without the ones that draw the same bands as an earlier one (9 rows asked in
 * 4 bands give 3, the same as asking for 3).
 */
export function trialBands(rows: number): number[] {
  const seen = new Set<number>()
  return bandCounts(rows).filter((b) => {
    const drawn = bandRows(rows, b).length
    if (seen.has(drawn)) return false
    seen.add(drawn)
    return true
  })
}

/** The right side of an HDF's plate head: the side, and when banded where the rows run. */
export function hdfHead(side: string, rows: number, bands: number): string {
  return bands > 1 ? `${side} · rows ${rows}–1, left to right` : side
}

/** Below this jack size (px) a Pigtails jack shows only its first fiber (Phys-10, D61). */
export const PIGTAIL_ONE_LINE_PX = 26

/** A fitted jack's text size in px: the theme's `--t-jack-fit`, clamp(11px, 0.32 × jack, 16px). */
const jackFontPx = (jack: number) => Math.min(16, Math.max(11, jack * 0.32))
/** IBM Plex Mono's advance, in em. */
const MONO_ADVANCE = 0.6
/** A free jack's rim, both sides, in px. */
const RIM_PX = 2

/**
 * What an HDF or panel jack shows at its size. Pairs: the position. Pigtails
 * (the owner, 2026-12-14): under `PIGTAIL_ONE_LINE_PX` only the first fiber
 * ("9"; the pair stays in the tooltip, the card and the accessible name); from
 * there "9/10" on one line when it fits the jack at its text size, else the
 * first fiber again (D61 (c): never a pair cut to "9/1"). A face that is not
 * fitted (no size) keeps two lines.
 */
export function jackText(
  position: number,
  numbering: HdfNumbering,
  jack?: number,
): string[] {
  const lines = hdfJackText(position, numbering)
  if (lines.length < 2 || jack === undefined) return lines
  if (jack < PIGTAIL_ONE_LINE_PX) return [lines[0]]
  const pair = lines.join('/')
  return pair.length * MONO_ADVANCE * jackFontPx(jack) <= jack - RIM_PX
    ? [pair]
    : [lines[0]]
}
