import { describe, expect, it } from 'vitest'
import { hierarchyFixture } from '../map/hierarchyFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { buildProblems } from './problems'

describe('INV-09 an end device is not on the tree', () => {
  it('gives a server cabled to a switch no uplink problem', () => {
    const f = hierarchyFixture()
      .node('n1', 's1')
      .sw('AGG', 'aggregation', 'A')
      .sw('EDGE', 'access', 'A', 'n1')
      .sw('SRV-01', 'access', 'A', 'n1')
      .type('SRV-01', 'server')
    f.run('EDGE', 'AGG')
    f.run('SRV-01', 'EDGE')
    const s = f.snapshot()
    const rows = buildProblems(s, indexSnapshot(s), new Set())
    expect(rows.filter((r) => r.key.startsWith('uplink:'))).toEqual([])
  })
})
