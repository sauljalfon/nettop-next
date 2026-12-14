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

describe('2b Part 2: a server or other device not cabled, or cabled into another network', () => {
  const build = () => {
    const f = hierarchyFixture()
      .site('s1')
      .node('n1', 's1')
      .sw('AGG', 'aggregation', 'A', 'n1')
      .sw('EDGE-17', 'access', 'A', 'n1')
      .sw('EDGE-22', 'access', 'B', 'n1')
      .sw('RTR-01', 'backbone', 'A', 'n1')
      .router('RTR-01', ['B'])
      .sw('SRV-01', 'access', 'A', 'n1')
      .type('SRV-01', 'server')
      .sw('SRV-04', 'access', 'A', 'n1')
      .type('SRV-04', 'server')
      .sw('SRV-05', 'access', 'B', 'n1')
      .type('SRV-05', 'server')
      .sw('SRV-09', 'access', 'A', 'n1')
      .type('SRV-09', 'server')
      .sw('WLC-01', 'access', 'A', 'n1')
      .type('WLC-01', 'other')
    f.run('EDGE-17', 'AGG')
    f.run('SRV-01', 'EDGE-17')
    f.run('SRV-04', 'EDGE-22')
    f.run('SRV-05', 'RTR-01')
    const s = f.snapshot()
    s.equipment = s.equipment.map((e) =>
      e.id === 'WLC-01' ? { ...e, deviceText: 'Wireless controller' } : e,
    )
    return s
  }
  const endRows = () => {
    const s = build()
    return buildProblems(s, indexSnapshot(s), new Set()).filter((r) =>
      r.key.startsWith('end-'),
    )
  }

  it('lists an uncabled one as Not cabled, with its type and name', () => {
    const rows = endRows()
    const srv09 = rows.find((r) => r.key === 'end-uncabled:SRV-09')!
    expect(srv09.equipmentId).toBe('SRV-09')
    expect(srv09.values.problem).toBe('Not cabled')
    expect(srv09.parts?.detail).toEqual([
      { text: 'Server' },
      { text: ' ' },
      { name: 'SRV-09' },
    ])
    const wlc = rows.find((r) => r.key === 'end-uncabled:WLC-01')!
    expect(wlc.parts?.detail).toEqual([
      { name: 'Wireless controller' },
      { text: ' ' },
      { name: 'WLC-01' },
    ])
  })

  it('names the other network’s switch it is cabled into', () => {
    const row = endRows().find((r) => r.key === 'end-network:SRV-04')!
    expect(row.equipmentId).toBe('SRV-04')
    expect(row.values.detail).toBe(
      'Cabled into EDGE-22, a Network B switch; SRV-04 is in Network A',
    )
    expect(row.parts?.detail?.filter((p) => 'name' in p)).toEqual([
      { name: 'EDGE-22' },
      { name: 'Network B' },
      { name: 'SRV-04' },
      { name: 'Network A' },
    ])
  })

  it('says nothing of one on its own network’s switch, or on a router also in its network', () => {
    expect(endRows().map((r) => r.key)).toEqual([
      'end-network:SRV-04',
      'end-uncabled:SRV-09',
      'end-uncabled:WLC-01',
    ])
  })
})
