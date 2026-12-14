import { describe, expect, it } from 'vitest'
import { buildHierarchies } from './hierarchy'
import { hierarchyFixture } from './hierarchyFixture'
import { hierarchyLayout } from './hierarchyLayout'
import {
  outline,
  outlineAncestors,
  outlineKey,
  selectedRowKeys,
  visibleRows,
  type OutlineRow,
} from './outline'
import { indexSnapshot } from './snapshotIndex'

/**
 * BB1 with AGG3 under it and the pair AGG4+AGG5; AGG1 reaches no BB. Lab 1's S1
 * is clean under AGG1, Lab 2's CH is chained behind S1, Lab 3's LOST has no
 * cable at all, Lab 4's S3 is clean under AGG3 and S4 is under the pair.
 */
function tree() {
  const f = hierarchyFixture()
    .site('s1', 'Main')
    .node('n1', 's1', 'Lab 1')
    .node('n2', 's1', 'Lab 2')
    .node('n3', 's1', 'Lab 3')
    .node('n4', 's1', 'Lab 4')
    .node('n5', 's1', 'אולם-מזרחי')
    .sw('BB1', 'backbone', 'A')
    .sw('AGG1', 'aggregation', 'A')
    .sw('AGG3', 'aggregation', 'A')
    .sw('AGG4', 'aggregation', 'A')
    .sw('AGG5', 'aggregation', 'A')
    .sw('S1', 'access', 'A', 'n1')
    .sw('CH', 'access', 'A', 'n2')
    .sw('LOST', 'access', 'A', 'n3')
    .sw('S3', 'access', 'A', 'n4')
    .sw('S4', 'access', 'A', 'n5')
  f.run('BB1', 'AGG3')
  f.run('BB1', 'AGG4')
  f.run('BB1', 'AGG5')
  f.run('AGG4', 'AGG5')
  f.run('S1', 'AGG1')
  f.run('CH', 'S1')
  f.run('S3', 'AGG3')
  f.run('S4', 'AGG4')
  f.run('S4', 'AGG5')
  const index = indexSnapshot(f.snapshot())
  const h = buildHierarchies(index).get('A')!
  return { h, index }
}

const text = (r: OutlineRow) =>
  r.name.map((p) => ('name' in p ? p.name : p.text)).join('')
const shape = (rows: OutlineRow[]) =>
  rows.map((r) => [r.level, text(r), ...r.marks].join(' '))

