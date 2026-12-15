import { describe, expect, it } from 'vitest'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { rangePairs } from '../planning/range'
import type { Snapshot } from '../../shared/types'
import {
  chooseNode,
  chooseSite,
  eligibleIn,
  farDefault,
  farSide,
  findRack,
  follow,
  freeCount,
  jackLabel,
  locationTree,
  nextFree,
  enterConnects,
  labelSpan,
  pairChips,
  pairMarks,
  pairsWaitingText,
  startPlace,
  type SiteBranch,
} from './patching'

const s = acceptanceSnapshot()
const index = indexSnapshot(s)
const none = new Map<string, 'front' | 'rear'>()

describe('PT-01 the location tree for the far-end dropdowns', () => {
  it('lists sites, nodes, racks and equipment by name, numbers in order', () => {
    const tree = locationTree(s)
    expect(tree.map((x) => x.name)).toEqual(['DR Site', 'Main Campus'])
    const main = tree[1]
    expect(main.nodes.map((n) => n.name)).toEqual([
      'Building A',
      'Main Distribution',
      'North Sub-main',
    ])
    expect(main.nodes[0].racks[0].equipment.map((e) => e.name)).toEqual([
      'EDGE-17',
      'PANEL-A',
    ])
    expect(
      main.nodes[1].racks.map((r) => [r.name, r.equipment.length]),
    ).toEqual([
      ['Rack Core 01', 2],
      ['Rack Core 02', 2],
      ['Rack Core 03', 1],
    ])
  })

  it('counts the free endpoints of an equipment', () => {
    expect(freeCount(index, 'EDGE-17')).toBe(21)
    expect(freeCount(index, 'PANEL-A')).toBe(48 - 6)
  })
})

describe('PT-02 the far end the screen starts on', () => {
  it('starts on passive equipment in the near end node, on the front for a switch', () => {
    expect(farDefault(s, index, 'EDGE-17:p5', [], none)).toEqual({
      equipmentId: 'PANEL-A',
      side: 'front',
    })
  })

  it('starts on the last far target of the session, never the near equipment', () => {
    const recent = [
      { equipmentId: 'EDGE-17', side: undefined },
      { equipmentId: 'HDF-01', side: 'rear' as const },
    ]
    expect(farDefault(s, index, 'EDGE-17:p5', recent, none)).toEqual({
      equipmentId: 'HDF-01',
      side: 'rear',
    })
  })

  it('falls back to other equipment when the near end is alone in its node', () => {
    const far = farDefault(s, index, 'AGG-12:p2', [], none)
    expect(far?.equipmentId).toBeDefined()
    expect(far?.equipmentId).not.toBe('AGG-12')
  })

  it('a rear jack starts a passive far end on its rear', () => {
    expect(farSide(index, 'PANEL-A:4:r', 'HDF-01', none)).toBe('rear')
    expect(farSide(index, 'PANEL-A:4:f', 'HDF-01', none)).toBe('front')
  })

  it('from a switch, a panel starts on the side last used for it, else the front', () => {
    expect(farSide(index, 'EDGE-17:p5', 'HDF-01', none)).toBe('front')
    expect(
      farSide(index, 'EDGE-17:p5', 'HDF-01', new Map([['HDF-01', 'rear']])),
    ).toBe('rear')
  })

  it('a switch has no side', () => {
    expect(farSide(index, 'PANEL-A:4:r', 'AGG-03', none)).toBeUndefined()
  })
})

describe('PT-03 the next free jack after a cable', () => {
  const taken = (extra: string[] = []) => {
    const all = new Set([...index.cabled, ...extra])
    return (id: string) => all.has(id)
  }

  it('skips cabled ports, in port order', () => {
    expect(nextFree(s, 'EDGE-17', undefined, taken())).toBe('EDGE-17:p4')
    expect(nextFree(s, 'EDGE-17', undefined, taken(), 'EDGE-17:p4')).toBe(
      'EDGE-17:p5',
    )
  })

  it('treats endpoints cabled moments ago as taken', () => {
    expect(nextFree(s, 'EDGE-17', undefined, taken(['EDGE-17:p4']))).toBe(
      'EDGE-17:p5',
    )
  })

  it('stays on one side of a panel', () => {
    expect(nextFree(s, 'PANEL-A', 'rear', taken())).toBe('PANEL-A:4:r')
  })

  it('is undefined past the last free jack', () => {
    expect(
      nextFree(s, 'EDGE-17', undefined, taken(), 'EDGE-17:p24'),
    ).toBeUndefined()
  })
})

