import { describe, expect, it } from 'vitest'
import {
  FIND_LIMIT,
  findFar,
  flatFound,
  revealOption,
  stepFound,
} from './findEquipment'
import type { SiteBranch } from './patching'

const tree: SiteBranch[] = [
  {
    id: 's1',
    name: 'Main Campus',
    nodes: [
      {
        id: 'n1',
        name: 'Building A',
        racks: [
          {
            id: 'r1',
            name: 'Rack A03',
            units: 42,
            equipment: [
              { id: 'edge-17', name: 'EDGE-17', kind: 'switch' },
              { id: 'panel-a', name: 'PANEL-A', kind: 'panel' },
              { id: 'shelf', name: 'Shelf A', kind: 'rack_item' },
            ],
          },
        ],
      },
      {
        id: 'n2',
        name: 'Main Distribution',
        racks: [
          {
            id: 'r2',
            name: 'Rack Core 01',
            units: 42,
            equipment: [
              { id: 'hdf-02', name: 'HDF-02', kind: 'hdf' },
              { id: 'agg-1', name: 'AGG 1', kind: 'switch' },
            ],
          },
        ],
      },
    ],
  },
]
const rules = { level: 'equipment' as const, exclude: 'edge-17' }
const ids = (q: string) =>
  flatFound(findFar(tree, q, rules).groups).map((e) => e.id)

describe('PT-11 the far-end find box: name, rack and node, case and spacing ignored', () => {
  it('an empty box finds nothing (the selects show)', () => {
    expect(findFar(tree, '', rules)).toEqual({ groups: [], total: 0 })
    expect(findFar(tree, '   ', rules).total).toBe(0)
  })
  it('finds by name, case ignored', () => {
    expect(ids('hdf')).toEqual(['hdf-02'])
    expect(ids('panel-a')).toEqual(['panel-a'])
  })
  it('spacing ignored', () => {
    expect(ids('agg1')).toEqual(['agg-1'])
    expect(ids('A G G 1')).toEqual(['agg-1'])
  })
  it('finds by rack and by node', () => {
    expect(ids('a03')).toEqual(['panel-a'])
    expect(ids('main distribution')).toEqual(['hdf-02', 'agg-1'])
  })
  it('each word may match its own field', () => {
    expect(ids('core hdf')).toEqual(['hdf-02'])
    expect(ids('building panel')).toEqual(['panel-a'])
    expect(ids('core panel')).toEqual([])
  })
  it('never the near end, never a rack item', () => {
    expect(ids('edge')).toEqual([])
    expect(ids('shelf')).toEqual([])
  })
  it('stays grouped by Site › Node › Rack, names as pieces', () => {
    const found = findFar(tree, 'a', rules)
    expect(found.groups.map((g) => g.rackId)).toEqual(['r1', 'r2'])
    expect(found.groups[1].place).toEqual([
      { name: 'Main Campus' },
      { text: ' › ' },
      { name: 'Main Distribution' },
      { text: ' › ' },
      { name: 'Rack Core 01' },
    ])
    expect(found.total).toBe(3)
  })
  it('shows at most the limit, and counts them all', () => {
    const found = findFar(tree, 'a', rules, 2)
    expect(flatFound(found.groups).map((e) => e.id)).toEqual([
      'panel-a',
      'hdf-02',
    ])
    expect(found.total).toBe(3)
  })
})

describe('walking a long list with the arrow keys', () => {
  const many: SiteBranch[] = [
    {
      id: 's1',
      name: 'Main Campus',
      nodes: [
        {
          id: 'n1',
          name: 'Building A',
          racks: [
            {
              id: 'r1',
              name: 'Rack A01',
              units: 42,
              equipment: Array.from({ length: 60 }, (_, i) => ({
                id: `sw-${i}`,
                name: `SW-${i}`,
                kind: 'switch' as const,
              })),
            },
          ],
        },
      ],
    },
  ]
  const shown = flatFound(findFar(many, 'sw', rules).groups).length

  it('steps down and up, wrapping at the ends', () => {
    expect(shown).toBe(FIND_LIMIT)
    let at = 0
    for (let i = 0; i < 12; i++) at = stepFound(at, 'ArrowDown', shown)
    expect(at).toBe(12)
    expect(stepFound(0, 'ArrowUp', shown)).toBe(shown - 1)
    expect(stepFound(shown - 1, 'ArrowDown', shown)).toBe(0)
  })
  it('scrolls the active option into view, nearest edge only', () => {
    const calls: { id: string; arg: unknown }[] = []
    const doc = {
      getElementById: (id: string) =>
        ({
          scrollIntoView: (arg: unknown) => calls.push({ id, arg }),
        }) as unknown as HTMLElement,
    }
    revealOption('far-o12', doc)
    expect(calls).toEqual([{ id: 'far-o12', arg: { block: 'nearest' } }])
  })
  it('does nothing where the option or scrollIntoView is missing', () => {
    expect(() =>
      revealOption('x', { getElementById: () => null }),
    ).not.toThrow()
    expect(() =>
      revealOption('x', {
        getElementById: () => ({}) as unknown as HTMLElement,
      }),
    ).not.toThrow()
  })
})
