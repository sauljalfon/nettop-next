import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import { indexSnapshot } from '../map/snapshotIndex'
import { physicalSnapshot, withFullHdf } from './testFixture'
import {
  blockOnRoute,
  connectionChain,
  cellLook,
  detailModel,
  endpointAria,
  endpointTooltip,
  legendNetworks,
  faceFor,
  faceMarks,
  faceMeta,
  equipmentSubtitle,
  pageFace,
  chainVerb,
  neighbourPieces,
  equipmentFacts,
  plateTape,
  type EquipmentFact,
} from './equipmentModel'
import { hdfFace, panelFace, switchBank } from './faces'
import { routeMarks } from './inventory'
import { agg03Route } from '../map/acceptanceFixture'

const s = withFullHdf(physicalSnapshot(), 'HDF-01', 4)
const index = indexSnapshot(s)
const names = new Map(s.networks.map((n) => [n.id, n.name]))
const marks = routeMarks(index, agg03Route())

describe('F09 color follows state, never the network ID', () => {
  const face = hdfFace(index, 'HDF-01', 'rear', { marks })
  const pos = (label: string, n: number) =>
    face.blocks.find((b) => b.label === label)!.positions[n - 1]

  it('a free side stays free even though its position carries a circuit', () => {
    // 3C/5 front is cabled; but 1A/3 has no cable on either side and no circuit.
    // Build a free side whose bridge side is cabled: 3C/5 rear is cabled, so use
    // the front of 1A/2 after removing its front cable.
    const cut = indexSnapshot({
      ...s,
      links: s.links.filter((l) => l.id !== 'A07'),
    })
    const cell = hdfFace(cut, 'HDF-01', 'front').blocks.find(
      (b) => b.label === '1A',
    )!.positions[1]
    expect(cell.cabled).toBe(false)
    expect(cell.networkId).toBe('A') // the circuit still reaches it through the bridge
    expect(cellLook(cell)).toEqual({ fill: 'free', selected: false })
  })

  it('a cabled side is filled; the route wins; selection is a separate ring', () => {
    expect(cellLook(pos('1A', 2))).toEqual({ fill: 'cabled', selected: false })
    expect(cellLook(pos('3C', 5))).toEqual({ fill: 'route', selected: false })
    const selected = hdfFace(index, 'HDF-01', 'rear', {
      marks,
      selectedEndpointId: 'HDF-01:3C/5:r',
    })
    expect(
      cellLook(selected.blocks.find((b) => b.label === '3C')!.positions[4]),
    ).toEqual({ fill: 'route', selected: true })
    expect(cellLook(pos('1A', 1))).toEqual({ fill: 'free', selected: false })
  })

  it('a position the equipment has no endpoint for is free', () => {
    const bare = hdfFace(indexSnapshot(physicalSnapshot()), 'HDF-02', 'front')
    expect(cellLook(bare.blocks[1].positions[0])).toEqual({
      fill: 'free',
      selected: false,
    })
  })

  it('a block holding a route position is on the route', () => {
    expect(blockOnRoute(face.blocks.find((b) => b.label === '3C')!)).toBe(true)
    expect(blockOnRoute(face.blocks.find((b) => b.label === '1A')!)).toBe(false)
  })
})