describe('PT-04 pair marks on both faceplates', () => {
  it('numbers each pair and carries the reason a pair is blocked', () => {
    const pairs = rangePairs(s, index, 'EDGE-17:p4', 'PANEL-A:2:f', 3)
    const marks = pairMarks(pairs)
    expect(marks.near.get('EDGE-17:p4')).toEqual({
      n: 1,
      problem: 'PANEL-A · 2 front is already cabled (A05)',
    })
    expect(marks.far.get('PANEL-A:4:f')).toEqual({ n: 3, problem: undefined })
    expect(marks.near.size).toBe(3)
  })
})

const RACK = { level: 'rack' } as const
const EQUIPMENT = { level: 'equipment' } as const
const tree = locationTree(s)

describe('P2-1 the rack picker: where it starts and how it moves', () => {
  it('carries each rack’s height for the "Rack A03 · 12U" option', () => {
    expect(tree[1].nodes[0].racks[0]).toMatchObject({
      id: 'rack-a03',
      units: 12,
    })
  })

  it('starts at the rack it is given', () => {
    expect(startPlace(tree, 'rack-core-02', RACK)).toEqual({
      siteId: 'site-main',
      nodeId: 'node-core',
      rackId: 'rack-core-02',
    })
  })

  it('with no rack, or one that no longer exists, starts at the first site and node with no rack chosen', () => {
    const first = { siteId: 'site-dr', nodeId: 'node-dr1', rackId: '' }
    expect(startPlace(tree, undefined, RACK)).toEqual(first)
    expect(startPlace(tree, 'rack-gone', RACK)).toEqual(first)
  })

  it('a site change selects its first node and that node’s first rack, empty or not', () => {
    expect(chooseSite(tree, 'site-main', RACK)).toEqual({
      siteId: 'site-main',
      nodeId: 'node-a',
      rackId: 'rack-a03',
    })
  })

  it('a node change selects its first rack', () => {
    expect(chooseNode(tree, 'site-main', 'node-core', RACK)).toEqual({
      siteId: 'site-main',
      nodeId: 'node-core',
      rackId: 'rack-core-01',
    })
  })

  it('a node with no racks leaves the rack empty', () => {
    const bare: SiteBranch[] = [
      {
        id: 's',
        name: 'Site',
        nodes: [
          { id: 'n1', name: 'Hall 1', racks: [] },
          {
            id: 'n2',
            name: 'Hall 2',
            racks: [{ id: 'r', name: 'R1', units: 42, equipment: [] }],
          },
        ],
      },
    ]
    expect(chooseNode(bare, 's', 'n1', RACK)).toEqual({
      siteId: 's',
      nodeId: 'n1',
      rackId: '',
    })
    // A site change prefers a node that has a rack.
    expect(chooseSite(bare, 's', RACK)).toEqual({
      siteId: 's',
      nodeId: 'n2',
      rackId: 'r',
    })
  })

  it('never offers the excluded rack (Copy rack layout’s own target)', () => {
    const own = { level: 'rack', exclude: 'rack-a03' } as const
    expect(chooseNode(tree, 'site-main', 'node-a', own)).toEqual({
      siteId: 'site-main',
      nodeId: 'node-a',
      rackId: '',
    })
    expect(chooseSite(tree, 'site-main', own).rackId).not.toBe('rack-a03')
  })

  it('an empty database gives an empty place and does not throw', () => {
    expect(startPlace([], undefined, RACK)).toEqual({
      siteId: '',
      nodeId: '',
      rackId: '',
    })
    expect(chooseSite([], 'x', RACK)).toEqual({
      siteId: '',
      nodeId: '',
      rackId: '',
    })
  })

  it('keeps the shown place when the value it reports comes back (a refetch, its own "")', () => {
    const chosen = chooseNode(tree, 'site-main', 'node-core', RACK)
    expect(follow(tree, chosen, 'rack-core-01', RACK)).toBe(chosen)
    const bare = { ...chosen, rackId: '' }
    expect(follow(tree, bare, '', RACK)).toBe(bare)
  })

  it('moves to a value set from elsewhere', () => {
    const chosen = startPlace(tree, 'rack-a03', RACK)
    expect(follow(tree, chosen, 'rack-dr02', RACK)).toEqual({
      siteId: 'site-dr',
      nodeId: 'node-dr2',
      rackId: 'rack-dr02',
    })
  })
  describe('with no rack, it starts where the user is (near)', () => {
    const first = { siteId: 'site-dr', nodeId: 'node-dr1', rackId: '' }

    it('starts in the near node with no rack chosen', () => {
      expect(
        startPlace(tree, undefined, RACK, { nodeId: 'node-core' }),
      ).toEqual({ siteId: 'site-main', nodeId: 'node-core', rackId: '' })
    })

    it('with only a site, starts at its first node', () => {
      expect(
        startPlace(tree, undefined, RACK, { siteId: 'site-main' }),
      ).toEqual({ siteId: 'site-main', nodeId: 'node-a', rackId: '' })
    })

    it('a near node that does not exist falls back to the near site', () => {
      expect(
        startPlace(tree, undefined, RACK, {
          siteId: 'site-main',
          nodeId: 'node-gone',
        }),
      ).toEqual({ siteId: 'site-main', nodeId: 'node-a', rackId: '' })
    })

    it('a near that does not exist falls back to the first site and node', () => {
      expect(
        startPlace(tree, undefined, RACK, {
          siteId: 'site-gone',
          nodeId: 'node-gone',
        }),
      ).toEqual(first)
      expect(startPlace(tree, undefined, RACK, {})).toEqual(first)
    })

    it('a rack that is found wins over near', () => {
      expect(
        startPlace(tree, 'rack-core-02', RACK, { nodeId: 'node-dr1' }),
      ).toEqual({
        siteId: 'site-main',
        nodeId: 'node-core',
        rackId: 'rack-core-02',
      })
    })

    it('equipment mode ignores near', () => {
      expect(
        startPlace(tree, undefined, EQUIPMENT, { nodeId: 'node-core' }),
      ).toEqual(startPlace(tree, undefined, EQUIPMENT))
    })

    it('follow lands on near’s node for a value that is not in the tree', () => {
      const chosen = startPlace(tree, 'rack-a03', RACK)
      expect(
        follow(tree, chosen, 'unknown', RACK, { nodeId: 'node-core' }),
      ).toEqual({ siteId: 'site-main', nodeId: 'node-core', rackId: '' })
    })
  })
})

