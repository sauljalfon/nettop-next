import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import type { Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { buildHierarchies } from '../map/hierarchy'
import { hierarchyFixture } from '../map/hierarchyFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { buildProblems } from './problems'

const AGGS = ['AGG-03', 'AGG-08', 'AGG-15']

/** The acceptance fixture as it is: its AGGs have no cable to BB-01, so each has an `uplink:` row. */
const raw = acceptanceSnapshot()

/** The fixture with a cable from BB-01 to each AGG, so only the INV-09 rules below are in play. */
const withBB = (s: Snapshot): Snapshot => ({
  ...s,
  endpoints: [
    ...s.endpoints,
    ...AGGS.flatMap((id) => [
      { id: `${id}:to-bb`, equipmentId: id, label: 'To BB' },
      { id: `BB-01:to-${id}`, equipmentId: 'BB-01', label: `To ${id}` },
    ]),
  ],
  links: [
    ...s.links,
    ...AGGS.map((id) => ({
      id: `bb-cable-${id}`,
      kind: 'cable' as const,
      a: `BB-01:to-${id}`,
      b: `${id}:to-bb`,
    })),
  ],
})

/** INV-09. With the AGGs cabled to the BB, the acceptance fixture has switches without serial numbers and nothing else wrong. */
const base = withBB(raw)
const SWITCHES = base.equipment.filter((e) => e.kind === 'switch')

/** The fixture with every switch given a serial number: a clean snapshot. */
const clean = (): Snapshot => ({
  ...base,
  equipment: base.equipment.map((e) =>
    e.kind === 'switch' ? { ...e, serialNumber: `SN-${e.id}` } : e,
  ),
})
const problemsOf = (s: Snapshot, installed = s) =>
  buildProblems(
    s,
    indexSnapshot(s),
    new Set(installed.equipment.map((e) => e.id)),
  )
const keysOf = (s: Snapshot) => problemsOf(s).map((p) => p.key)

describe('INV-09 problems', () => {
  it('finds only the missing serial numbers on the acceptance fixture, and nothing on a clean one', () => {
    expect(keysOf(base)).toEqual(SWITCHES.map((e) => `serial:${e.id}`))
    expect(problemsOf(clean())).toEqual([])
  })

  it('is empty for an empty installed root', () => {
    const none: Snapshot = {
      ...base,
      sites: [],
      nodes: [],
      racks: [],
      equipment: [],
      endpoints: [],
      links: [],
      subpanels: [],
    }
    expect(problemsOf(none)).toEqual([])
  })

  it('flags a cable whose ends carry different networks, on its A end’s equipment', () => {
    const s = clean()
    s.links = [
      ...s.links,
      { id: 'X01', kind: 'cable', a: 'EDGE-22:p2', b: 'AGG-03:p2' },
    ]
    const [p] = problemsOf(s)
    expect(problemsOf(s)).toHaveLength(1)
    expect(p).toMatchObject({
      key: 'networks:X01',
      equipmentId: 'EDGE-22',
      endpointId: 'EDGE-22:p2',
      cableId: 'X01',
      proposed: false,
      i: 0,
    })
    expect(p.values).toMatchObject({
      what: 'EDGE-22',
      problem: 'A circuit joins two networks',
      site: 'DR Site',
      node: 'DR Access',
    })
    expect(p.values.detail).toBe(
      'X01: Network B at EDGE-22 2 ↔ Network A at AGG-03 2',
    )
  })

  it('keeps the networks, equipment and ports of the detail as pieces of their own', () => {
    const s = clean()
    s.networks = s.networks.map((n) =>
      n.id === 'B' ? { ...n, name: 'רשת ב' } : n,
    )
    s.links = [
      ...s.links,
      { id: 'X01', kind: 'cable', a: 'EDGE-22:p2', b: 'AGG-03:p2' },
    ]
    const [p] = problemsOf(s)
    const pieces = p.parts!.detail
    expect(piecesText(pieces)).toBe(p.values.detail)
    const names = pieces.flatMap((x) => ('name' in x ? [x.name] : []))
    expect(names).toEqual(['רשת ב', 'EDGE-22', '2', 'Network A', 'AGG-03', '2'])
  })

  it('reports it at any role: an AGG to a BB of another network', () => {
    const s = clean()
    s.links = [
      ...s.links,
      { id: 'X02', kind: 'cable', a: 'AGG-12:p5', b: 'BB-01:p5' },
    ]
    expect(keysOf(s)).toEqual(['networks:X02'])
  })

  it('does not flag a cable to a router that is on the other end’s network too, but still flags a third one', () => {
    const s = clean()
    s.equipment = s.equipment.map((e) =>
      e.id === 'BB-01' ? { ...e, deviceType: 'router' as const } : e,
    )
    s.equipmentNetworks = [{ equipmentId: 'BB-01', networkId: 'B' }]
    s.networks = [
      ...s.networks,
      { id: 'C', name: 'Network C', color: '#aa5500' },
    ]
    s.links = [
      ...s.links,
      { id: 'X03', kind: 'cable', a: 'EDGE-22:p6', b: 'BB-01:p6' }, // B ↔ router of A and B
      { id: 'X04', kind: 'cable', a: 'AGG-03:p6', b: 'BB-01:p7' }, // A ↔ router of A and B
    ]
    // No cable problem. The router is now a BB of Network B too, and Network B's
    // AGG-12 has no cable to it: that is the one problem left.
    expect(keysOf(s)).toEqual(['uplink:AGG-12'])
    s.equipment = s.equipment.map((e) =>
      e.id === 'EDGE-22' ? { ...e, networkId: 'C' } : e,
    )
    expect(keysOf(s)).toContain('networks:X03')
    expect(keysOf(s)).not.toContain('networks:X04')
  })

  it('does not flag a cable with an unnetworked end or the same network', () => {
    const s = clean()
    s.links = [
      ...s.links,
      { id: 'X03', kind: 'cable', a: 'AGG-03:p5', b: 'AGG-08:p5' },
      { id: 'X04', kind: 'cable', a: 'AGG-03:p6', b: 'PANEL-A:9:f' },
    ]
    expect(keysOf(s)).toEqual([])
  })

  it('flags a faulty or disabled port that has a cable, not one without', () => {
    const s = clean()
    s.endpoints = s.endpoints.map((p) =>
      p.id === 'EDGE-17:p1'
        ? { ...p, state: 'faulty' as const }
        : p.id === 'AGG-03:p1'
          ? { ...p, state: 'disabled' as const }
          : p.id === 'EDGE-17:p20'
            ? { ...p, state: 'faulty' as const }
            : p,
    )
    const rows = problemsOf(s)
    expect(rows.map((r) => r.key)).toEqual([
      'port:EDGE-17:p1',
      'port:AGG-03:p1',
    ])
    expect(rows[0]).toMatchObject({
      equipmentId: 'EDGE-17',
      endpointId: 'EDGE-17:p1',
      cableId: 'A01',
    })
    expect(rows[0].values).toMatchObject({
      what: 'EDGE-17',
      problem: 'A faulty port has a cable',
      detail: '1 is faulty and carries A01',
    })
    expect(rows[1].values.problem).toBe('A disabled port has a cable')
    expect(rows[1].values.detail).toBe('1 is disabled and carries A04')
    expect(piecesText(rows[0].parts!.detail)).toBe(rows[0].values.detail)
  })

  it('lists every equipment sharing an IP address and names the others', () => {
    const s = clean()
    s.equipment = s.equipment.map((e) =>
      e.id === 'AGG-03' || e.id === 'AGG-08' || e.id === 'AGG-15'
        ? { ...e, ipAddress: e.id === 'AGG-15' ? ' 10.0.0.5 ' : '10.0.0.5' }
        : e.id === 'BB-01'
          ? { ...e, ipAddress: '10.0.0.6' }
          : e,
    )
    const rows = problemsOf(s)
    expect(rows.map((r) => r.key)).toEqual([
      'ip:AGG-03',
      'ip:AGG-08',
      'ip:AGG-15',
    ])
    expect(rows[0].values.problem).toBe('The same IP address twice')
    expect(rows[0].values.detail).toBe('10.0.0.5 is also AGG-08, AGG-15')
    expect(rows[2].values.detail).toBe('10.0.0.5 is also AGG-03, AGG-08')
  })

  it('keeps Hebrew equipment names apart in the IP detail', () => {
    const s = clean()
    s.equipment = s.equipment.map((e) =>
      e.id === 'AGG-03'
        ? { ...e, name: 'מתג ליבה 3', ipAddress: '10.1.1.1' }
        : e.id === 'AGG-08'
          ? { ...e, ipAddress: '10.1.1.1' }
          : e,
    )
    const rows = problemsOf(s)
    expect(rows.map((r) => r.values.what)).toEqual(['מתג ליבה 3', 'AGG-08'])
    expect(rows[1].parts!.detail).toContainEqual({ name: 'מתג ליבה 3' })
  })

  it('flags a switch with no serial number, not a panel or an HDF', () => {
    const s = clean()
    s.equipment = s.equipment.map((e) =>
      e.id === 'AGG-15' ? { ...e, serialNumber: '  ' } : e,
    )
    const rows = problemsOf(s)
    expect(rows.map((r) => r.key)).toEqual(['serial:AGG-15'])
    expect(rows[0].values.problem).toBe('A switch has no serial number')
    expect(rows[0].values.detail).toBe('Fill it in with Edit details')
    expect(rows[0].equipmentId).toBe('AGG-15')
    expect(rows[0].endpointId).toBeUndefined()
  })

  it('words the serial problem from the type: Router, Other device with its text as a name', () => {
    const s = clean()
    s.equipment = s.equipment.map((e) =>
      e.id === 'AGG-15'
        ? { ...e, serialNumber: '', deviceType: 'router' as const }
        : e.id === 'AGG-12'
          ? {
              ...e,
              serialNumber: '',
              deviceType: 'other' as const,
              deviceText: 'Camera',
            }
          : e,
    )
    const rows = problemsOf(s)
    const by = (id: string) => rows.find((r) => r.key === `serial:${id}`)!
    expect(by('AGG-15').values.problem).toBe('Router has no serial number')
    expect(by('AGG-12').values.problem).toBe(
      'Other device has no serial number',
    )
    expect(by('AGG-12').parts!.detail[0]).toEqual({ name: 'Camera' })
  })

  it('numbers the rows in the order of the rules, with keys that do not depend on position', () => {
    const s = clean()
    s.links = [
      ...s.links,
      { id: 'X01', kind: 'cable', a: 'EDGE-22:p2', b: 'AGG-03:p2' },
    ]
    s.equipment = s.equipment.map((e) =>
      e.id === 'AGG-15' ? { ...e, serialNumber: '' } : e,
    )
    const rows = problemsOf(s)
    expect(rows.map((r) => [r.i, r.key])).toEqual([
      [0, 'networks:X01'],
      [1, 'serial:AGG-15'],
    ])
    // Removing the first problem does not change the key of the other.
    s.links = s.links.filter((l) => l.id !== 'X01')
    expect(keysOf(s)).toEqual(['serial:AGG-15'])
  })

  it('marks a problem on equipment the plan adds as proposed', () => {
    const planned: Snapshot = { ...base, context: 'planned' }
    const rows = problemsOf(planned, {
      ...base,
      equipment: base.equipment.filter((e) => e.id !== 'AGG-15'),
    })
    expect(rows.find((r) => r.key === 'serial:AGG-15')!.proposed).toBe(true)
    expect(rows.find((r) => r.key === 'serial:AGG-03')!.proposed).toBe(false)
  })

  it('gives each row the icon of its equipment', () => {
    const s = clean()
    s.equipment = s.equipment.map((e) =>
      e.id === 'AGG-15' ? { ...e, serialNumber: '' } : e,
    )
    expect(problemsOf(s).map((r) => r.icon)).toEqual(['switch'])
  })
})

/** OV-11 (was HI-08). One `uplink:` row per marked switch and per AGG with no BB, from the hierarchy. */
describe('OV-11 uplink problems', () => {
  /** Both AGGs are cabled to the BB, so no AGG is without one. */
  const hier = () => {
    const f = hierarchyFixture()
      .site('s1', 'Main')
      .node('n1', 's1', 'Hall 1')
      .sw('BB1', 'backbone', 'A')
      .sw('AGG1', 'aggregation', 'A', undefined, 'Agg One')
      .sw('AGG2', 'aggregation', 'A')
    f.run('BB1', 'AGG1')
    f.run('BB1', 'AGG2')
    return f
  }
  const uplinkRows = (s: Snapshot) =>
    problemsOf(s).filter((p) => p.key.startsWith('uplink:'))

  it('gives a switch with one uplink no row, and one with two uplinks none either', () => {
    const f = hier()
      .sw('ONE', 'access', 'A', 'n1')
      .sw('TWO', 'access', 'A', 'n1')
    f.run('ONE', 'AGG1')
    f.run('TWO', 'AGG1')
    f.run('TWO', 'AGG2')
    expect(uplinkRows(f.snapshot())).toEqual([])
  })

  it('gives an AGG with no cable to a BB its row, naming the network', () => {
    const f = hierarchyFixture()
      .site('s1', 'Main')
      .sw('BB1', 'backbone', 'A')
      .sw('AGG1', 'aggregation', 'A', undefined, 'Agg One')
      .sw('AGG2', 'aggregation', 'A')
    f.run('BB1', 'AGG2')
    const rows = uplinkRows(f.snapshot())
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      key: 'uplink:AGG1',
      equipmentId: 'AGG1',
      proposed: false,
      values: {
        what: 'Agg One',
        problem: 'An AGG has no BB uplink',
        detail: 'No cable reaches a BB of Network A',
      },
    })
    expect(rows[0].parts?.detail).toEqual([
      { text: 'No cable reaches a BB of ' },
      { name: 'Network A' },
    ])
  })

  it('gives a chained switch its row, naming its parents', () => {
    const f = hier()
      .sw('P1', 'access', 'A', 'n1', 'Parent One')
      .sw('P2', 'access', 'A', 'n1', 'Parent Two')
      .sw('KID', 'access', 'A', 'n1')
    f.run('P1', 'AGG1')
    f.run('P1', 'AGG2')
    f.run('P2', 'AGG1')
    f.run('P2', 'AGG2')
    f.run('KID', 'P1')
    f.run('KID', 'P2')
    const [row] = uplinkRows(f.snapshot())
    expect(row.key).toBe('uplink:KID')
    expect(row.values.problem).toBe('A switch is chained behind another')
    expect(row.parts?.detail).toEqual([
      { text: 'Behind ' },
      { name: 'Parent One' },
      { text: ', ' },
      { name: 'Parent Two' },
    ])
    expect(row.values.detail).toBe('Behind Parent One, Parent Two')
  })

  it('gives a switch with no uplink its row', () => {
    const f = hier().sw('LOST', 'access', 'A', 'n1')
    const [row] = uplinkRows(f.snapshot())
    expect(row.key).toBe('uplink:LOST')
    expect(row.values.problem).toBe('A switch has no uplink')
    expect(row.parts?.detail).toEqual([
      { text: 'No cable reaches an AGG or BB' },
    ])
  })

  it('gives a switch that reaches only another network its row, and keeps the cable row', () => {
    const f = hier()
      .sw('ACC', 'access', 'A', 'n1')
      .sw('FAR', 'access', 'B', 'n1', 'Far switch')
      .sw('FAR2', 'access', 'B', 'n1', 'Far two')
    f.run('ACC', 'FAR')
    f.run('ACC', 'FAR2')
    const s = f.snapshot()
    const row = uplinkRows(s).find((r) => r.key === 'uplink:ACC')!
    expect(row.values.problem).toBe('A switch reaches only another network')
    expect(row.parts?.detail).toEqual([
      { name: 'Far switch' },
      { text: ' on ' },
      { name: 'Network B' },
      { text: ', ' },
      { name: 'Far two' },
      { text: ' on ' },
      { name: 'Network B' },
    ])
    expect(keysOf(s).filter((k) => k.startsWith('networks:'))).toHaveLength(2)
  })

  it('gives a switch with an other-network cable and an uplink no uplink row, but keeps the cable row', () => {
    const f = hier()
      .sw('ACC', 'access', 'A', 'n1')
      .sw('FAR', 'access', 'B', 'n1')
    f.run('ACC', 'AGG1')
    f.run('ACC', 'FAR')
    const s = f.snapshot()
    expect(uplinkRows(s).map((r) => r.key)).not.toContain('uplink:ACC')
    expect(keysOf(s).filter((k) => k.startsWith('networks:'))).toHaveLength(1)
  })

  it('has as many rows as the hierarchies mark, over every network, after the other rules', () => {
    const f = hier()
      .sw('LOST', 'access', 'A', 'n1')
      .sw('ONE', 'access', 'A', 'n1')
      .sw('BOTH', 'access', 'A', 'n1')
      .sw('LOST2', 'access', 'B', 'n1')
      .sw('AGG3', 'aggregation', 'A') // no BB cable
    f.run('ONE', 'AGG1')
    f.run('BOTH', 'AGG1')
    f.run('BOTH', 'AGG2')
    const s = f.snapshot()
    const marked = [...buildHierarchies(indexSnapshot(s)).values()].reduce(
      (n, h) =>
        n +
        [...h.switches.values()].filter((w) => w.mark).length +
        h.noTop.size,
      0,
    )
    // LOST, LOST2 and the AGG without a BB.
    expect(marked).toBe(3)
    expect(uplinkRows(s)).toHaveLength(marked)
    const keys = keysOf(s)
    const first = keys.findIndex((k) => k.startsWith('uplink:'))
    expect(keys.slice(first).every((k) => k.startsWith('uplink:'))).toBe(true)
  })

  it('marks the row proposed when the switch is not installed', () => {
    const f = hier().sw('LOST', 'access', 'A', 'n1')
    const s = { ...f.snapshot(), context: 'planned' as const }
    const rows = problemsOf(s, { ...s, equipment: [] })
    expect(rows.find((r) => r.key === 'uplink:LOST')).toMatchObject({
      proposed: true,
    })
  })

  it('gives the acceptance fixture as it is one row for each of its three AGGs, since no cable joins them to BB-01', () => {
    expect(keysOf(raw).filter((k) => k.startsWith('uplink:'))).toEqual(
      AGGS.map((id) => `uplink:${id}`),
    )
    expect(keysOf(base).filter((k) => k.startsWith('uplink:'))).toEqual([])
  })
})
