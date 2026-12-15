import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import type { Equipment, Snapshot } from '../../shared/types'
import { indexSnapshot } from '../map/snapshotIndex'
import { rackHint, rackList, rackListHead, unitLine } from './rackList'
import { physicalSnapshot, withGroupedSwitch } from './testFixture'

const extra = (e: Partial<Equipment> & Pick<Equipment, 'id'>): Equipment =>
  ({
    name: e.id,
    kind: 'switch',
    role: 'access',
    rackId: 'rack-a03',
    unit: 1,
    height: 1,
    ...e,
  }) as Equipment

// Rack A03 of the acceptance example (EDGE-17 U8, PANEL-A U11) with a UPS at
// U1–2, a cable manager at U12 and two half-width servers at U5.
function rackA03(): Snapshot {
  const s = withGroupedSwitch(physicalSnapshot(), 'EDGE-48', 'rack-a03', 6, [
    { count: 48, prefix: 'Port ' },
  ])
  return {
    ...s,
    equipment: [
      ...s.equipment,
      extra({
        id: 'UPS-A03',
        kind: 'rack_item',
        role: 'passive',
        itemType: 'ups',
        unit: 1,
        height: 2,
        networkId: undefined,
      }),
      extra({
        id: 'CM-A03',
        kind: 'rack_item',
        role: 'passive',
        itemType: 'cable-manager',
        unit: 12,
        networkId: undefined,
      }),
      extra({
        id: 'SRV-R',
        deviceType: 'server',
        role: 'access',
        networkId: 'B',
        unit: 5,
        half: 'right',
      }),
      extra({
        id: 'SRV-L',
        deviceType: 'server',
        role: 'access',
        networkId: 'A',
        unit: 5,
        half: 'left',
      }),
    ],
  }
}

describe('R6 the rack’s list (In this rack)', () => {
  const s = rackA03()
  const index = indexSnapshot(s)
  const rows = rackList(index, 'rack-a03')

  it('lists every item, top unit first, a shared unit left then right', () => {
    expect(rows.map((r) => r.equipmentId)).toEqual([
      'CM-A03',
      'PANEL-A',
      'EDGE-17',
      'EDGE-48',
      'SRV-L',
      'SRV-R',
      'UPS-A03',
    ])
    expect(rows.map((r) => r.unit)).toEqual([
      'U12',
      'U11',
      'U8',
      'U6',
      'U5 left',
      'U5 right',
      'U1–2',
    ])
  })

  it('says the type’s first word group, a name piece for user text', () => {
    const type = (id: string) =>
      piecesText(rows.find((r) => r.equipmentId === id)!.type)
    expect(type('EDGE-17')).toBe('Switch')
    expect(type('PANEL-A')).toBe('Patch panel')
    expect(type('SRV-L')).toBe('Server')
    expect(type('UPS-A03')).toBe('UPS')
    // The kind, for the Type column's icon (Identity A).
    const kind = (id: string) => rows.find((r) => r.equipmentId === id)!.kind
    expect([kind('EDGE-17'), kind('PANEL-A'), kind('UPS-A03')]).toEqual([
      'switch',
      'panel',
      'rack_item',
    ])
  })

  it('counts the ports used, none for a rack item', () => {
    const row = (id: string) => rows.find((r) => r.equipmentId === id)!
    expect(row('EDGE-17').ports).toEqual({ used: 3, total: 24 })
    expect(row('EDGE-48').ports).toEqual({ used: 0, total: 48 })
    expect(row('PANEL-A').ports).toEqual({ used: 3, total: 24 })
    expect(row('UPS-A03').ports).toBeNull()
  })

  it('gives an active device its networks, none to a passive or a rack item', () => {
    const row = (id: string) => rows.find((r) => r.equipmentId === id)!
    expect(row('EDGE-17').networkIds).toEqual(['A'])
    expect(row('SRV-R').networkIds).toEqual(['B'])
    expect(row('PANEL-A').networkIds).toEqual([])
    expect(row('UPS-A03').networkIds).toEqual([])
  })

  it('the HDF of Rack SM01, and an unknown rack is empty', () => {
    const sm = rackList(indexSnapshot(physicalSnapshot()), 'rack-sm01')
    expect(sm.map((r) => [r.equipmentId, r.unit, piecesText(r.type)])).toEqual([
      ['HDF-01', 'U4–6', 'HDF'],
    ])
    expect(rackList(index, 'nowhere')).toEqual([])
  })

  it('the head counts the items', () => {
    expect(rackListHead(rows)).toBe(
      '7 items, top unit first · a row chooses its unit',
    )
    expect(rackListHead(rows.slice(0, 1))).toBe(
      '1 item, top unit first · a row chooses its unit',
    )
  })

  it('the hint under the table', () => {
    expect(rackHint(false, false)).toBe(
      'Click a unit to see it here. Double-click a unit to open its page.',
    )
    expect(rackHint(true, true)).toBe(
      'Click a free unit, or drag from the library.',
    )
    expect(rackHint(false, true)).toBe('This rack is empty.')
  })
})

describe('R6 the chosen unit’s line', () => {
  it('reads the block’s second line, the height and the unit', () => {
    const s = rackA03()
    const e = (id: string) => s.equipment.find((x) => x.id === id)!
    expect(piecesText(unitLine(e('EDGE-48'), { ports: 48 }))).toBe(
      'Switch · 48 ports · 1U · U6',
    )
    expect(piecesText(unitLine(e('UPS-A03'), {}))).toBe('UPS · 2U · U1–2')
    expect(piecesText(unitLine(e('SRV-L'), { ports: 2 }))).toBe(
      'Server · 1U · U5 left',
    )
  })
})
