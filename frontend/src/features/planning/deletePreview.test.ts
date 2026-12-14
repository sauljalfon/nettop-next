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
