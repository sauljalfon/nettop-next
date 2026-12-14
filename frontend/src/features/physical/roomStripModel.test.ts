import { describe, expect, it } from 'vitest'
import {
  FREE_LABEL_PX,
  focusHandoff,
  freeRunLabel,
  miniShowsName,
  roomStrip,
  showsStrip,
  stripKeyTarget,
  stripMode,
  stripUnitPx,
} from './roomStripModel'
import { placeRacks } from './rackGrid'

const preview = (rackId: string, name: string) => ({ rackId, name })

describe('C2 the strip is the rack’s own row of the room', () => {
  const racks = [
    preview('a01', 'Rack A01'),
    preview('a02', 'Rack A02'),
    preview('a03', 'Rack A03'),
    preview('b01', 'Rack B01'),
  ]
  const grid = placeRacks(
    racks.map((r) => ({ ...r, draftOnly: false })),
    [
      { rackId: 'a03', row: 1, col: 1 },
      { rackId: 'a01', row: 1, col: 3 },
      { rackId: 'b01', row: 2, col: 2 },
    ],
  )

  it('shows the row in column order, gaps kept, and says which row', () => {
    // A02 has no place: it fills row 1, place 2.
    const strip = roomStrip(racks, 'a01', grid)
    expect(strip.row).toBe(1)
    expect(strip.places.map((r) => r?.rackId ?? null)).toEqual([
      'a03',
      'a02',
      'a01',
      null,
      null,
    ])
    expect(strip.racks.map((r) => r.rackId)).toEqual(['a03', 'a02', 'a01'])
    expect(strip.current).toBe(2)
  })

  it('a rack alone in its row is the row', () => {
    const strip = roomStrip(racks, 'b01', grid)
    expect(strip.row).toBe(2)
    expect(strip.racks.map((r) => r.rackId)).toEqual(['b01'])
    expect(strip.places.map((r) => r?.rackId ?? null)).toEqual([
      null,
      'b01',
      null,
      null,
      null,
    ])
  })

  it('without a grid the racks are in name order, no row', () => {
    const strip = roomStrip(racks, 'a01')
    expect(strip.row).toBeUndefined()
    expect(strip.places.map((r) => r?.rackId)).toEqual([
      'a01',
      'a02',
      'a03',
      'b01',
    ])
  })
})

describe('PS-09 the node’s racks in a row (Q5)', () => {
  const racks = [
    preview('a10', 'Rack A10'),
    preview('heb', 'ארון 2'),
    preview('a2', 'Rack A2'),
    preview('a03', 'Rack A03'),
  ]

  it('orders the racks by name, numbers as numbers, Hebrew after Latin', () => {
    const strip = roomStrip(racks, 'a03')
    expect(strip.racks.map((r) => r.rackId)).toEqual([
      'a2',
      'a03',
      'a10',
      'heb',
    ])
    expect(strip.current).toBe(1)
  })

  it('marks a Hebrew-named rack current', () => {
    expect(roomStrip(racks, 'heb').current).toBe(3)
  })

  it('has no current rack when the rack is not the node’s, and keeps the input', () => {
    expect(roomStrip(racks, 'elsewhere').current).toBe(-1)
    expect(racks.map((r) => r.rackId)).toEqual(['a10', 'heb', 'a2', 'a03'])
    expect(roomStrip([], 'a03')).toEqual({
      racks: [],
      places: [],
      current: -1,
    })
  })
})

describe('PS-09 the strip shows only with two racks or more', () => {
  it('a node of one rack has no strip: it would repeat the rack below', () => {
    expect(showsStrip([])).toBe(false)
    expect(showsStrip([preview('a03', 'Rack A03')])).toBe(false)
    expect(
      showsStrip([preview('a03', 'Rack A03'), preview('a04', 'Rack A04')]),
    ).toBe(true)
  })
})

describe('PS-10 the strip is one Tab stop: ← → Home End move inside it', () => {
  it('steps and wraps like the rail', () => {
    expect(stripKeyTarget('ArrowRight', 0, 3)).toBe(1)
    expect(stripKeyTarget('ArrowRight', 2, 3)).toBe(0)
    expect(stripKeyTarget('ArrowLeft', 0, 3)).toBe(2)
    expect(stripKeyTarget('Home', 2, 3)).toBe(0)
    expect(stripKeyTarget('End', 0, 3)).toBe(2)
  })
  it('other keys are not the strip’s (Enter and Space open the rack)', () => {
    expect(stripKeyTarget('Enter', 1, 3)).toBeUndefined()
    expect(stripKeyTarget('ArrowDown', 1, 3)).toBeUndefined()
    expect(stripKeyTarget('ArrowRight', -1, 3)).toBeUndefined()
  })
})

describe('PS-11 what a mini rack writes', () => {
  it('names only blocks of 2U or more, and only when tall enough to read', () => {
    expect(miniShowsName({ height: 1 }, 11)).toBe(false)
    expect(miniShowsName({ height: 2 }, 11)).toBe(true)
    expect(miniShowsName({ height: 3 }, 6)).toBe(true)
    // A 2U block of a 42U rack's preview is too small to read.
    expect(miniShowsName({ height: 2 }, 6)).toBe(false)
    // A half is never named: its name is the tooltip.
    expect(miniShowsName({ height: 1, half: 'left' }, 40)).toBe(false)
  })

  it('writes "9U" on a free run 18px or taller', () => {
    expect(FREE_LABEL_PX).toBe(18)
    expect(freeRunLabel({ bottom: 1, top: 9 }, 6)).toBe('9U')
    expect(freeRunLabel({ bottom: 3, top: 5 }, 6)).toBe('3U')
    expect(freeRunLabel({ bottom: 3, top: 5 }, 5)).toBeUndefined()
  })

  it('the strip’s racks are small: at most 6px a unit, a 42U rack the same height as a 16U one', () => {
    expect(stripUnitPx(12)).toBe(6)
    expect(stripUnitPx(42) * 42).toBeCloseTo(96)
    expect(stripUnitPx(16) * 16).toBe(96)
  })
})

describe('the strip while a unit is chosen (the owner, 2026-12-14)', () => {
  it('shows the mini racks with the rack alone, the names on the heading’s line once a unit is chosen', () => {
    expect(stripMode(undefined)).toBe('racks')
    expect(stripMode('edge-17')).toBe('names')
  })
})

describe('focusHandoff (the strip moving between the heading and RackLevel)', () => {
  it('hands the focus to the next mount only when the old one held it', () => {
    const h = focusHandoff()
    h.leave(true)
    expect(h.take()).toBe(true)
    expect(h.take()).toBe(false)
    h.leave(false)
    expect(h.take()).toBe(false)
  })
  it('forgets a hand-off no mount took', () => {
    const h = focusHandoff()
    h.leave(true)
    h.expire()
    expect(h.take()).toBe(false)
  })
})
