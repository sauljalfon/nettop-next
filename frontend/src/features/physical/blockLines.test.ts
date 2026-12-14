import { describe, expect, it } from 'vitest'
import type { Equipment, Snapshot } from '../../shared/types'
import { piecesText } from '../../shared/textPieces'
import { blockFacts, blockLines, blockName } from './blockLines'

const at = (e: Partial<Equipment>): Equipment => ({
  id: 'x',
  name: 'X',
  kind: 'switch',
  role: 'access',
  rackId: 'r',
  unit: 10,
  height: 1,
  ...e,
})

const second = (e: Equipment, facts = {}) =>
  piecesText(blockLines(e, facts).second)

describe('blockLines (Q2): the name over its type and size', () => {
  it('a switch: "Switch · 24 ports"', () => {
    const e = at({ name: 'EDGE-17', deviceType: 'switch' })
    expect(blockLines(e, { ports: 24 })).toEqual({
      name: 'EDGE-17',
      second: [{ text: 'Switch · 24 ports' }],
    })
    expect(second(e, { ports: 1 })).toBe('Switch · 1 port')
    expect(second(at({ deviceType: 'router' }), { ports: 8 })).toBe(
      'Router · 8 ports',
    )
  })

  it('a patch panel: "Patch panel · 24"', () => {
    expect(
      second(at({ kind: 'panel', role: 'passive' }), { positions: 24 }),
    ).toBe('Patch panel · 24')
  })

  it('an HDF: "HDF · 12 rows"', () => {
    const hdf = at({ kind: 'hdf', role: 'passive', height: 3 })
    expect(second(hdf, { rows: 12 })).toBe('HDF · 12 rows')
    expect(second(hdf, { rows: 1 })).toBe('HDF · 1 row')
  })

  it('a Lancast: "Lancast · 2 converters"', () => {
    const lc = at({ kind: 'panel', role: 'passive', deviceType: 'lancast' })
    expect(second(lc, { positions: 2 })).toBe('Lancast · 2 converters')
    expect(second(lc, { positions: 1 })).toBe('Lancast · 1 converter')
  })

  it('a rack item: its type; an Other item its text as a name', () => {
    expect(
      blockLines(at({ kind: 'rack_item', role: 'none', itemType: 'ups' }), {})
        .second,
    ).toEqual([{ text: 'UPS' }])
    expect(
      blockLines(
        at({
          kind: 'rack_item',
          role: 'none',
          itemType: 'other',
          itemText: 'KVM',
        }),
        {},
      ).second,
    ).toEqual([{ text: 'Other · ' }, { name: 'KVM' }])
  })

  it('a half: the type only ("SRV-01" over "Server")', () => {
    expect(
      blockLines(at({ name: 'SRV-01', deviceType: 'server', half: 'left' }), {
        ports: 2,
      }),
    ).toEqual({ name: 'SRV-01', second: [{ text: 'Server' }] })
  })

  it('an Other device: its text is a name piece, full width with ports, a half without', () => {
    const wlc = at({
      name: 'WLC-01',
      deviceType: 'other',
      deviceText: 'Wireless controller',
    })
    expect(blockLines(wlc, { ports: 2 }).second).toEqual([
      { name: 'Wireless controller' },
      { text: ' · 2 ports' },
    ])
    expect(blockLines({ ...wlc, half: 'right' }, { ports: 2 }).second).toEqual([
      { name: 'Wireless controller' },
    ])
  })

  it('a Hebrew name stays whole and apart from its type', () => {
    const e = at({ name: 'שרת-01', deviceType: 'server', half: 'left' })
    expect(blockLines(e, {})).toEqual({
      name: 'שרת-01',
      second: [{ text: 'Server' }],
    })
  })
})

