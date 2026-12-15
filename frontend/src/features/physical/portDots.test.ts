import { describe, expect, it } from 'vitest'
import type { Link } from '../../shared/types'
import { indexSnapshot } from '../map/snapshotIndex'
import {
  DOT_SIZES,
  MINI_DOTS_W,
  MINI_NAME_MIN_PX,
  dotsLabel,
  dotsWidth,
  miniDotRows,
  portDots,
  showDots,
} from './portDots'
import { physicalSnapshot, withFullHdf, withGroupedSwitch } from './testFixture'

// A 48-port switch in Rack A03 with ports 1–12 cabled to a second switch.
function switch48() {
  let s = withGroupedSwitch(physicalSnapshot(), 'SW-48', 'rack-a03', 6, [
    { count: 48, prefix: 'Port ' },
  ])
  s = withGroupedSwitch(s, 'SW-FAR', 'rack-a03', 5, [
    { count: 12, prefix: 'Port ' },
  ])
  const links: Link[] = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i + 1}`,
    kind: 'cable',
    a: `SW-48:p${i + 1}`,
    b: `SW-FAR:p${i + 1}`,
  }))
  return indexSnapshot({ ...s, links: [...s.links, ...links] })
}

describe('R6 port dots on a rack block', () => {
  it('a 48-port switch with 12 cabled: one dot per port in face order, cabled in its network', () => {
    const dots = portDots(switch48(), 'SW-48')
    expect(dots).toHaveLength(48)
    expect(
      dots.slice(0, 12).every((d) => d.cabled && d.networkId === 'A'),
    ).toBe(true)
    expect(dots.slice(12).every((d) => !d.cabled && d.networkId === null)).toBe(
      true,
    )
    expect(dotsLabel(dots)).toBe('12 of 48 ports used')
  })

  it('an HDF of 4 rows: one dot per position, cabled on either side, its circuit’s network', () => {
    const index = indexSnapshot(withFullHdf(physicalSnapshot(), 'HDF-01', 4))
    const dots = portDots(index, 'HDF-01')
    expect(dots).toHaveLength(96)
    const cabled = dots.filter((d) => d.cabled)
    // The same count as the rack's list (the index's summaries).
    expect(cabled).toHaveLength(index.summaries.get('HDF-01')!.cabled)
    expect(cabled.every((d) => d.networkId !== null)).toBe(true)
    expect(dotsLabel(dots)).toBe('4 of 96 ports used')
  })

  it('a rack item or an unknown equipment has none', () => {
    const index = indexSnapshot(physicalSnapshot())
    expect(portDots(index, 'nowhere')).toEqual([])
  })
})

describe('R6 whether a block draws its dots', () => {
  it('sizes: 5px with a 2px gap alone, 4px with a 1px gap beside a chosen unit (call 4)', () => {
    expect(DOT_SIZES.wide).toEqual({ dot: 5, gap: 2 })
    expect(DOT_SIZES.narrow).toEqual({ dot: 4, gap: 1 })
    // 48 ports in two rows: 24 columns.
    expect(dotsWidth(48, 2, DOT_SIZES.wide)).toBe(24 * 5 + 23 * 2)
    expect(dotsWidth(48, 2, DOT_SIZES.narrow)).toBe(24 * 4 + 23)
    expect(dotsWidth(96, 4, DOT_SIZES.narrow)).toBe(24 * 4 + 23)
  })

  it('a 48-port switch fits at 400 and at 300 px; a half never draws them', () => {
    const at = (cabinetWidth: number, wide: boolean, half?: 'left') =>
      showDots({
        cabinetWidth,
        count: 48,
        rows: 2,
        size: wide ? DOT_SIZES.wide : DOT_SIZES.narrow,
        half,
      })
    expect(at(400, true)).toBe(true)
    expect(at(300, false)).toBe(true)
    expect(at(400, true, 'left')).toBe(false)
  })

  it('leaves them out when the name would have under 96 px, or there are no ports', () => {
    const size = DOT_SIZES.narrow
    // 96 ports in two rows: 48 columns, 239 px of dots.
    expect(showDots({ cabinetWidth: 300, count: 96, rows: 2, size })).toBe(
      false,
    )
    expect(showDots({ cabinetWidth: 300, count: 0, rows: 2, size })).toBe(false)
  })

  it('leaves them out when their rows are taller than the block', () => {
    const size = DOT_SIZES.wide
    // 12 rows at 5 px with 2 px gaps: 82 px.
    const at = (blockHeight: number) =>
      showDots({ cabinetWidth: 400, count: 288, rows: 12, size, blockHeight })
    expect(at(98)).toBe(true)
    expect(at(80)).toBe(false)
  })
})

describe('a node card’s mini rack draws the dots small (Task 13)', () => {
  it('4 px dots with a 1 px gap, in the room the least place (200 px) leaves', () => {
    expect(MINI_DOTS_W).toBe(156)
    // A 48-port switch in two rows: 24 columns, 119 px.
    expect(miniDotRows({ count: 48, rows: 2, blockHeight: 13 })).toBe(2)
  })

  it('leaves them out on a block under 6 px high, on a half, or with no ports', () => {
    expect(miniDotRows({ count: 24, rows: 2, blockHeight: 5.9 })).toBe(0)
    expect(miniDotRows({ count: 24, rows: 2, blockHeight: 6 })).toBe(1)
    expect(
      miniDotRows({ count: 24, rows: 2, blockHeight: 20, half: 'left' }),
    ).toBe(0)
    expect(miniDotRows({ count: 0, rows: 2, blockHeight: 20 })).toBe(0)
  })

  it('takes the rows that fit the block, and none when they are too wide', () => {
    // A 96-position HDF of 4 rows in a 2U block of a 42U rack (7.2 px): one row is 479 px wide.
    expect(miniDotRows({ count: 96, rows: 4, blockHeight: 7.2 })).toBe(0)
    // The same HDF in 3U of a 12U rack (42 px): its 4 rows, 119 px.
    expect(
      miniDotRows({ count: 96, rows: 4, blockHeight: 42, byRow: true }),
    ).toBe(4)
    // A 24-port switch in a 1U block of a 24U rack (6.2 px): one row, 119 px.
    expect(miniDotRows({ count: 24, rows: 2, blockHeight: 6.2 })).toBe(1)
  })

  it('an HDF draws all its rows or none: a drawn row is a face row', () => {
    // A 24-position HDF of 4 rows needs 19 px; a 13 px block fits 2 (narrow enough re-wrapped, but not its rows).
    expect(
      miniDotRows({ count: 24, rows: 4, blockHeight: 13, byRow: true }),
    ).toBe(0)
    expect(miniDotRows({ count: 24, rows: 4, blockHeight: 13 })).toBe(2)
  })

  it('never squeezes a drawn name under 64 px', () => {
    // The HDF's 119 px of dots leave its name 37 px: none.
    expect(
      miniDotRows({
        count: 96,
        rows: 4,
        blockHeight: 42,
        byRow: true,
        named: true,
      }),
    ).toBe(0)
    // A 24-port switch in 2U: 59 px of dots, the name keeps 97 px.
    expect(
      miniDotRows({ count: 24, rows: 2, blockHeight: 28, named: true }),
    ).toBe(2)
    expect(MINI_NAME_MIN_PX).toBe(64)
  })
})
