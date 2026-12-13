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
    expect(row.values.gap).toBe('U6–U12 (7U)')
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