describe('blockName (Phys-3): the block’s accessible name, from pieces', () => {
  it('"EDGE-17, Switch, U10–12, Network B"', () => {
    const e = at({ name: 'EDGE-17', deviceType: 'switch', height: 3 })
    const pieces = blockName(e, {}, ['Network B'])
    expect(pieces[0]).toEqual({ name: 'EDGE-17' })
    expect(pieces).toContainEqual({ name: 'Network B' })
    expect(piecesText(pieces)).toBe('EDGE-17, Switch, U10–12, Network B')
  })

  it('a router of two networks: "…, Network A and Network B"; three with commas', () => {
    const r = at({ name: 'RTR-01', deviceType: 'router', unit: 3 })
    expect(piecesText(blockName(r, {}, ['Network A', 'Network B']))).toBe(
      'RTR-01, Router, U3, Network A and Network B',
    )
    expect(piecesText(blockName(r, {}, ['A', 'B', 'C']))).toBe(
      'RTR-01, Router, U3, A, B and C',
    )
  })

  it('a proposed block adds ", proposed"; a half names its side', () => {
    const e = at({
      name: 'SRV-01',
      deviceType: 'server',
      unit: 5,
      half: 'left',
    })
    expect(piecesText(blockName(e, { proposed: true }, ['Network A']))).toBe(
      'SRV-01, Server, U5 left, Network A, proposed',
    )
  })

  it('a passive or a rack item has no network; an Other device names its text', () => {
    expect(
      piecesText(
        blockName(
          at({
            name: 'HDF-02',
            kind: 'hdf',
            role: 'passive',
            unit: 4,
            height: 3,
          }),
          {},
          [],
        ),
      ),
    ).toBe('HDF-02, HDF, U4–6')
    expect(
      piecesText(
        blockName(
          at({
            name: 'UPS-A03',
            kind: 'rack_item',
            role: 'none',
            itemType: 'ups',
            unit: 1,
            height: 2,
          }),
          {},
          [],
        ),
      ),
    ).toBe('UPS-A03, UPS, U1–2')
    const wlc = blockName(
      at({
        name: 'WLC-01',
        deviceType: 'other',
        deviceText: 'Wireless controller',
      }),
      {},
      ['Network A'],
    )
    expect(wlc).toContainEqual({ name: 'Wireless controller' })
  })
})

describe('blockFacts: each equipment’s ports, front positions and HDF rows, once per snapshot', () => {
  it('counts a switch’s ports, a panel’s front positions and an HDF’s rows', () => {
    const s = {
      endpoints: [
        { id: 'sw:p1', equipmentId: 'sw', label: '1' },
        { id: 'sw:p2', equipmentId: 'sw', label: '2' },
        {
          id: 'pa:1f',
          equipmentId: 'pa',
          label: '1',
          position: 1,
          side: 'front',
        },
        {
          id: 'pa:1r',
          equipmentId: 'pa',
          label: '1',
          position: 1,
          side: 'rear',
        },
        {
          id: 'pa:2f',
          equipmentId: 'pa',
          label: '2',
          position: 2,
          side: 'front',
        },
      ],
      subpanels: [
        { id: 'h:1A', equipmentId: 'h', row: 1, column: 'A' },
        { id: 'h:3B', equipmentId: 'h', row: 3, column: 'B' },
      ],
    } as unknown as Pick<Snapshot, 'endpoints' | 'subpanels'>
    const facts = blockFacts(s)
    expect(facts.get('sw')).toEqual({ ports: 2, positions: 0, rows: 0 })
    expect(facts.get('pa')).toEqual({ ports: 3, positions: 2, rows: 0 })
    expect(facts.get('h')).toEqual({ ports: 0, positions: 0, rows: 3 })
  })
})

describe('one word for a standard panel', () => {
  it('"Patch panel" in both the second line and the accessible name', () => {
    const panel = at({
      name: 'PANEL-A',
      kind: 'panel',
      role: 'passive',
      unit: 11,
    })
    expect(piecesText(blockLines(panel, { positions: 24 }).second)).toBe(
      'Patch panel · 24',
    )
    expect(piecesText(blockName(panel, {}, []))).toBe(
      'PANEL-A, Patch panel, U11',
    )
    const lc = at({
      name: 'LC-01',
      kind: 'panel',
      role: 'passive',
      deviceType: 'lancast',
      unit: 7,
    })
    expect(piecesText(blockName(lc, {}, []))).toBe('LC-01, Lancast, U7')
  })
})
