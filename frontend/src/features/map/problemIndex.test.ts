import { describe, expect, it } from 'vitest'
import { acceptanceSnapshot } from './acceptanceFixture'
import { buildHierarchies } from './hierarchy'
import { hierarchyFixture } from './hierarchyFixture'
import { hierarchyLayout } from './hierarchyLayout'
import { summaryText } from './HierarchyPanel'
import {
  PROBLEM_KINDS,
  problemCounts,
  problemAt,
  problemIndex,
  problemLabel,
  problemStep,
  problemTargets,
  readProblemKind,
} from './problemIndex'
import { indexSnapshot } from './snapshotIndex'

/**
 * A BB with AGG3 under it; AGG1 and AGG2 reach no BB. Lab 1's S1 is clean
 * under AGG1, Lab 2's CH is chained behind S1, Lab 3's LOST has no cable at all,
 * Lab 4's S3 is clean under AGG3.
 */
function marked() {
  const f = hierarchyFixture()
    .site('s1', 'Main')
    .node('n1', 's1', 'Lab 1')
    .node('n2', 's1', 'Lab 2')
    .node('n3', 's1', 'Lab 3')
    .node('n4', 's1', 'Lab 4')
    .sw('BB1', 'backbone', 'A')
    .sw('AGG1', 'aggregation', 'A')
    .sw('AGG2', 'aggregation', 'A')
    .sw('AGG3', 'aggregation', 'A')
    .sw('S1', 'access', 'A', 'n1')
    .sw('CH', 'access', 'A', 'n2')
    .sw('LOST', 'access', 'A', 'n3')
    .sw('S3', 'access', 'A', 'n4')
    .sw('S2', 'access', 'A', 'n4')
  f.run('BB1', 'AGG3')
  f.run('S1', 'AGG1')
  f.run('CH', 'S1')
  f.run('S2', 'AGG2')
  f.run('S3', 'AGG3')
  return buildHierarchies(indexSnapshot(f.snapshot())).get('A')!
}

describe('problemIndex', () => {
  it('lists every marked card and every AGG with no BB in the drawn order', () => {
    const h = marked()
    const index = problemIndex(h)
    expect(index).toEqual([
      { kind: 'no-bb', key: 'AGG1' },
      { kind: 'chained', key: 'AGG1|n2' },
      { kind: 'no-bb', key: 'AGG2' },
      { kind: 'no-uplink', key: 'none|n3' },
    ])
    // The order is the tree's, top to bottom.
    const layout = hierarchyLayout(h, { problemKind: null, open: new Set() })
    const y = (key: string) =>
      (layout.boxes.get(key) ??
        layout.frames.get(
          h.groups.find((g) => g.aggIds.includes(key))?.key ?? '',
        ))!.y
    const ys = index.map((p) => y(p.key))
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
  })

  it('counts every kind, a 0 for one the tree does not have', () => {
    expect(problemCounts(problemIndex(marked()))).toEqual({
      'no-uplink': 1,
      chained: 1,
      'other-network': 0,
      'no-bb': 2,
    })
    expect(problemCounts([])).toEqual({
      'no-uplink': 0,
      chained: 0,
      'other-network': 0,
      'no-bb': 0,
    })
  })

  it("labels each kind with the tree's own words", () => {
    expect(PROBLEM_KINDS.map(problemLabel)).toEqual([
      'No uplink',
      'Chained only',
      'Only another network',
      'No BB',
    ])
  })

  it('the acceptance fixture: Network A has three AGGs with no BB and nothing else', () => {
    const h = buildHierarchies(indexSnapshot(acceptanceSnapshot())).get('A')!
    const index = problemIndex(h)
    expect(index.map((p) => p.key)).toEqual(['AGG-03', 'AGG-08', 'AGG-15'])
    const counts = problemCounts(index)
    expect(counts).toEqual({
      'no-uplink': 0,
      chained: 0,
      'other-network': 0,
      'no-bb': 3,
    })
  })
})

describe('problemAt', () => {
  const keys = ['AGG1', 'AGG1|n3', 'AGG2|n4']
  it('is the selected key when it is a target', () => {
    expect(problemAt(keys, 'AGG1|n3', 'AGG1|n3')).toBe('AGG1|n3')
  })
  it('resolves a switch inside a problem card to its card', () => {
    expect(problemAt(keys, 'switch-9', 'AGG2|n4')).toBe('AGG2|n4')
  })
  it('stays on the selected key when neither is a target', () => {
    expect(problemAt(keys, 'switch-9', 'AGG3|n1')).toBe('switch-9')
    expect(problemAt(keys, undefined, undefined)).toBeUndefined()
  })
})

describe('problemTargets and problemStep', () => {
  it('steps through the problems shown: all, or one kind', () => {
    const index = problemIndex(marked())
    expect(problemTargets(index, null)).toEqual([
      'AGG1',
      'AGG1|n2',
      'AGG2',
      'none|n3',
    ])
    expect(problemTargets(index, 'all')).toHaveLength(4)
    expect(problemTargets(index, 'no-bb')).toEqual(['AGG1', 'AGG2'])
    expect(problemTargets(index, 'other-network')).toEqual([])
  })

  it('a card with two kinds is one target', () => {
    const index = [
      { kind: 'no-uplink' as const, key: 'g|n1' },
      { kind: 'chained' as const, key: 'g|n1' },
    ]
    expect(problemTargets(index, null)).toEqual(['g|n1'])
    expect(problemTargets(index, 'chained')).toEqual(['g|n1'])
  })

  it('› from nothing goes to the first, ‹ to the last, and both wrap around', () => {
    const keys = ['a', 'b', 'c']
    expect(problemStep(keys, undefined)).toEqual({
      at: undefined,
      previous: 'c',
      next: 'a',
    })
    expect(problemStep(keys, 'a')).toEqual({ at: 0, previous: 'c', next: 'b' })
    expect(problemStep(keys, 'c')).toEqual({ at: 2, previous: 'b', next: 'a' })
    expect(problemStep(keys, 'x').at).toBeUndefined()
    expect(problemStep([], undefined)).toEqual({
      at: undefined,
      previous: undefined,
      next: undefined,
    })
  })
})

describe('readProblemKind', () => {
  it("reads today's Only problems: a stored true is all, false is none", () => {
    expect(readProblemKind(true)).toBe('all')
    expect(readProblemKind(false)).toBeNull()
    expect(readProblemKind('no-bb')).toBe('no-bb')
    expect(readProblemKind('all')).toBe('all')
    expect(readProblemKind('nonsense')).toBeNull()
    expect(readProblemKind(undefined)).toBeNull()
  })
})

describe("the panel's totals", () => {
  it('reads as the demo: Backbone, Aggregation, Nodes, Switches; Backbone only when there is one', () => {
    const counts = { bb: 1, agg: 3, nodes: 4, switches: 9, marked: 0 }
    expect(summaryText(counts)).toBe(
      'Backbone 1 · Aggregation 3 · Nodes 4 · Switches 9',
    )
    expect(
      summaryText({ ...counts, bb: 0, agg: 1, nodes: 1, switches: 1 }),
    ).toBe('Aggregation 1 · Nodes 1 · Switches 1')
  })
})
