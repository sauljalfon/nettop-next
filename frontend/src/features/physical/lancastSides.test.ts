import { describe, expect, it } from 'vitest'
import { buildRows } from '../inventory/rows'
import { indexSnapshot } from '../map/snapshotIndex'
import { readableEndpoint } from '../pathfinding/hops'
import { connectionChain, detailModel } from './equipmentModel'
import { equipmentSheetRows } from './sheets'
import { physicalSnapshot, withLancast } from './testFixture'

const s = withLancast(physicalSnapshot())
const index = indexSnapshot(s)

describe('a Lancast’s sides are named by their medium wherever a side is shown', () => {
  it('in a readable endpoint (Find, the sheet’s far end)', () => {
    expect(readableEndpoint(index, 'LC-01:1:f')).toBe(
      'LC-01 · 1 front · copper',
    )
    expect(readableEndpoint(index, 'LC-01:1:r')).toBe('LC-01 · 1 rear · fiber')
    // A plain panel keeps its words.
    expect(readableEndpoint(index, 'PANEL-A:1:f')).toBe('PANEL-A · 1 front')
  })

  it('in the port detail and its Switch to action', () => {
    const d = detailModel(index, s.networks, 'LC-01:1:f')!
    expect(d.sideName).toBe('front · copper')
    expect(d.internal?.action).toBe('Switch to rear · fiber')
    const plain = detailModel(index, s.networks, 'PANEL-A:1:f')!
    expect(plain.sideName).toBe('front')
    expect(plain.internal?.action).toBe('Switch to rear')
  })

  it('in the connection chain’s other-side box', () => {
    const chain = connectionChain(index, s.networks, 'LC-01:1:f')
    const other = chain.find((c) => c.kind === 'box' && c.role === 'other')
    expect(other).toMatchObject({ sideName: 'rear · fiber' })
  })

  it('in the equipment sheet’s Side', () => {
    const rows = equipmentSheetRows(index, 'LC-01')
    expect(rows.map((r) => r.side)).toEqual(['Front · copper', 'Rear · fiber'])
    expect(equipmentSheetRows(index, 'PANEL-A')[0].side).toBe('front')
  })

  it('in the Ports list’s Side (and so the CSV)', () => {
    const rows = buildRows(
      s,
      index,
      new Set(s.equipment.map((e) => e.id)),
      new Set(s.links.map((l) => l.id)),
    )
    const side = (id: string) =>
      rows.ports.find((r) => r.key === id)?.values.side
    expect(side('LC-01:1:f')).toBe('Front · copper')
    expect(side('LC-01:1:r')).toBe('Rear · fiber')
    expect(side('PANEL-A:1:f')).toBe('Front')
  })
})