describe('P2-1 the far-end picker keeps its behaviour', () => {
  it('starts at the equipment’s rack, else the first site, node and rack', () => {
    expect(startPlace(tree, 'PANEL-A', EQUIPMENT)).toEqual({
      siteId: 'site-main',
      nodeId: 'node-a',
      rackId: 'rack-a03',
    })
    expect(startPlace(tree, undefined, EQUIPMENT)).toEqual({
      siteId: tree[0].id,
      nodeId: tree[0].nodes[0].id,
      rackId: tree[0].nodes[0].racks[0].id,
    })
  })

  it('never offers the excluded near end', () => {
    const near = { level: 'equipment', exclude: 'BB-01' } as const
    const core03 = findRack(tree, {
      siteId: 'site-main',
      nodeId: 'node-core',
      rackId: 'rack-core-03',
    })
    expect(core03?.equipment.map((e) => e.id)).toEqual(['BB-01'])
    expect(eligibleIn(core03, near)).toEqual([])
    // A node change skips the rack that offers nothing.
    expect(chooseNode(tree, 'site-main', 'node-core', near).rackId).toBe(
      'rack-core-01',
    )
  })
})

describe('RI-12 patching never offers a rack item as a far end', () => {
  const rackItem = (
    id: string,
    rackId: string,
    unit: number,
  ): Snapshot['equipment'][number] => ({
    id,
    name: id,
    kind: 'rack_item',
    role: 'none',
    rackId,
    unit,
    height: 2,
    itemType: 'ups',
  })
  // A UPS beside EDGE-17 and PANEL-A; Rack A00 (sorted first in Building A)
  // holds only a UPS; A-UPS sorts first in the first rack of the tree.
  const base = acceptanceSnapshot()
  const withItems: Snapshot = {
    ...base,
    racks: [
      ...base.racks,
      { id: 'rack-a00', nodeId: 'node-a', name: 'Rack A00', units: 12 },
    ],
    equipment: [
      ...base.equipment,
      rackItem('UPS-A03', 'rack-a03', 1),
      rackItem('UPS-A00', 'rack-a00', 1),
      rackItem('A-UPS', 'rack-dr01', 1),
    ],
  }
  const itemIndex = indexSnapshot(withItems)
  const itemTree = locationTree(withItems)
  const place = (rackId: string) => ({
    siteId: 'site-main',
    nodeId: 'node-a',
    rackId,
  })

  it('a rack with a switch and a UPS offers only the switch and the panel', () => {
    expect(
      eligibleIn(findRack(itemTree, place('rack-a03')), EQUIPMENT).map(
        (e) => e.id,
      ),
    ).toEqual(['EDGE-17', 'PANEL-A'])
  })

  it('a rack with only a UPS offers nothing, and the picker skips it', () => {
    expect(
      eligibleIn(findRack(itemTree, place('rack-a00')), EQUIPMENT),
    ).toEqual([])
    expect(chooseNode(itemTree, 'site-main', 'node-a', EQUIPMENT).rackId).toBe(
      'rack-a03',
    )
    expect(chooseSite(itemTree, 'site-main', EQUIPMENT)).toEqual(
      place('rack-a03'),
    )
  })

  it('the rack picker still offers a rack holding only a rack item', () => {
    expect(chooseNode(itemTree, 'site-main', 'node-a', RACK).rackId).toBe(
      'rack-a00',
    )
  })

  it('the default far end is never a rack item: near node, fallback, or recent', () => {
    expect(farDefault(withItems, itemIndex, 'EDGE-17:p5', [], none)).toEqual({
      equipmentId: 'PANEL-A',
      side: 'front',
    })
    const fallback = farDefault(withItems, itemIndex, 'AGG-12:p2', [], none)
    expect(fallback?.equipmentId).toBeDefined()
    expect(itemIndex.equipment.get(fallback!.equipmentId)?.kind).not.toBe(
      'rack_item',
    )
    const recent = [{ equipmentId: 'UPS-A03' }, { equipmentId: 'HDF-01' }]
    expect(
      farDefault(withItems, itemIndex, 'EDGE-17:p5', recent, none)?.equipmentId,
    ).toBe('HDF-01')
  })

  it('the location tree still lists the rack item, so its name stays taken', () => {
    expect(
      findRack(itemTree, place('rack-a03'))?.equipment.map((e) => e.name),
    ).toEqual(['EDGE-17', 'PANEL-A', 'UPS-A03'])
  })
})

