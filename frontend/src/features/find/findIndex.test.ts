import { describe, expect, it } from 'vitest'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { buildFindIndex, findAll } from './findIndex'
import type { Snapshot } from '../../shared/types'
import { piecesText } from '../../shared/textPieces'

function items(edit?: (s: Snapshot) => Snapshot) {
  const s0 = acceptanceSnapshot()
  const s = edit ? edit(s0) : s0
  return buildFindIndex(indexSnapshot(s), s)
}

const withDetails = (s: Snapshot): Snapshot => ({
  ...s,
  equipment: s.equipment.map((e) =>
    e.name === 'EDGE-17'
      ? { ...e, ipAddress: '10.20.30.17', serialNumber: 'SN-98765' }
      : e.name === 'EDGE-22'
        ? { ...e, name: 'מתג קומה' }
        : e,
  ),
  links: s.links.map((l) =>
    l.id === 'A03' ? { ...l, label: 'Lobby uplink' } : l,
  ),
})

/** The server names a switch's jacks "Port 4"; the test fixture only numbers them. */
const portNames = (s: Snapshot): Snapshot => ({
  ...s,
  endpoints: s.endpoints.map((p) =>
    /^\d+$/.test(p.label) ? { ...p, label: `Port ${p.label}` } : p,
  ),
})

const ids = (groups: ReturnType<typeof findAll>, kind: string) =>
  groups.find((g) => g.kind === kind)?.rows.map((r) => r.id) ?? []

describe('FD-01 Find reads names, details and cable labels', () => {
  it("an equipment's IP address finds it", () => {
    const g = findAll(items(withDetails), '10.20.30.17')
    expect(g[0].kind).toBe('equipment')
    expect(g[0].rows[0].pieces).toEqual([{ name: 'EDGE-17' }])
  })
  it('its serial number finds it, whatever the case', () => {
    expect(
      ids(findAll(items(withDetails), 'sn-98765'), 'equipment'),
    ).toHaveLength(1)
  })
  it("a cable's label finds the cable", () => {
    const g = findAll(items(withDetails), 'lobby uplink')
    expect(ids(g, 'cable')).toEqual(['A03'])
    expect(g.find((x) => x.kind === 'cable')!.rows[0].endpointId).toBe(
      'HDF-01:3C/5:f',
    )
  })
  it('"edge 17 p4" finds the port', () => {
    const rows = findAll(items(portNames), 'edge 17 p4').find(
      (g) => g.kind === 'port',
    )!.rows
    expect(piecesText(rows[0].pieces)).toContain('Port 4')
    expect(rows[0].endpointId).toBeTruthy()
  })
  it('a Hebrew name finds its equipment', () => {
    const g = findAll(items(withDetails), 'קומה')
    expect(g[0].rows[0].pieces).toEqual([{ name: 'מתג קומה' }])
  })
  it('lists eight rows of a group and counts the rest', () => {
    const port = findAll(items(), 'edge-17').find((g) => g.kind === 'port')!
    expect(port.rows).toHaveLength(8)
    expect(port.more).toBeGreaterThan(0)
  })
  it('an empty query finds nothing, and a group with no match is left out', () => {
    expect(findAll(items(), '  ')).toEqual([])
    expect(findAll(items(), 'rack a03').map((g) => g.kind)).not.toContain(
      'equipment',
    )
  })
  it('accents are ignored and a name that starts with the query comes first', () => {
    const g = findAll(items(), 'edge-1')
    const names = g[0].rows.map((r) => piecesText(r.pieces))
    expect(names[0].toLowerCase().startsWith('edge-1')).toBe(true)
  })
  it('a switch row is marked and a place opens at its level', () => {
    const g = findAll(items(), 'edge-17')
    expect(g[0].rows[0].isSwitch).toBe(true)
    const places = findAll(items(), 'rack a03').find((x) => x.kind === 'place')!
    expect(places.rows[0].place).toBe('rack')
  })
})

describe('AD-03 Find reads the type', () => {
  const withServer = (s: Snapshot): Snapshot => ({
    ...s,
    equipment: [
      ...s.equipment,
      {
        id: 'SRV-01',
        name: 'SRV-01',
        kind: 'switch',
        deviceType: 'server',
        role: 'none',
        networkId: 'A',
        rackId: 'rack-a03',
        unit: 7,
        height: 1,
      },
    ],
  })
  it('finds "Server SRV-01" and shows the type', () => {
    const f = items(withServer)
    const found = ids(findAll(f, 'Server SRV-01'), 'equipment')
    expect(found).toEqual(['SRV-01'])
    expect(f.rows.get('equipment:SRV-01')?.type).toBe('Server')
  })
  it('does not find a switch by "server"', () => {
    expect(
      ids(findAll(items(withServer), 'server edge-17'), 'equipment'),
    ).toEqual([])
  })
})

describe('FD-13 a rack beats a rack item whose type word matches', () => {
  it('"rack a03" finds Rack A03 and no equipment', () => {
    const f = items((s) => ({
      ...s,
      equipment: [
        ...s.equipment,
        {
          id: 'UPS-A03',
          name: 'UPS-A03',
          kind: 'rack_item',
          role: 'none',
          rackId: 'rack-a03',
          unit: 20,
          height: 2,
          itemType: 'ups',
        },
      ],
    }))
    const g = findAll(f, 'rack a03')
    expect(g[0].kind).toBe('place')
    expect(ids(g, 'equipment')).toEqual([])
  })
})
