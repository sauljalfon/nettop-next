import { describe, expect, it } from 'vitest'
import { buildHierarchies } from './hierarchy'
import { hierarchyOf } from './hierarchyDetails'
import { hierarchyFixture } from './hierarchyFixture'
import { litBy } from './hierarchySelection'
import { indexSnapshot } from './snapshotIndex'

const build = () => {
  const f = hierarchyFixture()
    .site('s1', 'Main')
    .node('n1', 's1', 'Hall')
    .sw('RTR', 'backbone', 'A')
    .router('RTR', ['B'])
    .sw('A-ACC', 'access', 'A', 'n1')
    .sw('B-ACC', 'access', 'B', 'n1')
  f.run('A-ACC', 'RTR')
  f.run('B-ACC', 'RTR')
  const index = indexSnapshot(f.snapshot())
  return { index, hs: buildHierarchies(index) }
}

describe('a router that is the top of two trees', () => {
  it('lights the preferred network and keeps it', () => {
    const { index, hs } = build()
    const lit = litBy(hs, index, { kind: 'equipment', id: 'RTR' }, 'B')
    expect(lit.networkId).toBe('B')
    expect([...lit.tops]).toEqual(['RTR'])
  })

  it('without a preference takes the first network, as before', () => {
    const { index, hs } = build()
    expect(litBy(hs, index, { kind: 'equipment', id: 'RTR' }).networkId).toBe(
      'A',
    )
  })

  it('falls back to today’s order when the equipment is not in the preferred tree', () => {
    const { index, hs } = build()
    expect(
      litBy(hs, index, { kind: 'equipment', id: 'A-ACC' }, 'B').networkId,
    ).toBe('A')
  })

  it('has the drawer read the shown network: a top of B, not of A', () => {
    const { hs } = build()
    expect(hierarchyOf(hs, 'RTR', 'B')?.networkId).toBe('B')
    expect(hierarchyOf(hs, 'RTR')?.networkId).toBe('A')
    expect(hierarchyOf(hs, 'B-ACC', 'A')?.networkId).toBe('B')
    expect(hierarchyOf(hs, 'nothing', 'A')).toBeUndefined()
  })
})
