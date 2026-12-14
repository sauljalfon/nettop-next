import { describe, expect, it } from 'vitest'
import type { Snapshot } from '../../shared/types'
import { movePlacement } from './placement'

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
  it('has nothing for an unknown equipment or rack', () => {
    expect(movePlacement(snapshot, 'gone', 'r2')).toBeUndefined()
    expect(movePlacement(snapshot, 'SW', 'gone')).toBeUndefined()
  })
})