describe('pairsWaitingText', () => {
  it('reads singular and plural', () => {
    expect(pairsWaitingText(1)).toBe('1 pair is not connected yet.')
    expect(pairsWaitingText(6)).toBe('6 pairs are not connected yet.')
  })
})

describe('D48 a panel jack in patching by pairs or pigtails', () => {
  const panelJack = (position: number, side: 'front' | 'rear') =>
    s.endpoints.find(
      (e) =>
        s.equipment.find((q) => q.id === e.equipmentId)?.kind === 'panel' &&
        e.position === position &&
        e.side === side,
    )!
  it('is its stored label by pairs', () => {
    expect(jackLabel(index, panelJack(1, 'front'), 'pairs')).toBe('1 front')
  })
  it('is its two fibers and its side by pigtails', () => {
    expect(jackLabel(index, panelJack(1, 'front'), 'pigtails')).toBe(
      '1,2 · Front',
    )
    expect(jackLabel(index, panelJack(3, 'rear'), 'pigtails')).toBe(
      '5,6 · Rear',
    )
  })
})

describe('R1 the connection bar: the pending pair as two chips', () => {
  it('one port: the From port and the To position, each after its name', () => {
    expect(
      pairChips('one', {
        fromName: 'EDGE-22',
        toName: 'PANEL-A',
        from: ['Port 14'],
        to: ['14 · Front'],
      }),
    ).toEqual({
      kind: 'pair',
      from: { name: 'EDGE-22', port: '· Port 14' },
      to: { name: 'PANEL-A', port: '· 14 · Front' },
    })
  })

  it('an HDF position keeps its side', () => {
    expect(
      pairChips('one', {
        fromName: 'EDGE-22',
        toName: 'HDF-01',
        from: ['Port 14'],
        to: ['1A/5 front'],
      }),
    ).toMatchObject({ to: { name: 'HDF-01', port: '· 1A/5 front' } })
  })

  it('a range: the From ports with their count, the To span once with its side', () => {
    expect(
      pairChips('range', {
        fromName: 'EDGE-22',
        toName: 'HDF-01',
        from: [
          'Port 14',
          'Port 15',
          'Port 16',
          'Port 17',
          'Port 18',
          'Port 19',
          'Port 20',
        ],
        to: [
          '1A/5 front',
          '1A/6 front',
          '1A/7 front',
          '1A/8 front',
          '1A/9 front',
          '1A/10 front',
          '1B/2 front',
        ],
      }),
    ).toEqual({
      kind: 'pair',
      from: { name: 'EDGE-22', port: '· Ports 14–20 (7)' },
      to: { name: 'HDF-01', port: '· 1A/5 → 1B/2 front' },
    })
  })

  it('a range of one pair reads as one', () => {
    expect(
      pairChips('range', {
        fromName: 'A',
        toName: 'B',
        from: ['Port 3'],
        to: ['3 · Rear'],
      }),
    ).toMatchObject({ from: { port: '· Port 3' }, to: { port: '· 3 · Rear' } })
  })

  it('nothing pending: one quiet chip that says what to do, per mode', () => {
    expect(pairChips('one')).toEqual({
      kind: 'none',
      text: 'Choose a port on the left',
    })
    expect(pairChips('range')).toEqual({
      kind: 'none',
      text: 'Click the first and the last port on the left',
    })
  })
})

