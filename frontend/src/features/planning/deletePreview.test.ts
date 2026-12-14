import { describe, expect, it } from 'vitest'
import type { Endpoint, Link, Snapshot } from '../../shared/types'
import { piecesText } from '../../shared/textPieces'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { hierarchyFixture } from '../map/hierarchyFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import {
  circuitsCut,
  cutOffEndDevices,
  cutOffLine,
  deleteLines,
  disconnectLines,
  equipmentDeletePreview,
  lostWayUp,
  lostWayUpLine,
} from './deletePreview'

// The fixture labels switch ports "1"; the server's are "Port 1".
const fixture = acceptanceSnapshot()
const snapshot: Snapshot = {
  ...fixture,
  endpoints: fixture.endpoints.map((p) =>
    p.side || p.subpanelId ? p : { ...p, label: `Port ${p.label}` },
  ),
}
const index = indexSnapshot(snapshot)
const idOf = (name: string) =>
  snapshot.equipment.find((e) => e.name === name)!.id

it('ED-08 PANEL-A: 48 positions, six cables, and the three circuits through it', () => {
  const p = equipmentDeletePreview(snapshot, index, idOf('PANEL-A'))!
  expect(p.endpointCount).toBe(48)
  expect(p.cableIds).toEqual(['A01', 'A02', 'A05', 'A06', 'A09', 'A10'])
  // Access end first, duplicates (A01 and A02 are one circuit) removed.
  expect(p.circuits.map((c) => c.label)).toEqual([
    'EDGE-17 Port 1 → AGG-03 Port 1',
    'EDGE-17 Port 2 → AGG-08 Port 1',
    'EDGE-17 Port 3 → BB-01 Port 1',
  ])
})

it('puts the access end first whichever cable of the circuit is asked for', () => {
  const fromAgg = circuitsCut(snapshot, index, ['A04'])
  expect(fromAgg.map((c) => c.label)).toEqual([
    'EDGE-17 Port 1 → AGG-03 Port 1',
  ])
  const both = circuitsCut(snapshot, index, ['A04', 'A01'])
  expect(both).toHaveLength(1)
})

it('a cable with a dead end on either side cuts no circuit', () => {
  // Remove the bridge-side continuation: a cable whose far side runs into a free position.
  const cut: Snapshot = {
    ...snapshot,
    links: snapshot.links.filter((l) => l.id !== 'A02'),
  }
  const i = indexSnapshot(cut)
  expect(circuitsCut(cut, i, ['A01'])).toEqual([])
  expect(circuitsCut(cut, i, ['no-such-cable'])).toEqual([])
})

it('never crosses sibling ports: a switch port ends the walk', () => {
  // AGG-03 Port 1's circuit does not continue to AGG-03's other ports.
  const labels = circuitsCut(snapshot, index, ['A04']).flatMap((c) => c.ends)
  expect(labels).toEqual(['EDGE-17:p1', 'AGG-03:p1'])
})

it('a switch lists its ports and cables; EDGE-17 cuts the same three circuits', () => {
  const p = equipmentDeletePreview(snapshot, index, idOf('EDGE-17'))!
  expect(p.cableIds).toEqual(['A01', 'A05', 'A09'])
  expect(p.circuits).toHaveLength(3)
  expect(equipmentDeletePreview(snapshot, index, 'nope')).toBeUndefined()
})

it('equipment without cables cuts nothing', () => {
  const p = equipmentDeletePreview(snapshot, index, idOf('AGG-15'))!
  expect(p.cableIds).toEqual([])
  expect(p.circuits).toEqual([])
  expect(deleteLines(p, false, index).cutsTitle).toBe(
    'No circuit runs through it.',
  )
})

