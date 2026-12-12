import { describe, expect, it } from 'vitest'
import type { Snapshot } from '../../shared/types'
import { buildHierarchies } from './hierarchy'
import { hierarchyFixture } from './hierarchyFixture'
import { indexSnapshot } from './snapshotIndex'

const hierarchies = (s: Snapshot) => buildHierarchies(indexSnapshot(s))

const base = () =>
  hierarchyFixture()
    .site('s1', 'Main')
    .node('n1', 's1', 'Hall 1')
    .sw('BB1', 'backbone', 'A')
    .sw('AGG1', 'aggregation', 'A')

describe('HI-12 active devices on the tree', () => {
  const withRouter = () =>
    base()
      .sw('RTR', 'backbone', 'A', 'n1')
      .router('RTR', ['B'])
      .sw('B-ACC', 'access', 'B', 'n1')
      .sw('EDGE', 'access', 'A', 'n1')
      .sw('SRV', 'access', 'A', 'n1')
      .type('SRV', 'server')

  it('puts a router of Networks A and B at the top of both trees, and a B switch uplinked to it has an uplink', () => {
    const f = withRouter()
    f.run('B-ACC', 'RTR')
    const hs = hierarchies(f.snapshot())
    expect(hs.get('A')!.topIds).toContain('RTR')
    expect(hs.get('B')!.topKind).toBe('backbone')
    expect(hs.get('B')!.topIds).toEqual(['RTR'])
    const s = hs.get('B')!.switches.get('B-ACC')!
    expect(s.uplinks.map((u) => u.farId)).toEqual(['RTR'])
    expect(s.mark).toBeUndefined()
    expect(hs.get('B')!.ups.get('B-ACC')).toHaveLength(1)
    expect(hs.get('B')!.counts.bb).toBe(1)
  })

  it('keeps a server out of every tree, and gives its switch no peer, chain or other-network mark', () => {
    const f = withRouter()
    f.run('EDGE', 'AGG1')
    f.run('SRV', 'EDGE')
    const hs = hierarchies(f.snapshot())
    for (const h of hs.values()) {
      expect(h.switches.has('SRV')).toBe(false)
      expect(h.topIds).not.toContain('SRV')
      expect(h.aggIds).not.toContain('SRV')
    }
    const edge = hs.get('A')!.switches.get('EDGE')!
    expect(edge.uplinks.map((u) => u.farId)).toEqual(['AGG1'])
    expect(edge.peers).toEqual([])
    expect(edge.parents).toEqual([])
    expect(edge.otherNetwork).toEqual([])
    expect(edge.twoUplinks).toBe(false)
    expect(edge.mark).toBeUndefined()
    expect(hs.get('A')!.ups.get('EDGE')).toHaveLength(1)
  })

  it('does not count a server of another network as another network, nor chain through one', () => {
    const f = withRouter()
      .sw('SRV-B', 'access', 'B', 'n1')
      .type('SRV-B', 'server')
    f.run('EDGE', 'SRV-B')
    f.run('EDGE', 'SRV')
    const hs = hierarchies(f.snapshot())
    const edge = hs.get('A')!.switches.get('EDGE')!
    // Cabled only to end devices: no uplink, and not "only another network".
    expect(edge.otherNetwork).toEqual([])
    expect(edge.mark).toBe('no-uplink')
    expect(hs.get('B')!.switches.has('SRV-B')).toBe(false)
  })
})
