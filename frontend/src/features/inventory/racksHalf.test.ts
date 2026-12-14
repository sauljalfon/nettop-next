import { describe, expect, it } from 'vitest'
import type { Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { buildRackRows } from './racks'

describe('INV-08 a half counts as half a unit', () => {
  const s = acceptanceSnapshot()
  const base: Snapshot = {
    ...s,
    racks: [
      ...s.racks,
      { id: 'rack-half', nodeId: s.nodes[0].id, name: 'Half rack', units: 12 },
    ],
  }
  const server = (id: string, half: 'left' | 'right') => ({
    id,
    name: id,
    kind: 'switch' as const,
    role: 'access' as const,
    deviceType: 'server' as const,
    networkId: 'A',
    rackId: 'rack-half',
    unit: 5,
    height: 1,
    half,
  })
  const rowOf = (snap: Snapshot) =>
    buildRackRows(snap, indexSnapshot(snap)).find(
      (r) => r.rackId === 'rack-half',
    )!

  it('reads 11.5 free with one half used, and keeps the unit out of the largest free run', () => {
    const row = rowOf({
      ...base,
      equipment: [...base.equipment, server('S1', 'left')],
    })
    expect(row.values.used).toBe('0.5')
    expect(row.values.free).toBe('11.5')
    expect(row.values.gap).toBe('7U, U6–12')
  })

  it('writes the largest gap as its size, then its units low to high', () => {
    const row = rowOf({
      ...base,
      racks: base.racks.map((r) =>
        r.id === 'rack-half' ? { ...r, units: 24 } : r,
      ),
      equipment: [
        ...base.equipment,
        { ...server('UPS', 'left'), unit: 1, height: 2, half: undefined },
        { ...server('S1', 'right'), unit: 11 },
        { ...server('S2', 'left'), unit: 12, height: 6, half: undefined },
      ],
    })
    expect(row.values.gap).toBe('8U, U3–10')
    expect(row.raw.gap).toBe('8')
    expect(row.values.used).toBe('8.5')
    expect(row.values.free).toBe('15.5')
  })

  it('reads 11 free with both halves of the unit used', () => {
    const row = rowOf({
      ...base,
      equipment: [
        ...base.equipment,
        server('S1', 'left'),
        server('S2', 'right'),
      ],
    })
    expect(row.values.used).toBe('1')
    expect(row.values.free).toBe('11')
  })
})