describe('labelSpan: a run of jack labels said once', () => {
  it('keeps a shared word and a shared side once', () => {
    expect(labelSpan('Port 14', 'Port 20', '–')).toBe('Ports 14–20')
    expect(labelSpan('4 · Front', '9 · Front', '–')).toBe('4–9 · Front')
    expect(labelSpan('9,10 · Front', '19,20 · Front', ' → ')).toBe(
      '9,10 → 19,20 · Front',
    )
    expect(labelSpan('1A/5 front', '1B/2 front', ' → ')).toBe(
      '1A/5 → 1B/2 front',
    )
  })
  it('joins labels with nothing in common whole, and one label is itself', () => {
    expect(labelSpan('Gi1/0/1', 'Gi1/0/8', '–')).toBe('Gi1/0/1–Gi1/0/8')
    expect(labelSpan('Port 3', 'Port 3', '–')).toBe('Port 3')
  })
})

describe('D43 Enter on the patching screen (the owner, 2026-12-15)', () => {
  it('makes the pending cable in One at a time and connects the range in Range, when Connect is on', () => {
    expect(enterConnects({ mode: 'one', tag: 'DIV', connectOn: true })).toBe(
      'one',
    )
    expect(enterConnects({ mode: 'range', tag: 'DIV', connectOn: true })).toBe(
      'range',
    )
  })
  it('does nothing while Connect is off, or in a field or on a button', () => {
    expect(
      enterConnects({ mode: 'range', tag: 'DIV', connectOn: false }),
    ).toBeUndefined()
    expect(
      enterConnects({ mode: 'one', tag: 'DIV', connectOn: false }),
    ).toBeUndefined()
    for (const tag of ['INPUT', 'SELECT', 'BUTTON', 'TEXTAREA'])
      expect(
        enterConnects({ mode: 'range', tag, connectOn: true }),
      ).toBeUndefined()
  })
})
