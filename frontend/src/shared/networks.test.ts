import { describe, expect, it } from 'vitest'
import { acceptanceSnapshot } from '../features/map/acceptanceFixture'
import { indexSnapshot } from '../features/map/snapshotIndex'
import { networkLookup, networksOf } from './networks'
import type { Equipment, Snapshot } from './types'

const withRouter = (): Snapshot => {
  const s = acceptanceSnapshot()
  const rtr: Equipment = {
    id: 'RTR-01',
    name: 'RTR-01',
    kind: 'switch',
    deviceType: 'router',
    role: 'backbone',
    networkId: 'B',
    rackId: 'rack-a03',
    unit: 40,
    height: 1,
  }
  return {
    ...s,
    equipment: [...s.equipment, rtr],
    // Listed in the wrong order on purpose: the snapshot's network order wins.
    equipmentNetworks: [
      { equipmentId: 'RTR-01', networkId: 'C' },
      { equipmentId: 'RTR-01', networkId: 'A' },
    ],
    networks: [...s.networks, { id: 'C', name: 'Network C', color: '#aa5500' }],
  }
}

describe('networksOf', () => {
  it('gives a switch its own network only', () => {
    const s = acceptanceSnapshot()
    const edge = s.equipment.find((e) => e.id === 'EDGE-17')!
    expect(networksOf(s, edge)).toEqual(['A'])
    expect(networksOf(indexSnapshot(s), edge)).toEqual(['A'])
  })

  it('gives a router its own network, then the others in the snapshot network order', () => {
    const s = withRouter()
    const rtr = s.equipment.find((e) => e.id === 'RTR-01')!
    expect(networksOf(s, rtr)).toEqual(['B', 'A', 'C'])
    expect(networksOf(indexSnapshot(s), rtr)).toEqual(['B', 'A', 'C'])
  })

  it('puts a network the snapshot does not list last, sorted, after the listed ones', () => {
    const s = withRouter()
    s.equipmentNetworks = [
      { equipmentId: 'RTR-01', networkId: 'Z' },
      { equipmentId: 'RTR-01', networkId: 'M' },
      { equipmentId: 'RTR-01', networkId: 'A' },
    ]
    const rtr = s.equipment.find((e) => e.id === 'RTR-01')!
    expect(networkLookup(s).get('RTR-01')).toEqual(['B', 'A', 'M', 'Z'])
    expect(networksOf(s, rtr)).toEqual(['B', 'A', 'M', 'Z'])
  })

  it('gives a panel and an HDF none', () => {
    const s = acceptanceSnapshot()
    for (const id of ['PANEL-A', 'HDF-01']) {
      const e = s.equipment.find((x) => x.id === id)!
      expect(networksOf(s, e)).toEqual([])
      expect(networksOf(indexSnapshot(s), e)).toEqual([])
    }
  })
})