describe('F10 every endpoint has a spoken name', () => {
  const hdf = { name: 'HDF-01', kind: 'hdf' as const, side: 'rear' as const }

  it('HDF positions: label, side, state, network and route', () => {
    const face = hdfFace(index, 'HDF-01', 'rear', { marks })
    const cell = face.blocks.find((b) => b.label === '3C')!.positions[4]
    expect(endpointAria(hdf, cell, names.get('A'))).toBe(
      'HDF-01 3C / 5 rear, cabled, Network A, on selected route',
    )
    const free = face.blocks.find((b) => b.label === '1A')!.positions[0]
    expect(endpointAria(hdf, free, undefined)).toBe('HDF-01 1A / 1 rear, free')
    const other = face.blocks.find((b) => b.label === '3C')!.positions[1]
    expect(endpointAria(hdf, other, names.get('B'))).toBe(
      'HDF-01 3C / 2 rear, cabled, Network B',
    )
  })

  it('says selected last', () => {
    const face = hdfFace(index, 'HDF-01', 'rear', {
      marks,
      selectedEndpointId: 'HDF-01:3C/5:r',
    })
    const cell = face.blocks.find((b) => b.label === '3C')!.positions[4]
    expect(endpointAria(hdf, cell, 'Network A')).toBe(
      'HDF-01 3C / 5 rear, cabled, Network A, on selected route, selected',
    )
  })

  it('switch ports and panel positions', () => {
    const port = switchBank(index, 'EDGE-17').rows[0][0]
    expect(
      endpointAria({ name: 'EDGE-17', kind: 'switch' }, port, 'Network A'),
    ).toBe('EDGE-17 port 1, cabled, Network A')
    const pos = panelFace(index, 'PANEL-A', 'front').positions[0]
    expect(
      endpointAria(
        { name: 'PANEL-A', kind: 'panel', side: 'front' },
        pos,
        'Network A',
      ),
    ).toBe('PANEL-A 1 front, cabled, Network A')
  })
})

describe('the face header says what the equipment is', () => {
  const eq = (id: string) => s.equipment.find((e) => e.id === id)!

  it('HDF', () => {
    expect(
      piecesText(
        faceMeta(eq('HDF-01'), {
          rows: 4,
          side: 'rear',
          location: [{ text: 'Main Campus / North Sub-main / Rack SM01' }],
          networks: s.networks,
        }),
      ),
    ).toBe(
      'HDF · 4 rows × A–D · 96 positions · 3U · showing rear · Main Campus / North Sub-main / Rack SM01',
    )
  })

  it('keeps the network name as its own piece', () => {
    const hebrew = [{ ...s.networks[0], name: 'אולם-מזרחי 3' }]
    const e = { ...eq('EDGE-17'), networkId: hebrew[0].id }
    expect(faceMeta(e, { count: 24, networks: hebrew })).toEqual([
      { text: 'Switch · 24 ports · 1U · access · ' },
      { name: 'אולם-מזרחי 3' },
    ])
  })

  it('AD-03 leads with the type of a server, a router and an Other device', () => {
    const base = { ...eq('EDGE-17'), networkId: undefined }
    const server = { ...base, deviceType: 'server' as const, role: 'none' }
    expect(faceMeta(server, { count: 4, networks: [] })).toEqual([
      { text: 'Server · 4 ports · 1U' },
    ])
    const other = {
      ...base,
      deviceType: 'other' as const,
      deviceText: 'Camera',
      role: 'none',
    }
    expect(faceMeta(other, { count: 2, networks: [] })).toEqual([
      { name: 'Camera' },
      { text: ' · 2 ports · 1U' },
    ])
    expect(
      faceMeta({ ...base, deviceType: 'router' as const }, { networks: [] }),
    ).toEqual([{ text: 'Router · 0 ports · 1U' }])
  })

  it('AD-03 names every network of a router, each as its own piece', () => {
    const router = { ...eq('EDGE-17'), deviceType: 'router' as const }
    const nets = [
      { id: 'A', name: 'Network A', color: '#111' },
      { id: 'B', name: 'Network B', color: '#222' },
    ]
    expect(
      faceMeta(router, { count: 4, networks: nets, networkIds: ['B', 'A'] }),
    ).toEqual([
      { text: 'Router · 4 ports · 1U · ' },
      { name: 'Network B' },
      { text: ', ' },
      { name: 'Network A' },
    ])
  })

  it('panel and switch', () => {
    expect(
      piecesText(
        faceMeta(eq('PANEL-A'), {
          count: 24,
          side: 'front',
          location: [{ text: 'Main Campus / Building A / Rack A03' }],
          networks: s.networks,
        }),
      ),
    ).toBe(
      'Panel · 24 positions · 1U · showing front · Main Campus / Building A / Rack A03',
    )
    expect(
      piecesText(
        faceMeta(eq('EDGE-17'), {
          count: 24,
          location: [{ text: 'Main Campus / Building A / Rack A03' }],
          networks: s.networks,
        }),
      ),
    ).toBe(
      'Switch · 24 ports · 1U · access · Network A · Main Campus / Building A / Rack A03',
    )
  })
})