it('writes the confirm text for installed and for proposed equipment', () => {
  const p = equipmentDeletePreview(snapshot, index, idOf('PANEL-A'))!
  const installed = deleteLines(p, false, index)
  expect(piecesText(installed.title)).toBe('Delete PANEL-A?')
  expect(piecesText(installed.headline)).toBe(
    'Removes PANEL-A, its 48 positions and their front/rear bridges and 6 cables (A01, A02, A05, A06, A09, A10).',
  )
  expect(installed.cutsTitle).toBe('Cuts 3 circuits:')
  expect(installed.footer).toContain('unchanged until the plan is recorded')
  const proposed = deleteLines(p, true, index)
  expect(piecesText(proposed.headline)).toContain(
    'only in this plan, so its addition is dropped',
  )
  expect(proposed.footer).toBe('')
  const edge = deleteLines(
    equipmentDeletePreview(snapshot, index, idOf('EDGE-17'))!,
    false,
    index,
  )
  expect(piecesText(edge.headline)).toContain('its 24 ports and 3 cables')
  expect(piecesText(edge.headline)).not.toContain('bridges')
})

it('disconnect words name the cut circuit, or say none runs through', () => {
  const a = disconnectLines(snapshot, index, 'A03', false)
  expect(a.title).toBe('Disconnect A03?')
  expect(piecesText(a.cuts)).toBe('Cuts EDGE-17 Port 1 → AGG-03 Port 1.')
  expect(disconnectLines(snapshot, index, 'A03', true).headline).toContain(
    'proposed cable is dropped',
  )
  const cut: Snapshot = {
    ...snapshot,
    links: snapshot.links.filter((l) => l.id !== 'A02'),
  }
  expect(
    piecesText(disconnectLines(cut, indexSnapshot(cut), 'A01', false).cuts),
  ).toBe('No complete circuit runs through it.')
})

it('scale probe: a campus-sized request is computed in well under a second, once per request', () => {
  // About 1,700 equipment and 51,000 endpoints: 1,500 access switches of 24 ports
  // cabled through 30 panels to 60 aggregation switches.
  const equipment: Snapshot['equipment'] = []
  const endpoints: Endpoint[] = []
  const links: Link[] = []
  let cable = 0
  const cableBetween = (a: string, b: string) =>
    links.push({ id: `c${++cable}`, a, b, kind: 'cable' })
  for (let p = 0; p < 30; p++) {
    equipment.push({
      id: `pan${p}`,
      name: `PAN-${p}`,
      kind: 'panel',
      role: 'passive',
      rackId: 'r',
      unit: 1,
      height: 1,
    })
    for (let n = 1; n <= 768; n++)
      for (const side of ['front', 'rear'] as const) {
        const id = `pan${p}:${n}:${side[0]}`
        endpoints.push({
          id,
          equipmentId: `pan${p}`,
          label: `${n} ${side}`,
          position: n,
          side,
        })
        if (side === 'rear')
          links.push({
            id: `b${p}:${n}`,
            a: `pan${p}:${n}:f`,
            b: id,
            kind: 'internal',
          })
      }
  }
  for (let a = 0; a < 60; a++) {
    equipment.push({
      id: `agg${a}`,
      name: `AGG-${a}`,
      kind: 'switch',
      role: 'aggregation',
      networkId: 'n',
      rackId: 'r',
      unit: 1,
      height: 1,
    })
    for (let n = 1; n <= 24; n++)
      endpoints.push({
        id: `agg${a}:p${n}`,
        equipmentId: `agg${a}`,
        label: `Port ${n}`,
      })
  }
  for (let e = 0; e < 1500; e++) {
    equipment.push({
      id: `sw${e}`,
      name: `SW-${e}`,
      kind: 'switch',
      role: 'access',
      networkId: 'n',
      rackId: 'r',
      unit: 1,
      height: 1,
    })
    for (let n = 1; n <= 24; n++) {
      endpoints.push({
        id: `sw${e}:p${n}`,
        equipmentId: `sw${e}`,
        label: `Port ${n}`,
      })
    }
    // The first 12 ports of each switch go through panel e % 30 to an AGG port.
    for (let n = 1; n <= 12; n++) {
      const pos = ((e * 12 + n) % 768) + 1
      const panel = `pan${e % 30}`
      cableBetween(`sw${e}:p${n}`, `${panel}:${pos}:f`)
      cableBetween(`${panel}:${pos}:r`, `agg${(e + n) % 60}:p${(n % 24) + 1}`)
    }
  }
  const campus: Snapshot = {
    ...snapshot,
    equipment,
    endpoints,
    links,
    subpanels: [],
  }
  const started = performance.now()
  const i = indexSnapshot(campus)
  const indexed = performance.now() - started
  const t = performance.now()
  const p = equipmentDeletePreview(campus, i, 'pan0')!
  const elapsed = performance.now() - t
  expect(p.endpointCount).toBe(1536)
  expect(p.cableIds.length).toBeGreaterThan(0)
  expect(p.circuits.length).toBeGreaterThan(0)
  // First request builds the bridge map; a second one is quicker still.
  const t2 = performance.now()
  equipmentDeletePreview(campus, i, 'pan1')
  console.log(
    `deletePreview scale: ${campus.endpoints.length} endpoints, index ${indexed.toFixed(0)} ms, first preview ${elapsed.toFixed(0)} ms, second ${(performance.now() - t2).toFixed(0)} ms`,
  )
  expect(elapsed).toBeLessThan(1000)
}, 30000)