describe('outline: the tree as an indented list, from the same hierarchy', () => {
  it('nests BB › AGG or pair › node › its switches, in the canvas’s order within each parent', () => {
    const { h, index } = tree()
    const rows = outline(h, index)
    expect(shape(rows)).toEqual([
      '1 BB1',
      '2 AGG3',
      '3 Lab 4',
      '4 S3',
      '2 AGG4 and AGG5',
      '3 AGG4',
      '3 AGG5',
      '3 אולם-מזרחי',
      '4 S4',
      '1 AGG1 no BB',
      '2 Lab 1',
      '3 S1',
      '2 Lab 2 chained only',
      '3 CH chained only',
      '1 No AGG',
      '2 Lab 3 no uplink',
      '3 LOST no uplink',
    ])
    // Within the frames the cards keep the canvas's order, top to bottom.
    const layout = hierarchyLayout(h, { problemKind: null, open: new Set() })
    const cards = rows.filter((r) => r.kind === 'card').map((r) => r.key)
    const y = (key: string) => layout.boxes.get(key)!.y
    const frameOf = (key: string) => key.split('|')[0]
    for (const g of h.groups) {
      const inFrame = cards.filter((k) => frameOf(k) === g.key)
      expect(inFrame).toEqual(g.nodes.map((c) => c.key))
      expect(inFrame.map(y)).toEqual([...inFrame.map(y)].sort((a, b) => a - b))
    }
  })

  it('keeps a pair as one row that only opens, its name both names as pieces, a row per AGG under it', () => {
    const { h, index } = tree()
    const rows = outline(h, index)
    const pair = rows.find((r) => r.key === 'frame:AGG4+AGG5')!
    expect(pair.name).toEqual([
      { name: 'AGG4' },
      { text: ' and ' },
      { name: 'AGG5' },
    ])
    expect(pair).toMatchObject({ ids: [], marks: [], expandable: true })
    expect(pair.target).toBeUndefined()
    expect(pair.parentKey).toBe('BB1')
    for (const id of ['AGG4', 'AGG5'])
      expect(rows.find((r) => r.key === id)).toMatchObject({
        kind: 'agg',
        level: 3,
        parentKey: 'frame:AGG4+AGG5',
        target: { kind: 'equipment', id },
        ids: [id],
        expandable: false,
      })
  })

  it('a pair’s AGG has its own "no BB"', () => {
    const f = hierarchyFixture()
      .site('s1')
      .node('n1', 's1', 'Lab 1')
      .sw('BB1', 'backbone', 'A')
      .sw('AGG1', 'aggregation', 'A')
      .sw('AGG2', 'aggregation', 'A')
      .sw('S1', 'access', 'A', 'n1')
    f.run('BB1', 'AGG1')
    f.run('S1', 'AGG1')
    f.run('S1', 'AGG2')
    const index = indexSnapshot(f.snapshot())
    const h = buildHierarchies(index).get('A')!
    expect(shape(outline(h, index))).toEqual([
      '1 BB1',
      '2 AGG1 and AGG2',
      '3 AGG1',
      '3 AGG2 no BB',
      '3 Lab 1',
      '4 S1',
    ])
  })

  it('lists a frame cabled to two BBs under each, keys unique, selection on every copy', () => {
    const f = hierarchyFixture()
      .site('s1')
      .node('n1', 's1', 'Lab 1')
      .sw('BB1', 'backbone', 'A')
      .sw('BB2', 'backbone', 'A')
      .sw('AGG1', 'aggregation', 'A')
      .sw('S1', 'access', 'A', 'n1')
    f.run('BB1', 'AGG1')
    f.run('BB2', 'AGG1')
    f.run('S1', 'AGG1')
    const index = indexSnapshot(f.snapshot())
    const h = buildHierarchies(index).get('A')!
    const rows = outline(h, index)
    expect(shape(rows)).toEqual([
      '1 BB1',
      '2 AGG1',
      '3 Lab 1',
      '4 S1',
      '1 BB2',
      '2 AGG1',
      '3 Lab 1',
      '4 S1',
    ])
    expect(rows.map((r) => r.key)).toEqual([
      'BB1',
      'frame:AGG1',
      'AGG1|n1',
      'S1',
      'BB2',
      'BB2/frame:AGG1',
      'BB2/AGG1|n1',
      'BB2/S1',
    ])
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length)
    expect(rows[6]).toMatchObject({
      parentKey: 'BB2/frame:AGG1',
      cardKey: 'AGG1|n1',
      target: { kind: 'card', key: 'AGG1|n1' },
    })
    expect(
      selectedRowKeys(rows, { kind: 'equipment', id: 'AGG1' }, 'A'),
    ).toEqual(['frame:AGG1', 'BB2/frame:AGG1'])
    expect(
      selectedRowKeys(
        rows,
        { kind: 'card', networkId: 'A', key: 'AGG1|n1' },
        'A',
      ),
    ).toEqual(['AGG1|n1', 'BB2/AGG1|n1'])
    expect(rows[4].expandable).toBe(true)
  })

  it('gives each row its parent, whether it opens, and what a click selects', () => {
    const { h, index } = tree()
    const rows = outline(h, index)
    const at = (key: string) => rows.find((r) => r.key === key)!
    expect(at('BB1')).toMatchObject({
      level: 1,
      expandable: true,
      target: { kind: 'equipment', id: 'BB1' },
    })
    expect(at('BB1').parentKey).toBeUndefined()
    expect(at('AGG3|n4')).toMatchObject({
      kind: 'card',
      parentKey: 'frame:AGG3',
      expandable: true,
      target: { kind: 'card', key: 'AGG3|n4' },
    })
    expect(at('S3')).toMatchObject({
      kind: 'switch',
      parentKey: 'AGG3|n4',
      expandable: false,
      target: { kind: 'equipment', id: 'S3' },
    })
    // "No AGG" is a frame of the canvas, not a device: it selects nothing.
    expect(at('frame:none').target).toBeUndefined()
  })

  it('a node row says what its closed card’s dots say: "Also on Network B: 1 switch", after its marks', () => {
    const f = hierarchyFixture()
      .site('s1', 'Main')
      .node('n1', 's1', 'Lab 1')
      .node('n2', 's1', 'Lab 2')
      .sw('BB1', 'backbone', 'A')
      .sw('AGG1', 'aggregation', 'A')
      .sw('S1', 'access', 'A', 'n1')
      .sw('S2', 'access', 'A', 'n2')
      .sw('SB', 'access', 'B', 'n1')
      .sw('SC', 'access', 'C', 'n1')
      .sw('SC2', 'access', 'C', 'n1')
    f.run('BB1', 'AGG1')
    f.run('S1', 'AGG1')
    f.run('S2', 'AGG1')
    const index = indexSnapshot(f.snapshot())
    const rows = outline(buildHierarchies(index).get('A')!, index)
    const lab1 = rows.find(
      (r) => r.kind === 'card' && r.cardKey?.endsWith('|n1'),
    )!
    expect(lab1.also).toEqual([
      [{ text: 'Also on ' }, { name: 'Network B' }, { text: ': 1 switch' }],
      [{ text: 'Also on ' }, { name: 'Network C' }, { text: ': 2 switches' }],
    ])
    // A node with no other network, and every row that is no node, says nothing.
    const lab2 = rows.find(
      (r) => r.kind === 'card' && r.cardKey?.endsWith('|n2'),
    )!
    expect(lab2.also).toBeUndefined()
    expect(rows.filter((r) => r.also).map((r) => r.key)).toEqual([lab1.key])
    // The switch rows are this network's own: the card lists no other network's switch.
    expect(rows.filter((r) => r.kind === 'switch').map((r) => r.key)).toEqual([
      'S1',
      'S2',
    ])
  })

  it('every mark is the tree’s own wording', () => {
    const { h, index } = tree()
    const marks = new Set(outline(h, index).flatMap((r) => r.marks))
    expect([...marks].sort()).toEqual(['chained only', 'no BB', 'no uplink'])
  })

  it('honours the problem filter: only the frames and cards the tree draws', () => {
    const { h, index } = tree()
    const shown = (
      problemKind: Parameters<typeof hierarchyLayout>[1]['problemKind'],
    ) =>
      shape(
        outline(h, index, hierarchyLayout(h, { problemKind, open: new Set() })),
      )
    expect(shown('no-uplink')).toEqual([
      '1 BB1',
      '1 No AGG',
      '2 Lab 3 no uplink',
      '3 LOST no uplink',
    ])
    expect(shown('no-bb')).toEqual(['1 BB1', '1 AGG1 no BB'])
    expect(shown('all')).toEqual([
      '1 BB1',
      '1 AGG1 no BB',
      '2 Lab 2 chained only',
      '3 CH chained only',
      '1 No AGG',
      '2 Lab 3 no uplink',
      '3 LOST no uplink',
    ])
    // BB1 has nothing under it now: it does not open.
    const rows = outline(
      h,
      index,
      hierarchyLayout(h, { problemKind: 'all', open: new Set() }),
    )
    expect(rows[0].expandable).toBe(false)
  })
})