describe('F06 / F07 the endpoint detail', () => {
  it('HDF-01 3C/5 rear: its cable, its far end and location, and the same position’s front', () => {
    const d = detailModel(index, s.networks, 'HDF-01:3C/5:r')!
    expect(d).toMatchObject({
      equipmentName: 'HDF-01',
      title: 'HDF-01 3C/5 rear',
      side: 'rear',
      networkName: 'Network A',
      fiberPair: '9,10',
    })
    expect(d.external).toMatchObject({
      linkId: 'A02',
      farEndpointId: 'PANEL-A:1:r',
      farTitle: 'PANEL-A · 1 rear',
      farEquipmentName: 'PANEL-A',
      farLocation: 'Main Campus / Building A / Rack A03',
    })
    expect(d.internal).toMatchObject({
      endpointId: 'HDF-01:3C/5:f',
      side: 'front',
      action: 'Switch to front',
      linkId: 'A03',
      farTitle: 'HDF-02 · 2B/3 front',
    })
  })

  it('HDF-02 2B/3 front: A03, and the rear goes to AGG-03 port 1', () => {
    const front = detailModel(index, s.networks, 'HDF-02:2B/3:f')!
    expect(front.external).toMatchObject({
      linkId: 'A03',
      farEndpointId: 'HDF-01:3C/5:f',
    })
    expect(front.internal).toMatchObject({
      action: 'Switch to rear',
      linkId: 'A04',
      farTitle: 'AGG-03 · 1',
    })
  })

  it('a switch port has no internal peer and no fiber pair', () => {
    const d = detailModel(index, s.networks, 'EDGE-17:p1')!
    expect(d.internal).toBeUndefined()
    expect(d.fiberPair).toBeUndefined()
    expect(d.external).toMatchObject({
      linkId: 'A01',
      farEquipmentName: 'PANEL-A',
    })
  })

  it('a free position still names its other side; a free side has no external cable', () => {
    const d = detailModel(index, s.networks, 'PANEL-A:10:f')!
    expect(d.external).toBeUndefined()
    expect(d.internal).toMatchObject({
      endpointId: 'PANEL-A:10:r',
      linkId: undefined,
    })
  })

  it('an unknown endpoint has none', () => {
    expect(detailModel(index, s.networks, 'nope')).toBeUndefined()
  })
})

describe('PHY-08 the face and its marks for each kind of equipment', () => {
  const eq = (id: string) => s.equipment.find((e) => e.id === id)!

  it('an HDF face lists blocks row-major and counts its positions', () => {
    const face = faceFor(index, eq('HDF-01'), 'rear', {})
    expect(face.kind).toBe('hdf')
    expect(faceMarks(face)).toEqual({
      kind: 'hdf',
      blocks: '1A 1B 1C 1D 2A 2B 2C 2D 3A 3B 3C 3D 4A 4B 4C 4D',
      positions: 96,
    })
  })

  it('a switch bank and a panel face count ports and positions', () => {
    expect(faceMarks(faceFor(index, eq('EDGE-17'), undefined, {}))).toEqual({
      kind: 'switch',
      blocks: '',
      positions: 24,
    })
    expect(faceMarks(faceFor(index, eq('PANEL-A'), 'front', {}))).toEqual({
      kind: 'panel',
      blocks: '',
      positions: 24,
    })
  })

  it('passes the route and selection through to the cells', () => {
    const face = faceFor(index, eq('HDF-01'), 'rear', {
      marks,
      selectedEndpointId: 'HDF-01:3C/5:r',
    })
    if (face.kind !== 'hdf') throw new Error('expected an HDF face')
    const cell = face.face.blocks.find((b) => b.label === '3C')!.positions[4]
    expect(cell).toMatchObject({ onRoute: true, selected: true })
  })
})