it('RI-12 deleting a rack item says it has no ports or cables', () => {
  const ups = {
    id: 'ups-1',
    name: 'UPS-A03',
    kind: 'rack_item' as const,
    role: 'none',
    rackId: 'rack-a03',
    unit: 5,
    height: 2,
    itemType: 'ups' as const,
  }
  const s = { ...snapshot, equipment: [...snapshot.equipment, ups] }
  const p = equipmentDeletePreview(s, indexSnapshot(s), 'ups-1')!
  expect(piecesText(deleteLines(p, false, index).headline)).toBe(
    'Removes UPS-A03. It has no ports or cables.',
  )
  expect(piecesText(deleteLines(p, true, index).headline)).toBe(
    'UPS-A03 is only in this plan, so its addition is dropped. It has no ports or cables.',
  )
  expect(deleteLines(p, false, index).cutsTitle).toBe(
    'No circuit runs through it.',
  )
})

it('Plan-18 an interface is shown as stored: Gi1/0/49 stays Gi1/0/49', () => {
  const stored: Snapshot = {
    ...snapshot,
    endpoints: snapshot.endpoints.map((p) =>
      p.id === 'EDGE-17:p1' ? { ...p, label: 'Gi1/0/49' } : p,
    ),
  }
  const [c] = circuitsCut(stored, indexSnapshot(stored), ['A01'])
  expect(c.label).toBe('EDGE-17 Gi1/0/49 → AGG-03 Port 1')
})

it('Names a Hebrew equipment name stays its own piece in the confirm and in the circuits', () => {
  const hebrew: Snapshot = {
    ...snapshot,
    equipment: snapshot.equipment.map((e) =>
      e.name === 'PANEL-A' ? { ...e, name: 'אולם-מזרחי 3' } : e,
    ),
  }
  const i = indexSnapshot(hebrew)
  const lines = deleteLines(
    equipmentDeletePreview(hebrew, i, idOf('PANEL-A'))!,
    false,
    i,
  )
  expect(lines.title).toEqual([
    { text: 'Delete ' },
    { name: 'אולם-מזרחי 3' },
    { text: '?' },
  ])
  expect(lines.headline.slice(0, 3)).toEqual([
    { text: 'Removes ' },
    { name: 'אולם-מזרחי 3' },
    {
      text: ', its 48 positions and their front/rear bridges and 6 cables (A01, A02, A05, A06, A09, A10).',
    },
  ])
  const renamed: Snapshot = {
    ...snapshot,
    equipment: snapshot.equipment.map((e) =>
      e.name === 'EDGE-17' ? { ...e, name: 'אולם-מזרחי 3' } : e,
    ),
  }
  const [circuit] = circuitsCut(renamed, indexSnapshot(renamed), ['A01'])
  expect(circuit.pieces).toEqual([
    { name: 'אולם-מזרחי 3' },
    { text: ' ' },
    { name: 'Port 1' },
    { text: ' → ' },
    { name: 'AGG-03' },
    { text: ' ' },
    { name: 'Port 1' },
  ])
})

