import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  COMPACT_MAX_UNIT_PX,
  COMPACT_MIN_UNIT_PX,
  blockDetail,
  compactUnitPx,
  labelEvery,
  MINI_RACK_PAD,
  MINI_RACK_PX,
  previewUnitPx,
  rackMetrics,
  unitColumnText,
  unitLabel,
} from './cabinet'

describe('D33 a 1U row is max(26 px, what fits), capped at 30 px, with a 2 px gap', () => {
  it('gives a roomy rack 30 px a unit', () => {
    expect(rackMetrics(800, 12)).toEqual({ unitPx: 30, gap: 2 })
    expect(rackMetrics(1400, 42)).toEqual({ unitPx: 30, gap: 2 })
  })

  it('a tall rack never shrinks below 26 px; it scrolls instead', () => {
    expect(rackMetrics(800, 42)).toEqual({ unitPx: 26, gap: 2 })
    expect(rackMetrics(594, 42)).toEqual({ unitPx: 26, gap: 2 })
    expect(rackMetrics(0, 12)).toEqual({ unitPx: 26, gap: 2 })
    expect(rackMetrics(100, 42)).toEqual({ unitPx: 26, gap: 2 })
    expect(rackMetrics(500, 0)).toEqual({ unitPx: 26, gap: 2 })
  })

  it('the gap is always 2 and the unit is always 26 to 30 px', () => {
    for (const units of [1, 12, 20, 42, 60])
      for (const space of [0, 300, 414, 594, 700, 900, 1400]) {
        const m = rackMetrics(space, units)
        expect(m.gap).toBe(2)
        expect(m.unitPx).toBeGreaterThanOrEqual(26)
        expect(m.unitPx).toBeLessThanOrEqual(30)
      }
  })

  it('a taller rack never gets a taller unit', () => {
    expect(rackMetrics(1100, 42).unitPx).toBeLessThanOrEqual(
      rackMetrics(1100, 24).unitPx,
    )
    expect(rackMetrics(1100, 24).unitPx).toBeLessThanOrEqual(
      rackMetrics(1100, 12).unitPx,
    )
  })

  it('when the rack fits, the whole rack, gaps included, fits its space', () => {
    for (const units of [12, 20, 42])
      for (const space of [300, 594, 900, 1200, 1400]) {
        const m = rackMetrics(space, units)
        if (m.unitPx > 26)
          expect(m.unitPx * units + m.gap * (units - 1)).toBeLessThanOrEqual(
            space,
          )
      }
  })
})

describe('RK-01 unit labels: every unit when there is room, else every fifth', () => {
  it('labels every unit from 18 px up, and every fifth below', () => {
    expect(labelEvery(18)).toBe(1)
    expect(labelEvery(30)).toBe(1)
    expect(labelEvery(17)).toBe(5)
    expect(labelEvery(14)).toBe(5)
  })

  it('says which units get a label and which are bold: every fifth', () => {
    const all = Array.from({ length: 12 }, (_, i) => 12 - i)
    expect(all.flatMap((u) => (unitLabel(u, 1).show ? [u] : []))).toEqual(all)
    expect(all.filter((u) => unitLabel(u, 1).strong)).toEqual([10, 5])
    const tall = Array.from({ length: 42 }, (_, i) => 42 - i)
    expect(tall.filter((u) => unitLabel(u, 5).show)).toEqual([
      40, 35, 30, 25, 20, 15, 10, 5,
    ])
    expect(tall.filter((u) => unitLabel(u, 5).strong)).toEqual([
      40, 35, 30, 25, 20, 15, 10, 5,
    ])
  })
})

describe('RK-02 the name and the small line go on the block only when there is room', () => {
  it('shows both lines from 30 px, the name alone from 12 px, nothing below', () => {
    expect(blockDetail(30)).toBe('full')
    expect(blockDetail(96)).toBe('full')
    expect(blockDetail(29)).toBe('name')
    expect(blockDetail(14)).toBe('name')
    expect(blockDetail(11)).toBe('none')
  })
})

describe('a node card’s mini rack is 180 px high whatever its U (Task 13)', () => {
  const height = (units: number) =>
    units * previewUnitPx(units) + 2 * MINI_RACK_PAD
  it('a 12U and a 42U rack are both 180 px, their units scaled', () => {
    expect(MINI_RACK_PX).toBe(180)
    expect(height(12)).toBeCloseTo(180, 6)
    expect(height(42)).toBeCloseTo(180, 6)
    expect(previewUnitPx(12)).toBeCloseTo(172 / 12, 6)
    expect(previewUnitPx(42)).toBeCloseTo(172 / 42, 6)
  })
})

describe('Q1 (D61) the rack level fits its rows to the room, 32 to 40 px a unit', () => {
  it('takes what fits, less the 2 px gaps', () => {
    expect(compactUnitPx(800, 20)).toBe(Math.floor((800 - 19 * 2) / 20))
  })
  it('never goes above 40 or below 32: a tall rack scrolls inside its box instead', () => {
    expect(compactUnitPx(2000, 12)).toBe(40)
    expect(compactUnitPx(500, 20)).toBe(32)
    expect(compactUnitPx(100, 44)).toBe(32)
    expect(compactUnitPx(0, 10)).toBe(32)
    expect(compactUnitPx(300, 0)).toBe(40)
    for (const rows of [1, 5, 12, 24, 42])
      for (const room of [0, 200, 430, 700, 1400]) {
        expect(compactUnitPx(room, rows)).toBeGreaterThanOrEqual(32)
        expect(compactUnitPx(room, rows)).toBeLessThanOrEqual(40)
      }
  })
  it('every block is tall enough for its two lines (30 px)', () => {
    expect(COMPACT_MIN_UNIT_PX).toBeGreaterThanOrEqual(30)
  })
  it('the constants are the theme’s --rack-unit-min and --rack-unit-max', () => {
    const theme = readFileSync(
      join(process.cwd(), 'src/shared/theme.css'),
      'utf8',
    )
    const token = (name: string) =>
      Number(new RegExp(`${name}:\\s*(\\d+)px`).exec(theme)?.[1])
    expect(token('--rack-unit-min')).toBe(COMPACT_MIN_UNIT_PX)
    expect(token('--rack-unit-max')).toBe(COMPACT_MAX_UNIT_PX)
  })
})

describe('D61 the number column writes a tall device low to high', () => {
  it('"4–6" for a 3U device at U4, a bare "8" for 1U', () => {
    expect(unitColumnText(4, 3)).toBe('4–6')
    expect(unitColumnText(8, 1)).toBe('8')
  })
})
