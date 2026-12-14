import { describe, expect, it } from 'vitest'
import { canTakeHalf, lowestFreeUnit } from './placement'

describe('M5d 4a what can take a half', () => {
  const e = (over: Record<string, unknown>) =>
    ({ kind: 'switch', height: 1, ...over }) as never
  it('a 1U device that is not an HDF', () => {
    expect(canTakeHalf(e({}))).toBe(true)
    expect(canTakeHalf(e({ kind: 'panel' }))).toBe(true)
    expect(canTakeHalf(e({ kind: 'rack_item' }))).toBe(true)
  })
  it('never a 2U device or an HDF', () => {
    expect(canTakeHalf(e({ height: 2 }))).toBe(false)
    expect(canTakeHalf(e({ kind: 'hdf' }))).toBe(false)
  })
})

const racks = [
  { id: 'r1', units: 6 },
  { id: 'r2', units: 2 },
] as never
const eq = (id: string, rackId: string, unit: number, height = 1) =>
  ({ id, rackId, unit, height }) as never

describe('D49 the lowest free unit of a rack', () => {
  it('is the first unit where the whole height fits', () => {
    const equipment = [
      eq('a', 'r1', 1),
      eq('b', 'r1', 3, 2),
      eq('mine', 'r2', 1, 2),
    ]
    expect(lowestFreeUnit({ equipment, racks }, 'r1', 'a')).toBe(1)
    expect(
      lowestFreeUnit(
        { equipment: [...equipment, eq('c', 'r1', 2)], racks },
        'r1',
        'mine',
      ),
    ).toBe(5)
  })
  it('does not count the piece itself, and is the unit above a full rack', () => {
    const equipment = [eq('a', 'r2', 1), eq('b', 'r2', 2), eq('x', 'r1', 1)]
    expect(lowestFreeUnit({ equipment, racks }, 'r2', 'x')).toBe(3)
    expect(lowestFreeUnit({ equipment, racks }, 'r1', 'x')).toBe(1)
  })
})