describe('PB-02 the legend names the networks present on the face', () => {
  it('HDF-01’s rear face has Network A and Network B, in network order', () => {
    const face = faceFor(
      index,
      s.equipment.find((e) => e.id === 'HDF-01')!,
      'rear',
      {},
    )
    expect(legendNetworks(face, s.networks)).toEqual(['A', 'B'])
  })

  it('EDGE-17’s ports are Network A only; a free port adds nothing', () => {
    const face = faceFor(
      index,
      s.equipment.find((e) => e.id === 'EDGE-17')!,
      undefined,
      {},
    )
    expect(legendNetworks(face, s.networks)).toEqual(['A'])
  })

  it('a face with no cabled endpoint has no network swatch', () => {
    const face = faceFor(
      index,
      s.equipment.find((e) => e.id === 'AGG-15')!,
      undefined,
      {},
    )
    expect(legendNetworks(face, s.networks)).toEqual([])
  })

  it('lists networks in the snapshot order, not the order cells appear', () => {
    const face = faceFor(
      index,
      s.equipment.find((e) => e.id === 'HDF-01')!,
      'rear',
      {},
    )
    expect(legendNetworks(face, [...s.networks].reverse())).toEqual(['B', 'A'])
  })
})

describe('PB-01 the tooltip says the port, its cable and the far end', () => {
  const eq = (id: string) => s.equipment.find((e) => e.id === id)!
  const cell = (id: string, n: number) => {
    const face = faceFor(index, eq(id), 'front', {})
    if (face.kind !== 'switch') throw new Error('switch expected')
    return face.rows.flat()[n - 1]
  }

  it('port 3 · cable-a09 → PANEL-A 3 front', () => {
    expect(
      endpointTooltip(index, eq('EDGE-17'), cell('EDGE-17', 3), 3, undefined),
    ).toBe('port 3 · A09 → PANEL-A 3 front')
  })

  it('a free port says so', () => {
    expect(
      endpointTooltip(index, eq('EDGE-17'), cell('EDGE-17', 4), 4, undefined),
    ).toBe('port 4 · free')
  })

  it('a position names its side and its far end', () => {
    const face = faceFor(index, eq('HDF-01'), 'rear', {})
    if (face.kind !== 'hdf') throw new Error('hdf expected')
    const p = face.face.blocks.find((b) => b.label === '3C')!.positions[4]
    expect(endpointTooltip(index, eq('HDF-01'), p, undefined, 'rear')).toBe(
      '3C / 5 rear · A02 → PANEL-A 1 rear · fiber pair 9,10',
    )
  })
})