describe('2b Part 2: the devices a delete leaves with no way up', () => {
  const build = () => {
    const f = hierarchyFixture()
      .site('s1')
      .node('n1', 's1')
      .sw('AGG', 'aggregation', 'A', 'n1')
      .sw('edge-17', 'access', 'A', 'n1', 'EDGE-17')
      .sw('edge-18', 'access', 'A', 'n1', 'EDGE-18')
      .sw('srv-01', 'access', 'A', 'n1', 'SRV-01')
      .type('srv-01', 'server')
      .sw('srv-03', 'access', 'A', 'n1', 'SRV-03')
      .type('srv-03', 'server')
      .sw('srv-02', 'access', 'A', 'n1', 'SRV-02')
      .type('srv-02', 'server')
      .sw('srv-09', 'access', 'A', 'n1', 'SRV-09')
      .type('srv-09', 'server')
      .sw('wlc-01', 'access', 'A', 'n1', 'WLC-01')
      .type('wlc-01', 'other')
    f.run('edge-17', 'AGG')
    f.run('edge-18', 'AGG')
    f.run('srv-03', 'edge-17')
    f.run('srv-01', 'edge-17')
    f.run('srv-02', 'edge-17')
    f.run('srv-02', 'edge-18')
    f.run('wlc-01', 'edge-17')
    const s = f.snapshot()
    s.equipment = s.equipment.map((e) =>
      e.id === 'wlc-01' ? { ...e, deviceText: 'Wireless controller' } : e,
    )
    return s
  }
  const s = build()
  const i = indexSnapshot(s)

  it('names, by name, the end devices whose every way up goes through what is deleted', () => {
    expect(cutOffEndDevices(i, new Set(['edge-17']))).toEqual([
      'srv-01',
      'srv-03',
      'wlc-01',
    ])
    // Deleted with its switch: not left behind. Never cabled: had no way up to lose.
    expect(cutOffEndDevices(i, new Set(['edge-17', 'srv-01']))).toEqual([
      'srv-03',
      'wlc-01',
    ])
    expect(cutOffEndDevices(i, new Set(['edge-17', 'edge-18']))).toEqual([
      'srv-01',
      'srv-02',
      'srv-03',
      'wlc-01',
    ])
    expect(cutOffEndDevices(i, new Set(['edge-18']))).toEqual([])
  })

  it('says it under the cut circuits, type and name', () => {
    const p = equipmentDeletePreview(s, i, 'edge-17')!
    expect(p.cutOff).toEqual(['srv-01', 'srv-03', 'wlc-01'])
    const lines = deleteLines(p, false, i)
    expect(piecesText(lines.cutOff!)).toBe(
      'Leaves 3 devices with no way up: Server SRV-01, Server SRV-03, Wireless controller WLC-01.',
    )
    expect(lines.cutOff!.filter((x) => 'name' in x)).toEqual([
      { name: 'SRV-01' },
      { name: 'SRV-03' },
      { name: 'Wireless controller' },
      { name: 'WLC-01' },
    ])
    expect(piecesText(cutOffLine(i, ['srv-01'])!)).toBe(
      'Leaves 1 device with no way up: Server SRV-01.',
    )
    expect(
      deleteLines(equipmentDeletePreview(s, i, 'edge-18')!, false, i).cutOff,
    ).toBeUndefined()
  })
})

