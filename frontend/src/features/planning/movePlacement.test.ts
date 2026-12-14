import { describe, expect, it } from 'vitest'
import type { Snapshot } from '../../shared/types'
import {
  freeHalves,
  halfOptionText,
  movePlacement,
  rackPlace,
} from './placement'

const snapshot = {
  racks: [
    { id: 'r1', nodeId: 'n', name: 'R1', units: 12 },
    { id: 'r2', nodeId: 'n', name: 'R2', units: 12 },
  ],
  equipment: [
    {
      id: 'SRV-01',
      name: 'SRV-01',
      kind: 'switch',
      role: 'access',
      deviceType: 'server',
      rackId: 'r1',
      unit: 5,
      height: 1,
      half: 'left',
    },
    {
      id: 'SW',
      name: 'SW',
      kind: 'switch',
      role: 'access',
      rackId: 'r1',
      unit: 6,
      height: 1,
    },
  ],
} as unknown as Pick<Snapshot, 'equipment' | 'racks'>

describe('a move says where it lands', () => {
  it('sends the half of a half device, in the same rack and in another', () => {
    expect(movePlacement(snapshot, 'SRV-01', 'r1', 3)).toEqual({
      equipmentId: 'SRV-01',
      rackId: 'r1',
      unit: 3,
      half: 'left',
    })
    expect(movePlacement(snapshot, 'SRV-01', 'r2')).toEqual({
      equipmentId: 'SRV-01',
      rackId: 'r2',
      unit: 1,
      half: 'left',
    })
  })
  it('sends no half for a full width device', () => {
    const p = movePlacement(snapshot, 'SW', 'r2', 4)
    expect(p).toEqual({ equipmentId: 'SW', rackId: 'r2', unit: 4 })
    expect('half' in p!).toBe(false)
  })
  it('M5d 4a a drop on a free half puts the device on that half', () => {
    expect(movePlacement(snapshot, 'SW', 'r2', 4, 'right')).toEqual({
      equipmentId: 'SW',
      rackId: 'r2',
      unit: 4,
      half: 'right',
    })
    expect(movePlacement(snapshot, 'SRV-01', 'r2', 4, 'right')).toEqual({
      equipmentId: 'SRV-01',
      rackId: 'r2',
      unit: 4,
      half: 'right',
    })
  })
  it('2b Task 5 the Move form: a half given, the whole unit (null), or the current half kept (omitted)', () => {
    expect(movePlacement(snapshot, 'SW', 'r1', 7, 'right')).toEqual({
      equipmentId: 'SW',
      rackId: 'r1',
      unit: 7,
      half: 'right',
    })
    const whole = movePlacement(snapshot, 'SRV-01', 'r1', 7, null)
    expect(whole).toEqual({ equipmentId: 'SRV-01', rackId: 'r1', unit: 7 })
    expect('half' in whole!).toBe(false)
    expect(movePlacement(snapshot, 'SRV-01', 'r1', 7)).toEqual({
      equipmentId: 'SRV-01',
      rackId: 'r1',
      unit: 7,
      half: 'left',
    })
  })
  it('has nothing for an unknown equipment or rack', () => {
    expect(movePlacement(snapshot, 'gone', 'r2')).toBeUndefined()
    expect(movePlacement(snapshot, 'SW', 'gone')).toBeUndefined()
  })
})

describe('2b Task 5 the free halves of a rack', () => {
  // A03-like: SRV-04 on U10's left half, SRV-09 full width at U9, a 2U at U1–2.
  const rack = {
    racks: [{ id: 'a03', nodeId: 'n', name: 'A03', units: 12 }],
    equipment: [
      { id: 'UPS', kind: 'rack_item', rackId: 'a03', unit: 1, height: 2 },
      { id: 'SRV-09', kind: 'switch', rackId: 'a03', unit: 9, height: 1 },
      {
        id: 'SRV-04',
        kind: 'switch',
        rackId: 'a03',
        unit: 10,
        height: 1,
        half: 'left',
      },
      { id: 'SRV-02', kind: 'switch', rackId: 'a03', unit: 5, height: 1 },
    ],
  } as unknown as Pick<Snapshot, 'equipment' | 'racks'>

  it('lists every free half, bottom up and left before right, never a unit with a full device', () => {
    const halves = freeHalves(rack, 'a03', 'SRV-02')
    expect(halves).toContainEqual({ unit: 10, half: 'right' })
    expect(halves).not.toContainEqual({ unit: 10, half: 'left' })
    expect(halves.some((h) => [1, 2, 9].includes(h.unit))).toBe(false)
    expect(halves.slice(0, 4)).toEqual([
      { unit: 3, half: 'left' },
      { unit: 3, half: 'right' },
      { unit: 4, half: 'left' },
      { unit: 4, half: 'right' },
    ])
    expect(halves.filter((h) => h.unit === 11)).toEqual([
      { unit: 11, half: 'left' },
      { unit: 11, half: 'right' },
    ])
  })
  it('ignores the device itself: its own unit and half are free to it', () => {
    expect(freeHalves(rack, 'a03', 'SRV-02')).toContainEqual({
      unit: 5,
      half: 'left',
    })
    expect(freeHalves(rack, 'a03', 'SRV-09')).not.toContainEqual({
      unit: 5,
      half: 'left',
    })
    expect(freeHalves(rack, 'a03', 'SRV-09')).toContainEqual({
      unit: 9,
      half: 'left',
    })
    expect(freeHalves(rack, 'a03', 'SRV-04')).toContainEqual({
      unit: 10,
      half: 'left',
    })
  })
  it('has none for an unknown rack', () => {
    expect(freeHalves(rack, 'gone', 'SRV-02')).toEqual([])
  })
  it('names a half as the To list reads it', () => {
    expect(halfOptionText({ unit: 7, half: 'right' })).toBe('U7 right half')
    expect(halfOptionText({ unit: 9, half: 'left' })).toBe('U9 left half')
  })
})

describe('2b Task 5 the Move form says where the device is now', () => {
  const tree = [
    {
      id: 's',
      name: 'Main Campus',
      nodes: [
        {
          id: 'n',
          name: 'Building A',
          racks: [{ id: 'a03', name: 'Rack A03', units: 12, equipment: [] }],
        },
      ],
    },
  ]
  it('names the site, node and rack apart', () => {
    expect(rackPlace(tree, 'a03')).toEqual([
      'Main Campus',
      'Building A',
      'Rack A03',
    ])
    expect(rackPlace(tree, 'gone')).toEqual([])
  })
})