describe('PD-01 the connection drawn top to bottom, for a position', () => {
  const texts = (items: ReturnType<typeof connectionChain>) =>
    items.map((i) => (i.kind === 'box' ? i.title : i.label))

  it('HDF-01 3C/5 rear: far end, cable, this side, bridge, the other side, cable, its far end', () => {
    const items = connectionChain(index, s.networks, 'HDF-01:3C/5:r')
    expect(texts(items)).toEqual([
      'PANEL-A · 1 rear',
      'A02',
      '3C / 5 rear',
      'bridge',
      '3C / 5 front',
      'A03',
      'HDF-02 · 2B/3 front',
    ])
    expect(items.map((i) => (i.kind === 'box' ? i.role : i.link))).toEqual([
      'far',
      'cable',
      'self',
      'bridge',
      'other',
      'cable',
      'otherFar',
    ])
  })

  it('each box says where it goes: Go to peer, nowhere, Switch side, Go there', () => {
    const boxes = connectionChain(index, s.networks, 'HDF-01:3C/5:r').flatMap(
      (i) => (i.kind === 'box' ? [i] : []),
    )
    expect(boxes.map((b) => [b.role, b.endpointId, b.action])).toEqual([
      ['far', 'PANEL-A:1:r', 'go'],
      ['self', 'HDF-01:3C/5:r', undefined],
      ['other', 'HDF-01:3C/5:f', 'switch'],
      ['otherFar', 'HDF-02:2B/3:f', 'go'],
    ])
  })

  it('the far ends carry their Site / Node / Rack', () => {
    const [far] = connectionChain(index, s.networks, 'HDF-01:3C/5:r')
    expect(far).toMatchObject({ sub: 'Main Campus / Building A / Rack A03' })
  })

  it('R5 Go to peer says the name and the port apart', () => {
    const [far] = connectionChain(index, s.networks, 'HDF-01:3C/5:r')
    expect(far).toMatchObject({ name: 'PANEL-A', port: '1 rear' })
  })

  it('route hops along the chain are marked, and nothing else', () => {
    const items = connectionChain(index, s.networks, 'HDF-01:3C/5:r', marks)
    expect(items.every((i) => i.onRoute)).toBe(true)
    const other = connectionChain(index, s.networks, 'HDF-01:1A/2:r', marks)
    expect(other.some((i) => i.onRoute)).toBe(false)
  })

  it('a side that is not on the route, in a position that is, is not marked', () => {
    // Cut the route's data to the rear side only.
    const rearOnly = routeMarks(index, {
      start: 'EDGE-17:p1',
      end: 'HDF-01:3C/5:r',
      hops: agg03Route().hops.slice(0, 3),
    })
    const items = connectionChain(index, s.networks, 'HDF-01:3C/5:r', rearOnly)
    expect(
      items
        .filter((i) => i.onRoute)
        .map((i) => (i.kind === 'box' ? i.title : i.label)),
    ).toEqual(['PANEL-A · 1 rear', 'A02', '3C / 5 rear'])
  })
})

describe('PD-02 a port, and a side with no cable', () => {
  const texts = (items: ReturnType<typeof connectionChain>) =>
    items.map((i) => (i.kind === 'box' ? i.title : i.label))

  it('a switch port is port → cable → far end only', () => {
    expect(texts(connectionChain(index, s.networks, 'EDGE-17:p1'))).toEqual([
      'PANEL-A · 1 front',
      'A01',
      '1',
    ])
  })

  it('a free port is a "no cable" box above the port', () => {
    const items = connectionChain(index, s.networks, 'EDGE-17:p4')
    expect(texts(items)).toEqual(['no cable', '4'])
    expect(items[0]).toMatchObject({ kind: 'box', role: 'none' })
  })

  it('a free position: no cable, this side, bridge, the other side, no cable', () => {
    const items = connectionChain(index, s.networks, 'PANEL-A:10:f')
    expect(texts(items)).toEqual([
      'no cable',
      '10 front',
      'bridge',
      '10 rear',
      'no cable',
    ])
    expect(items.map((i) => (i.kind === 'box' ? i.role : i.link))).toEqual([
      'none',
      'self',
      'bridge',
      'other',
      'none',
    ])
  })

  it('a position cabled only on the far side shows the cable after the bridge', () => {
    const cut = indexSnapshot({
      ...s,
      links: s.links.filter((l) => l.id !== 'A03'),
    })
    expect(texts(connectionChain(cut, s.networks, 'HDF-01:3C/5:r'))).toEqual([
      'PANEL-A · 1 rear',
      'A02',
      '3C / 5 rear',
      'bridge',
      '3C / 5 front',
      'no cable',
    ])
  })

  it('an unknown endpoint has no chain', () => {
    expect(connectionChain(index, s.networks, 'nope')).toEqual([])
  })
})