describe('lostWayUp: who a removal in a plan leaves with no way up (Q9)', () => {
  const base = acceptanceSnapshot()
  /** The drawn plan: the snapshot without these equipment and cables. */
  const without = (
    s: Snapshot,
    equipment: string[],
    cables: string[] = [],
  ): Snapshot => {
    const gone = new Set(
      s.endpoints
        .filter((p) => equipment.includes(p.equipmentId))
        .map((p) => p.id),
    )
    return {
      ...s,
      equipment: s.equipment.filter((e) => !equipment.includes(e.id)),
      endpoints: s.endpoints.filter((p) => !gone.has(p.id)),
      links: s.links.filter(
        (l) => !cables.includes(l.id) && !gone.has(l.a) && !gone.has(l.b),
      ),
    }
  }

  it('removing PANEL-DR cuts 1 circuit and EDGE-22 loses its only way up', () => {
    const r = lostWayUp(without(base, ['PANEL-DR']), base, 'PANEL-DR')!
    expect(r.circuits).toBe(1)
    expect(r.names).toEqual([[{ name: 'EDGE-22' }]])
    expect(r.more).toBe(0)
    expect(r.below).toBe(false)
    const line = lostWayUpLine(r)!
    expect(line.head).toBe('This cuts 1 circuit.')
    expect(line.pieces).toEqual([
      { name: 'EDGE-22' },
      { text: ' loses its only way up.' },
    ])
  })

  it('a removed cable of the circuit says the same', () => {
    const r = lostWayUp(without(base, [], ['B03']), base, 'B03')!
    expect(r.circuits).toBe(1)
    expect(r.names).toEqual([[{ name: 'EDGE-22' }]])
  })

  it('with a switch chained below it: "and with it the switches below it"', () => {
    const chained: Snapshot = {
      ...base,
      equipment: [
        ...base.equipment,
        {
          ...base.equipment.find((e) => e.id === 'EDGE-22')!,
          id: 'EDGE-23',
          name: 'EDGE-23',
          unit: 2,
        },
      ],
      endpoints: [
        ...base.endpoints,
        { id: 'EDGE-23:p1', equipmentId: 'EDGE-23', label: '1' },
      ],
      links: [
        ...base.links,
        { id: 'C1', a: 'EDGE-23:p1', b: 'EDGE-22:p2', kind: 'cable' },
      ],
    }
    const r = lostWayUp(without(chained, ['PANEL-DR']), chained, 'PANEL-DR')!
    expect(r.names).toEqual([[{ name: 'EDGE-22' }]])
    expect(r.below).toBe(true)
    expect(piecesText(lostWayUpLine(r)!.pieces)).toBe(
      'EDGE-22 loses its only way up, and with it the switches below it.',
    )
  })

  /** `base` plus switches of one role and network, each with ports p1 and p2, and these cables. */
  const plus = (
    switches: { id: string; role: string; networkId: string }[],
    cables: [string, string, string][],
  ): Snapshot => ({
    ...base,
    equipment: [
      ...base.equipment,
      ...switches.map((x, i) => ({
        ...base.equipment.find((e) => e.id === 'EDGE-22')!,
        id: x.id,
        name: x.id,
        role: x.role,
        networkId: x.networkId,
        unit: 2 + i,
      })),
    ],
    endpoints: [
      ...base.endpoints,
      ...switches.flatMap((x) =>
        ['1', '2'].map((n) => ({
          id: `${x.id}:p${n}`,
          equipmentId: x.id,
          label: n,
        })),
      ),
    ],
    links: [
      ...base.links,
      ...cables.map(([id, a, b]) => ({ id, a, b, kind: 'cable' as const })),
    ],
  })

  it('a chain EDGE-22 — E23 — E24: cutting EDGE-22 — E23 names E23, and the switches below it', () => {
    const s = plus(
      [
        { id: 'E23', role: 'access', networkId: 'B' },
        { id: 'E24', role: 'access', networkId: 'B' },
      ],
      [
        ['C1', 'EDGE-22:p2', 'E23:p1'],
        ['C2', 'E23:p2', 'E24:p1'],
      ],
    )
    const r = lostWayUp(without(s, [], ['C1']), s, 'C1')!
    expect(r.circuits).toBe(1)
    expect(r.names).toEqual([[{ name: 'E23' }]])
    expect(r.below).toBe(true)
  })

  it('the only cable between two backbones, or two top AGGs, names no one: a top has no way up', () => {
    const bbs = plus(
      [
        { id: 'BB-X1', role: 'backbone', networkId: 'X' },
        { id: 'BB-X2', role: 'backbone', networkId: 'X' },
      ],
      [['BX', 'BB-X1:p1', 'BB-X2:p1']],
    )
    const r = lostWayUp(without(bbs, [], ['BX']), bbs, 'BX')!
    expect(r.circuits).toBe(1)
    expect(r.names).toEqual([])
    const aggs = plus(
      [
        { id: 'AGG-Y1', role: 'aggregation', networkId: 'Y' },
        { id: 'AGG-Y2', role: 'aggregation', networkId: 'Y' },
      ],
      [['AY', 'AGG-Y1:p1', 'AGG-Y2:p1']],
    )
    expect(lostWayUp(without(aggs, [], ['AY']), aggs, 'AY')!.names).toEqual([])
  })

  it('a way up the plan adds elsewhere keeps the switch off the list', () => {
    const drawn = without(base, ['PANEL-DR'])
    const rewired: Snapshot = {
      ...drawn,
      links: [
        ...drawn.links,
        { id: 'NEW', a: 'EDGE-22:p2', b: 'AGG-12:p2', kind: 'cable' },
      ],
    }
    const r = lostWayUp(rewired, base, 'PANEL-DR')!
    expect(r.circuits).toBe(1)
    expect(r.names).toEqual([])
    expect(lostWayUpLine(r)).toEqual({
      head: 'This cuts 1 circuit.',
      pieces: [],
    })
  })

  it('names at most 8, then "and 4 more"; Show all lists every one', () => {
    const servers = Array.from({ length: 12 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0')
      return { id: `srv-${n}`, name: `SRV-${n}` }
    })
    const s: Snapshot = {
      ...base,
      equipment: [
        ...base.equipment,
        ...servers.map((x) => ({
          id: x.id,
          name: x.name,
          kind: 'switch' as const,
          deviceType: 'server' as const,
          role: 'access',
          networkId: 'B',
          rackId: 'rack-dr01',
          unit: 5,
          height: 1,
        })),
      ],
      endpoints: [
        ...base.endpoints,
        ...servers.map((x) => ({
          id: `${x.id}:p1`,
          equipmentId: x.id,
          label: 'Port 1',
        })),
      ],
      links: [
        ...base.links,
        ...servers.map((x, i) => ({
          id: `S${i}`,
          a: `${x.id}:p1`,
          b: `EDGE-22:p${i + 3}`,
          kind: 'cable' as const,
        })),
      ],
    }
    const r = lostWayUp(without(s, ['EDGE-22']), s, 'EDGE-22')!
    // EDGE-22 itself is gone, so only the servers behind it are named.
    expect(r.names).toHaveLength(8)
    expect(r.more).toBe(4)
    expect(r.all).toHaveLength(12)
    expect(r.names[0]).toEqual([{ text: 'Server ' }, { name: 'SRV-01' }])
    expect(piecesText(lostWayUpLine(r)!.pieces)).toBe(
      'Server SRV-01, Server SRV-02, Server SRV-03, Server SRV-04, Server SRV-05, Server SRV-06, Server SRV-07, Server SRV-08 and 4 more lose their only way up.',
    )
    expect(piecesText(lostWayUpLine(r, true)!.pieces)).toMatch(
      /^Server SRV-01, .*, Server SRV-11 and Server SRV-12 lose their only way up\.$/,
    )
  })

  it('a removal that cuts nothing says nothing; an unknown ID too', () => {
    expect(
      lostWayUpLine(lostWayUp(without(base, ['AGG-15']), base, 'AGG-15')!),
    ).toBeUndefined()
    expect(lostWayUp(base, base, 'nope')).toBeUndefined()
  })

  it('without a drawn plan (a stale draft) the removal is judged on Installed alone', () => {
    const r = lostWayUp(undefined, base, 'PANEL-DR')!
    expect(r.circuits).toBe(1)
    expect(r.names).toEqual([[{ name: 'EDGE-22' }]])
  })
})
