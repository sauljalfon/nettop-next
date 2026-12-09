import { describe, expect, it } from 'vitest'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import type { Equipment, Snapshot } from '../../shared/types'
import { COLUMNS, PILLS } from './columns'
import { applyQuery, valueOptions, type Query } from './query'
import { buildRows } from './rows'

const device = (
  id: string,
  more: Partial<Equipment>,
  unit: number,
): Equipment => ({
  id,
  name: id,
  kind: 'switch',
  role: 'none',
  rackId: 'rack-a03',
  unit,
  height: 1,
  ...more,
})

function withActive(): Snapshot {
  const s = acceptanceSnapshot()
  return {
    ...s,
    equipment: [
      ...s.equipment,
      device(
        'RTR-01',
        { deviceType: 'router', role: 'backbone', networkId: 'B' },
        30,
      ),
      device(
        'SRV-01',
        { deviceType: 'server', networkId: 'A', half: 'left' },
        7,
      ),
      device(
        'LC-01',
        { kind: 'panel', deviceType: 'lancast', role: 'passive' },
        9,
      ),
      device(
        'CAM-01',
        { deviceType: 'other', deviceText: 'Camera', networkId: 'A' },
        10,
      ),
    ],
    equipmentNetworks: [{ equipmentId: 'RTR-01', networkId: 'A' }],
  }
}

const rowsOf = (s: Snapshot) =>
  buildRows(
    s,
    indexSnapshot(s),
    new Set(s.equipment.map((e) => e.id)),
    new Set(s.links.map((l) => l.id)),
  )

const query = (filters: Record<string, string[]> = {}): Query => ({
  search: '',
  filters,
  sort: { key: 'name', dir: 1 },
  collapsed: new Set(),
  page: 1,
})

describe('AD-03 the Inventory names the type', () => {
  const s = withActive()
  const rows = rowsOf(s).equipment
  const row = (id: string) => rows.find((r) => r.key === id)!

  it('has a Type column and pill and no Kind', () => {
    const keys = COLUMNS.equipment.map((c) => c.key)
    expect(keys).toContain('type')
    expect(keys).not.toContain('kind')
    const pills = PILLS.equipment.map(([k]) => k)
    expect(pills).toContain('type')
    expect(pills).not.toContain('kind')
  })

  it('reads each device by its type', () => {
    expect(row('RTR-01').values.type).toBe('Router')
    expect(row('SRV-01').values.type).toBe('Server')
    expect(row('LC-01').values.type).toBe('Lancast')
    expect(row('EDGE-17').values.type).toBe('Switch')
    expect(row('PANEL-A').values.type).toBe('Panel')
    expect(row('HDF-01').values.type).toBe('HDF')
    expect(row('CAM-01').values.type).toBe('Other device')
    expect(row('CAM-01').parts?.type).toEqual([
      { text: 'Other device · ' },
      { name: 'Camera' },
    ])
  })

  it('the Type pill lists Router, Server and Lancast', () => {
    const texts = valueOptions(rows, 'equipment', 'type').map((o) => o.text)
    expect(texts).toEqual(
      expect.arrayContaining(['Router', 'Server', 'Lancast']),
    )
  })

  it('lists a router under each of its networks', () => {
    expect(row('RTR-01').lists?.net).toEqual(['B', 'A'])
    expect(row('RTR-01').values.net).toBe('Network B, Network A')
    const inB = applyQuery(rows, 'equipment', query({ net: ['B'] })).all
    expect(inB.map((r) => r.key)).toContain('RTR-01')
    const inA = applyQuery(rows, 'equipment', query({ net: ['A'] })).all
    expect(inA.map((r) => r.key)).toContain('RTR-01')
    expect(inB.map((r) => r.key)).not.toContain('SRV-01')
  })

  it('the Network pill offers each network by its name', () => {
    expect(
      valueOptions(rows, 'equipment', 'net').filter((o) => o.value !== ''),
    ).toEqual([
      { value: 'A', text: 'Network A' },
      { value: 'B', text: 'Network B' },
    ])
  })

  it('a typed "Router" Other device does not collide with the Router type', () => {
    const odd = rowsOf({
      ...s,
      equipment: s.equipment.map((e) =>
        e.id === 'CAM-01' ? { ...e, deviceText: 'Router' } : e,
      ),
    }).equipment
    const texts = valueOptions(odd, 'equipment', 'type').map((o) => o.text)
    expect(texts.filter((t) => t === 'Router')).toHaveLength(1)
    expect(texts).toContain('Other device')
  })

  it('groups by the first network and names the group by that network alone', () => {
    const r = applyQuery(
      rows.filter((x) => x.key === 'RTR-01'),
      'equipment',
      { ...query(), group: 'net' },
    )
    const b = r.groups!.find((g) => g.value === 'B')!
    expect(b.text).toBe('Network B')
    expect(b.rows.map((x) => x.key)).toContain('RTR-01')
    expect(r.groups!.reduce((n, g) => n + g.count, 0)).toBe(r.total)
  })

  it('a passive has no network', () => {
    expect(row('PANEL-A').lists?.net).toEqual([])
    expect(row('LC-01').lists?.net).toEqual([])
  })

  it('reads the U of a half device as "7 left"', () => {
    expect(row('SRV-01').values.unit).toBe('7 left')
    expect(row('EDGE-17').values.unit).toBe('1')
    const right = rowsOf({
      ...s,
      equipment: s.equipment.map((e) =>
        e.id === 'SRV-01' ? { ...e, half: 'right' as const } : e,
      ),
    }).equipment.find((r) => r.key === 'SRV-01')!
    expect(right.values.unit).toBe('7 right')
  })

  it('sorts the U column as a number', () => {
    const sorted = applyQuery(rows, 'equipment', {
      ...query(),
      sort: { key: 'unit', dir: 1 },
    }).all
    const units = sorted.map((r) => Number(r.raw.unit ?? r.values.unit))
    expect(units).toEqual([...units].sort((a, b) => a - b))
  })
})

describe('AD-03 a cable follows the shared network rule', () => {
  it('a cable at a router of B and A reads the network of its other end', () => {
    const s = withActive()
    const rtrPort = { id: 'rtr-p1', equipmentId: 'RTR-01', label: '1' }
    const aggPort = s.endpoints.find((p) => p.equipmentId === 'AGG-03')!
    const withCable: Snapshot = {
      ...s,
      endpoints: [...s.endpoints, rtrPort],
      links: [
        ...s.links,
        {
          id: 'RTR-CABLE',
          a: 'rtr-p1',
          b: aggPort.id,
          kind: 'cable' as const,
        },
      ],
    }
    const cable = rowsOf(withCable).cables.find((r) => r.key === 'RTR-CABLE')!
    // AGG-03 is in A; the router has A among its networks: the cable is A's.
    expect(cable.raw.net).toBe('A')
  })
})