describe('RI-09 a rack item has a subtitle and no face', () => {
  const base = s.equipment[0]
  const item = (over: object) =>
    ({
      ...base,
      kind: 'rack_item',
      role: 'none',
      networkId: undefined,
      height: 1,
      ...over,
    }) as typeof base

  it('says the type and the height for each type', () => {
    expect(equipmentSubtitle(item({ itemType: 'ups', height: 2 }))).toEqual([
      { text: 'UPS · 2U' },
    ])
    for (const [itemType, label] of [
      ['pdu', 'PDU'],
      ['shelf', 'Shelf'],
      ['cable-manager', 'Cable manager'],
    ] as const)
      expect(equipmentSubtitle(item({ itemType }))).toEqual([
        { text: `${label} · 1U` },
      ])
    expect(
      equipmentSubtitle(item({ itemType: 'other', itemText: 'KVM switch' })),
    ).toEqual([{ text: 'Other · ' }, { name: 'KVM switch' }, { text: ' · 1U' }])
  })

  it('never builds a face for a rack item, and still does for the others', () => {
    expect(
      pageFace(index, item({ itemType: 'ups' }), undefined, {}),
    ).toBeUndefined()
    expect(
      pageFace(
        index,
        s.equipment.find((e) => e.kind === 'switch')!,
        undefined,
        {},
      )?.kind,
    ).toBe('switch')
    expect(
      pageFace(
        index,
        s.equipment.find((e) => e.kind === 'hdf')!,
        'front',
        {},
      )?.kind,
    ).toBe('hdf')
  })
})

describe('Phys-12 the two ways to move say their verb', () => {
  const box = (
    over: Partial<
      Extract<ReturnType<typeof connectionChain>[number], { kind: 'box' }>
    >,
  ) => ({
    kind: 'box' as const,
    role: 'far' as const,
    title: 'HDF-02 · 2B / 3 front',
    action: 'go' as const,
    onRoute: false,
    ...over,
  })
  it('the far end is Go to peer', () => {
    expect(chainVerb(box({}))).toBe('Go to peer')
  })
  it('the other side is Switch to that side, by its name', () => {
    expect(
      chainVerb(box({ role: 'other', action: 'switch', side: 'rear' })),
    ).toBe('Switch to rear')
    expect(
      chainVerb(
        box({
          role: 'other',
          action: 'switch',
          side: 'rear',
          sideName: 'rear · fiber',
        }),
      ),
    ).toBe('Switch to rear · fiber')
  })
})

describe('Phys-13 ‹ › are named with the neighbour', () => {
  it('the name stays its own piece', () => {
    expect(neighbourPieces('previous', 'EDGE-16')).toEqual([
      { text: 'Previous in this rack: ' },
      { name: 'EDGE-16' },
    ])
    expect(piecesText(neighbourPieces('next', 'EDGE-18'))).toBe(
      'Next in this rack: EDGE-18',
    )
  })
})

