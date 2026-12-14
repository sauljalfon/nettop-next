import { describe, expect, it } from 'vitest'
import { indexSnapshot } from '../map/snapshotIndex'
import { physicalSnapshot, withFullHdf } from './testFixture'
import { buildInventory } from './inventory'
import {
  asciiLine,
  installedRevisionOf,
  equipmentSheetRows,
  rackSheetRows,
  sheetFileName,
  sheetHeader,
  sheetTextLines,
} from './sheets'

const s = withFullHdf(physicalSnapshot(), 'HDF-01', 4)
const index = indexSnapshot(s)
const inv = buildInventory(s, index)

describe('PR-01 the rack sheet table', () => {
  it('lists equipment from the top unit down: unit, name, type, role, network', () => {
    const rows = rackSheetRows(inv, 'rack-core-01', s.networks)
    expect(rows).toEqual([
      {
        unit: 'U8',
        name: 'AGG-03',
        type: 'Switch',
        role: 'aggregation',
        network: 'Network A',
      },
      {
        unit: 'U4–6',
        name: 'HDF-02',
        type: 'HDF',
        role: 'passive',
        network: '',
      },
    ])
  })

  it('an empty rack has no rows', () => {
    expect(rackSheetRows(inv, 'rack-gone', s.networks)).toEqual([])
  })
})

describe('PR-02 the equipment sheet table lists cabled endpoints only', () => {
  const rows = equipmentSheetRows(index, 'HDF-01')

  it('HDF-01 has four cabled positions, eight cabled sides', () => {
    expect(rows).toHaveLength(8)
    expect([...new Set(rows.map((r) => r.label))].sort()).toEqual([
      '1A / 2',
      '2D / 4',
      '3C / 2',
      '3C / 5',
    ])
  })

  it('each row has the label, side, cable, far end and far location', () => {
    const r = rows.find((x) => x.label === '3C / 5' && x.side === 'rear')!
    expect(r).toEqual({
      label: '3C / 5',
      side: 'rear',
      cableId: 'A02',
      farEnd: 'PANEL-A · 1 rear',
      farLocation: 'Main Campus / Building A / Rack A03',
    })
    expect(
      rows.find((x) => x.label === '3C / 5' && x.side === 'front')!.cableId,
    ).toBe('A03')
  })

  it('an HDF lists its highest row first and row 1 last, then A-D, position, front before rear', () => {
    expect(rows.map((r) => `${r.label} ${r.side}`)).toEqual([
      '3C / 2 front',
      '3C / 2 rear',
      '3C / 5 front',
      '3C / 5 rear',
      '2D / 4 front',
      '2D / 4 rear',
      '1A / 2 front',
      '1A / 2 rear',
    ])
  })

  it('a switch lists its cabled ports with no side', () => {
    const edge = equipmentSheetRows(index, 'EDGE-17')
    expect(edge.map((r) => [r.label, r.cableId, r.side])).toEqual([
      ['1', 'A01', ''],
      ['2', 'A05', ''],
      ['3', 'A09', ''],
    ])
  })
})

describe('the sheet header and file names', () => {
  it('name, Site / Node / Rack, then Installed or the plan name and the date', () => {
    expect(
      sheetHeader({
        title: 'HDF-01',
        location: 'Main Campus / North Sub-main / Rack SM01',
        date: '2026-10-08',
      }),
    ).toEqual({
      title: 'HDF-01',
      lines: [
        'Main Campus / North Sub-main / Rack SM01',
        'Installed · 2026-10-08',
      ],
    })
    expect(
      sheetHeader({
        title: 'Rack SM01',
        location: 'Main Campus / North Sub-main',
        plan: 'Expansion',
        date: '2026-10-08',
      }).lines[1],
    ).toBe('Proposed: Expansion · 2026-10-08')
  })

  it('the band gains the installed revision and, for a rack, its fill line (Phys-20)', () => {
    expect(
      sheetHeader({
        title: 'Rack A03',
        location: 'Main Campus / Building A',
        date: '2026-10-08',
        revision: '7',
        fill: '12U · 5U used · 7U free · largest gap 5U (U3–7)',
      }).lines,
    ).toEqual([
      'Main Campus / Building A',
      'Installed revision 7 · 2026-10-08',
      '12U · 5U used · 7U free · largest gap 5U (U3–7)',
    ])
    expect(
      sheetHeader({
        title: 'Rack A03',
        location: 'Main Campus / Building A',
        plan: 'Expansion',
        date: '2026-10-08',
        revision: '7',
      }).lines[1],
    ).toBe('Proposed: Expansion · on installed revision 7 · 2026-10-08')
  })

  it('the installed revision of a snapshot, a plan’s included', () => {
    expect(installedRevisionOf('7')).toBe('7')
    expect(installedRevisionOf('7/plan-1@3')).toBe('7')
    expect(installedRevisionOf('')).toBeUndefined()
  })

  it('file names use safe characters only', () => {
    expect(sheetFileName('rack', 'Rack SM01')).toBe('rack-Rack-SM01.pdf')
    expect(sheetFileName('equipment', 'HDF-01')).toBe('equipment-HDF-01.pdf')
    expect(sheetFileName('equipment', 'A/B: c')).toBe('equipment-A-B-c.pdf')
  })

  it('the PDF text layer is ASCII: arrows, dots and en dashes are replaced', () => {
    expect(asciiLine('U4–6 · HDF-01 → x ↔ y')).toBe('U4-6 - HDF-01 -> x <-> y')
    expect(asciiLine('é')).toBe('?')
  })

  it('the text layer holds the header, then each table row on one line', () => {
    const lines = sheetTextLines(
      {
        title: 'HDF-01',
        lines: [
          'Main Campus / North Sub-main / Rack SM01',
          'Installed · 2026-10-08',
        ],
      },
      ['Position', 'Side'],
      [['3C / 5', 'rear']],
    )
    expect(lines).toEqual([
      'HDF-01',
      'Main Campus / North Sub-main / Rack SM01',
      'Installed - 2026-10-08',
      'Position | Side',
      '3C / 5 | rear',
    ])
  })
})

describe('RI-09 a rack item on the rack sheet', () => {
  it('reads its type, with no role and no network', () => {
    const withItem = {
      ...s,
      equipment: [
        ...s.equipment,
        {
          id: 'ri',
          name: 'KVM 1',
          kind: 'rack_item' as const,
          role: 'none',
          rackId: 'rack-core-01',
          unit: 1,
          height: 1,
          itemType: 'other' as const,
          itemText: 'KVM switch',
        },
      ],
    }
    const rows = rackSheetRows(
      buildInventory(withItem, indexSnapshot(withItem)),
      'rack-core-01',
      s.networks,
    )
    expect(rows.at(-1)).toEqual({
      unit: 'U1',
      name: 'KVM 1',
      type: 'Other · KVM switch',
      role: '',
      network: '',
    })
  })
})