describe('visibleRows, outlineAncestors, selectedRowKey', () => {
  it('hides the rows under a closed one', () => {
    const { h, index } = tree()
    const rows = outline(h, index)
    const open = (r: OutlineRow) => r.kind !== 'card' && r.key !== 'frame:AGG1'
    expect(shape(visibleRows(rows, open))).toEqual([
      '1 BB1',
      '2 AGG3',
      '3 Lab 4',
      '2 AGG4 and AGG5',
      '3 AGG4',
      '3 AGG5',
      '3 אולם-מזרחי',
      '1 AGG1 no BB',
      '1 No AGG',
      '2 Lab 3 no uplink',
    ])
  })

  it('lists a row’s ancestors, nearest first', () => {
    const { h, index } = tree()
    expect(outlineAncestors(outline(h, index), 'S3')).toEqual([
      'AGG3|n4',
      'frame:AGG3',
      'BB1',
    ])
  })

  it('finds the selected rows: a card by key, a device by its row, an AGG of a pair by its own row', () => {
    const { h, index } = tree()
    const rows = outline(h, index)
    const card = (networkId: string) =>
      ({ kind: 'card', networkId, key: 'AGG1|n2' }) as const
    expect(selectedRowKeys(rows, card('A'), 'A')).toEqual(['AGG1|n2'])
    expect(selectedRowKeys(rows, card('B'), 'A')).toEqual([])
    expect(
      selectedRowKeys(rows, { kind: 'equipment', id: 'AGG5' }, 'A'),
    ).toEqual(['AGG5'])
    expect(selectedRowKeys(rows, { kind: 'equipment', id: 'CH' }, 'A')).toEqual(
      ['CH'],
    )
    expect(selectedRowKeys(rows, undefined, 'A')).toEqual([])
  })
})

