import { describe, expect, it } from 'vitest'
import type { Equipment, Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from './acceptanceFixture'
import {
  alsoOnPieces,
  alsoOnTitle,
  otherNetworks,
  switchCount,
} from './otherNetworks'
import { indexSnapshot } from './snapshotIndex'

const access = (
  id: string,
  networkId: string,
  rackId = 'rack-a03',
  more: Partial<Equipment> = {},
): Equipment => ({
  id,
  name: id,
  kind: 'switch',
  role: 'access',
  networkId,
  rackId,
  unit: 1,
  height: 1,
  ...more,
})

/** The acceptance fixture with a third network listed last, named so it sorts first. */
function withNetworks(extra: Equipment[]): Snapshot {
  const s = acceptanceSnapshot()
  return {
    ...s,
    networks: [...s.networks, { id: 'C', name: 'Alpha', color: '#127a43' }],
    equipment: [...s.equipment, ...extra],
  }
}

describe('otherNetworks (Q3: the other-network dots)', () => {
  it('a node with a Network B switch: Network A’s card has one dot, Network B with 1 switch', () => {
    const index = indexSnapshot(withNetworks([access('EDGE-30', 'B')]))
    expect(otherNetworks(index, 'node-a', 'A')).toEqual([
      { networkId: 'B', switches: 1 },
    ])
    // From Network B's side, Building A's EDGE-17 is on Network A.
    expect(otherNetworks(index, 'node-a', 'B')).toEqual([
      { networkId: 'A', switches: 1 },
    ])
  })

  it('counts each network’s access switches, in the snapshot’s network order (not by name)', () => {
    const index = indexSnapshot(
      withNetworks([
        access('EDGE-31', 'C'),
        access('EDGE-30', 'B'),
        access('EDGE-32', 'B'),
      ]),
    )
    expect(otherNetworks(index, 'node-a', 'A')).toEqual([
      { networkId: 'B', switches: 2 },
      { networkId: 'C', switches: 1 },
    ])
  })

  it('counts only access switches of the tree at that node: no AGG, no server, no other node', () => {
    const index = indexSnapshot(
      withNetworks([
        { ...access('AGG-90', 'B'), role: 'aggregation' },
        access('SRV-90', 'B', 'rack-a03', { deviceType: 'server' }),
        access('EDGE-40', 'B', 'rack-sm01'),
      ]),
    )
    expect(otherNetworks(index, 'node-a', 'A')).toEqual([])
    expect(otherNetworks(index, 'node-sm', 'A')).toEqual([
      { networkId: 'B', switches: 1 },
    ])
  })

  it('a node with nothing elsewhere, or no node, has no dot', () => {
    const index = indexSnapshot(acceptanceSnapshot())
    expect(otherNetworks(index, 'node-a', 'A')).toEqual([])
    expect(otherNetworks(index, undefined, 'A')).toEqual([])
    expect(otherNetworks(index, 'node-missing', 'A')).toEqual([])
  })

  it('reads "Also on Network B: 1 switch", "… 2 switches"', () => {
    expect(switchCount(1)).toBe('1 switch')
    expect(switchCount(2)).toBe('2 switches')
    expect(alsoOnTitle('Network B', 1)).toBe('Also on Network B: 1 switch')
    // The same words as pieces, the network's name its own piece (the List's row).
    expect(alsoOnPieces('Network B', 2)).toEqual([
      { text: 'Also on ' },
      { name: 'Network B' },
      { text: ': 2 switches' },
    ])
  })
})
