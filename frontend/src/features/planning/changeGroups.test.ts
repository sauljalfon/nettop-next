import { describe, expect, it } from 'vitest'
import type { Plan } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import {
  activeFind,
  FIND_OVER,
  FOLD_OVER,
  foldAllLabel,
  groupState,
  showFind,
} from './changeGroups'
import { planSummary, type ChangeGroup, type ChangeLine } from './summary'

const line = (
  group: ChangeGroup,
  key: string,
  name: string,
  rest = ' · Rack A03 U6',
): ChangeLine => ({
  key,
  group,
  text: name + rest,
  pieces: [{ name }, { text: rest }],
  name: [{ name }],
  rest: [{ text: rest.replace(/^ · /, '') }],
})

const added = (n: number) =>
  Array.from({ length: n }, (_, i) =>
    line('Equipment added', `add_equipment:e${i}`, `EDGE-${i + 1}`),
  )
const none = new Set<string>()

describe('groupState: folding', () => {
  it('a group of 20 lines starts open, one of 21 starts folded', () => {
    expect(FOLD_OVER).toBe(20)
    const [open] = groupState(added(20), '', none)
    expect(open.open).toBe(true)
    expect(open.lines).toHaveLength(20)
    const [folded] = groupState(added(21), '', none)
    expect(folded.open).toBe(false)
    expect(folded.count).toBe(21)
    // A folded group shows no line (none of them has a conflict).
    expect(folded.lines).toEqual([])
  })

  it('a 500-line draft starts folded, its small groups open', () => {
    const lines = [
      ...added(498),
      line('Moved', 'place_equipment:m1', 'AGG-03'),
      line('Removed', 'remove_equipment:p1', 'PANEL-DR'),
    ]
    const state = groupState(lines, '', none)
    expect(state.map((g) => [g.group, g.open, g.count])).toEqual([
      ['Equipment added', false, 498],
      ['Moved', true, 1],
      ['Removed', true, 1],
    ])
  })

  it('a group with a conflict never starts folded, however long', () => {
    const lines = added(40)
    const [g] = groupState(lines, '', new Set(['add_equipment:e7']))
    expect(g.open).toBe(true)
    expect(g.conflicts).toBe(1)
    expect(g.lines).toHaveLength(40)
  })

  it('a conflict line shows even when its group is folded by hand', () => {
    const lines = added(40)
    const [g] = groupState(
      lines,
      '',
      new Set(['add_equipment:e7']),
      new Map([['Equipment added', false]]),
    )
    expect(g.open).toBe(false)
    expect(g.lines.map((l) => l.key)).toEqual(['add_equipment:e7'])
  })

  it('a group does not fold itself when its 21st line comes: the start state is the one first seen', () => {
    const starts = new Map<ChangeGroup, boolean>()
    const [first] = groupState(added(20), '', none, new Map(), starts)
    expect(first.open).toBe(true)
    const [later] = groupState(added(21), '', none, new Map(), starts)
    expect(later.open).toBe(true)
    // A group first seen with 21 lines starts folded, and stays so at 20.
    const fresh = new Map<ChangeGroup, boolean>()
    expect(groupState(added(21), '', none, new Map(), fresh)[0].open).toBe(
      false,
    )
    expect(groupState(added(20), '', none, new Map(), fresh)[0].open).toBe(
      false,
    )
  })

  it('a hand toggle wins over the start state', () => {
    const [g] = groupState(
      added(25),
      '',
      none,
      new Map([['Equipment added', true]]),
    )
    expect(g.open).toBe(true)
    expect(g.lines).toHaveLength(25)
    const [h] = groupState(
      added(3),
      '',
      none,
      new Map([['Equipment added', false]]),
    )
    expect(h.open).toBe(false)
    expect(h.lines).toEqual([])
  })

  it('Fold all while any group is open, Unfold all when every one is folded', () => {
    expect(foldAllLabel(groupState(added(3), '', none))).toBe('Fold all')
    expect(foldAllLabel(groupState(added(21), '', none))).toBe('Unfold all')
  })
})

describe('groupState: find', () => {
  const hebrew = 'אולם-מזרחי'
  const lines = [
    ...added(30),
    line('Containers added', 'add_node:n1', hebrew, ' in Main Campus'),
    line('Moved', 'place_equipment:m1', 'AGG-03'),
  ]

  it('the find box appears above 30 lines', () => {
    expect(FIND_OVER).toBe(30)
    expect(showFind(30)).toBe(false)
    expect(showFind(31)).toBe(true)
  })

  it('finds a Hebrew name and keeps only its line and group, open', () => {
    const state = groupState(lines, 'מזרח', none)
    expect(state).toHaveLength(1)
    expect(state[0].group).toBe('Containers added')
    expect(state[0].open).toBe(true)
    expect(state[0].lines.map((l) => l.key)).toEqual(['add_node:n1'])
  })

  it('opens a group that would start folded when a line in it matches', () => {
    const state = groupState(lines, 'edge-1', none)
    expect(state.map((g) => g.group)).toEqual(['Equipment added'])
    expect(state[0].open).toBe(true)
    // EDGE-1 and EDGE-10…19, case aside.
    expect(state[0].lines).toHaveLength(11)
  })

  it('matches names only, never the words around them (a real summary line)', () => {
    const plan: Plan = {
      id: 'p',
      name: 'P',
      baseRevision: 'b',
      revision: '1',
      status: 'draft',
      equipment: [
        {
          id: 'eq-1',
          name: 'EDGE-18',
          kind: 'switch',
          role: 'access',
          networkId: 'A',
          rackId: 'rack-a03',
          unit: 6,
          height: 1,
        },
      ],
      subpanels: [],
      endpoints: [],
      links: [],
    }
    const real = planSummary(plan, acceptanceSnapshot())
    expect(real.map((l) => l.text)).toEqual([
      'EDGE-18 · access switch · Rack A03 U6',
    ])
    // "access switch" is a word around the names; the rack's name is a name.
    expect(groupState(real, 'access switch', none)).toEqual([])
    expect(groupState(real, 'A03', none)[0].lines).toEqual(real)
  })

  it('a conflict line stays while a find hides the rest of its group', () => {
    const state = groupState(lines, 'AGG', new Set(['add_equipment:e4']))
    expect(state.map((g) => [g.group, g.lines.map((l) => l.key)])).toEqual([
      ['Equipment added', ['add_equipment:e4']],
      ['Moved', ['place_equipment:m1']],
    ])
  })

  it('an empty or blank find keeps every group', () => {
    expect(groupState(lines, '  ', none)).toHaveLength(3)
  })

  it('the count says how many the find keeps: "11 of 30"', () => {
    const [g] = groupState(lines, 'edge-2', none)
    expect(g.count).toBe(30)
    // EDGE-2 and EDGE-20…29.
    expect(g.found).toBe(11)
    const all = groupState(lines, '', none).find(
      (x) => x.group === 'Equipment added',
    )!
    expect(all.found).toBe(30)
  })

  it('a find only filters while its box shows: Undo from 31 lines to 30 drops it', () => {
    expect(activeFind(31, 'edge-1')).toBe('edge-1')
    expect(activeFind(30, 'edge-1')).toBe('')
    const thirty = added(30)
    const [g] = groupState(thirty, activeFind(thirty.length, 'edge-1'), none)
    expect(g.found).toBe(30)
  })
})