describe('R5 the equipment page head is a facts strip', () => {
  const eq = (id: string) => s.equipment.find((e) => e.id === id)!
  const text = (f: EquipmentFact) => ('value' in f ? piecesText(f.value) : '')
  const freeOf = (cells: { cabled: boolean; onRoute: boolean }[]) =>
    String(cells.filter((c) => !c.cabled && !c.onRoute).length)

  it('a switch: ports, free, height, role and its network, in that order', () => {
    const face = faceFor(index, eq('EDGE-17'), undefined, {})
    const cells = face.kind === 'switch' ? face.rows.flat() : []
    const facts = equipmentFacts(eq('EDGE-17'), face, {
      networks: s.networks,
      networkIds: ['A'],
    })
    expect(facts.map((f) => f.label)).toEqual([
      'ports',
      'free',
      'height',
      'role',
      'network',
    ])
    expect(text(facts[0])).toBe(String(cells.length))
    expect(text(facts[1])).toBe(freeOf(cells))
    expect(text(facts[2])).toBe('1U')
    expect(text(facts[3])).toBe('Access')
    expect(facts[4]).toEqual({
      label: 'network',
      networks: [{ id: 'A', name: 'Network A' }],
    })
  })

  it('a router on two networks: no role, both networks with their dots', () => {
    const router = { ...eq('EDGE-17'), deviceType: 'router' as const }
    const face = faceFor(index, router, undefined, {})
    const facts = equipmentFacts(router, face, {
      networks: [
        { id: 'A', name: 'Network A', color: '#111111' },
        { id: 'B', name: 'רשת ב', color: '#222222' },
      ],
      networkIds: ['B', 'A'],
    })
    expect(facts.map((f) => f.label)).toEqual([
      'ports',
      'free',
      'height',
      'networks',
    ])
    expect(facts[3]).toEqual({
      label: 'networks',
      networks: [
        { id: 'B', name: 'רשת ב' },
        { id: 'A', name: 'Network A' },
      ],
    })
  })

  it('a panel: positions and the free ones of the side shown; no role, no network', () => {
    const face = faceFor(index, eq('PANEL-A'), 'rear', {})
    const cells = face.kind === 'panel' ? face.face.positions : []
    const facts = equipmentFacts(eq('PANEL-A'), face, {
      side: 'rear',
      networks: s.networks,
    })
    expect(facts.map((f) => f.label)).toEqual([
      'positions',
      'free on the rear',
      'height',
    ])
    expect(text(facts[0])).toBe(String(cells.length))
    expect(text(facts[1])).toBe(freeOf(cells))
  })

  it('an HDF: positions, free on the side, rows and height', () => {
    const face = faceFor(index, eq('HDF-01'), 'front', {})
    const facts = equipmentFacts(eq('HDF-01'), face, {
      side: 'front',
      networks: s.networks,
    })
    expect(facts.map((f) => f.label)).toEqual([
      'positions',
      'free on the front',
      'rows',
      'height',
    ])
    expect(text(facts[0])).toBe('96')
    expect(text(facts[2])).toBe('4')
    expect(text(facts[3])).toBe('3U')
  })

  it('a server: no role, and no network fact when it has none', () => {
    const server = {
      ...eq('EDGE-17'),
      deviceType: 'server' as const,
      role: 'none',
      networkId: undefined,
    }
    const face = faceFor(index, server, undefined, {})
    expect(
      equipmentFacts(server, face, {
        networks: s.networks,
        networkIds: [],
      }).map((f) => f.label),
    ).toEqual(['ports', 'free', 'height'])
  })

  it('a rack item: its height only', () => {
    const ups = {
      ...eq('EDGE-17'),
      kind: 'rack_item' as const,
      itemType: 'ups' as const,
      height: 2,
    }
    expect(equipmentFacts(ups, undefined, { networks: s.networks })).toEqual([
      { label: 'height', value: [{ text: '2U' }] },
    ])
  })
})

describe("R5 the face's label strip on its own page says the model, not the name", () => {
  const base = s.equipment.find((e) => e.id === 'EDGE-17')!
  it('the model, a name piece of its own, and the port count', () => {
    expect(plateTape({ ...base, model: 'S-48' }, 48)).toEqual([
      { name: 'S-48' },
      { text: ' · 48 ports' },
    ])
    // A Hebrew-shaped model stays its own piece: the count is never inside it.
    expect(plateTape({ ...base, model: ' מתג-ראשי 48 ' }, 48)).toEqual([
      { name: 'מתג-ראשי 48' },
      { text: ' · 48 ports' },
    ])
  })
  it('with no model the type and the count', () => {
    const t = (e: Parameters<typeof plateTape>[0], n: number) =>
      piecesText(plateTape(e, n))
    expect(plateTape({ ...base, model: undefined }, 48)).toEqual([
      { text: 'Switch · 48 ports' },
    ])
    expect(t({ ...base, model: '  ' }, 1)).toBe('Switch · 1 port')
    const panel = s.equipment.find((e) => e.id === 'PANEL-A')!
    expect(t(panel, 24)).toBe('Panel · 24 positions')
    expect(t({ ...panel, deviceType: 'lancast' }, 1)).toBe(
      'Lancast · 1 converter',
    )
    const hdf = s.equipment.find((e) => e.id === 'HDF-01')!
    expect(t(hdf, 96)).toBe('HDF · 96 positions')
    // An Other device's "what it is" is user text: a name piece too.
    expect(
      plateTape(
        { ...base, model: undefined, deviceType: 'other', deviceText: 'מצלמה' },
        2,
      ),
    ).toEqual([{ name: 'מצלמה' }, { text: ' · 2 ports' }])
  })
})