describe('outlineKey: the APG tree’s keys', () => {
  const { h, index } = tree()
  const rows = outline(h, index)
  const closedCards = (r: OutlineRow) => r.kind !== 'card'
  const visible = visibleRows(rows, closedCards)

  it('↓ and ↑ move through the shown rows and stop at the ends', () => {
    expect(outlineKey(visible, 'BB1', 'ArrowDown', closedCards)).toEqual({
      focus: 'frame:AGG3',
    })
    expect(outlineKey(visible, 'frame:AGG3', 'ArrowUp', closedCards)).toEqual({
      focus: 'BB1',
    })
    expect(outlineKey(visible, 'BB1', 'ArrowUp', closedCards)).toEqual({})
    const last = visible[visible.length - 1].key
    expect(outlineKey(visible, last, 'ArrowDown', closedCards)).toEqual({})
  })

  it('Home and End go to the first and the last row', () => {
    expect(outlineKey(visible, 'AGG3|n4', 'Home', closedCards)).toEqual({
      focus: 'BB1',
    })
    expect(outlineKey(visible, 'BB1', 'End', closedCards)).toEqual({
      focus: 'none|n3',
    })
  })

  it('→ opens a closed row, then moves to its first child; ← closes, then goes to the parent', () => {
    expect(outlineKey(visible, 'AGG3|n4', 'ArrowRight', closedCards)).toEqual({
      open: true,
    })
    expect(outlineKey(visible, 'BB1', 'ArrowRight', closedCards)).toEqual({
      focus: 'frame:AGG3',
    })
    expect(outlineKey(visible, 'BB1', 'ArrowLeft', closedCards)).toEqual({
      open: false,
    })
    expect(outlineKey(visible, 'AGG3|n4', 'ArrowLeft', closedCards)).toEqual({
      focus: 'frame:AGG3',
    })
    // A switch has nothing to open; a top row has no parent.
    const all = visibleRows(rows, () => true)
    expect(outlineKey(all, 'S3', 'ArrowRight', () => true)).toEqual({})
    expect(outlineKey(all, 'S3', 'ArrowLeft', () => true)).toEqual({
      focus: 'AGG3|n4',
    })
  })

  it('Enter selects; on a row that is no device it opens or closes; other keys do nothing', () => {
    expect(outlineKey(visible, 'AGG3|n4', 'Enter', closedCards)).toEqual({
      select: true,
    })
    expect(
      outlineKey(visible, 'frame:AGG4+AGG5', 'Enter', closedCards),
    ).toEqual({ open: false })
    expect(outlineKey(visible, 'frame:none', 'Enter', () => false)).toEqual({
      open: true,
    })
    expect(outlineKey(visible, 'AGG3|n4', 'x', closedCards)).toBeUndefined()
  })
})
