import { describe, expect, it } from 'vitest'
import type { Link } from '../../shared/types'
import { indexSnapshot } from '../map/snapshotIndex'
import { DOT_SIZES, dotsLabel, dotsWidth, portDots, showDots } from './portDots'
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
