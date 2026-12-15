import { describe, expect, it } from 'vitest'
import { COLUMNS, DEFAULT_HIDDEN, visibleColumns } from './columns'
import { emptyColumns, emptyNote } from './emptyColumns'
import type { Query } from './query'
import type { InventoryRow } from './rows'

const row = (i: number, values: Record<string, string>): InventoryRow => ({
  key: `r${i}`,
  equipmentId: `r${i}`,
  proposed: false,
  i,
  values,
  raw: {},
  pieces: {},
})
const query = (over: Partial<Query> = {}): Query => ({
  search: '',
  filters: {},
  sort: { key: 'name', dir: 1 },
  collapsed: new Set(),
  page: 1,
  ...over,
})
const shown = visibleColumns('equipment', new Set(DEFAULT_HIDDEN.equipment))
const rows = [
  row(0, {
    name: '',
    type: 'Switch',
    site: 'A',
    node: 'N',
    rack: 'R',
    model: '',
    serial: ' ',
  }),
  row(1, { name: 'B', type: 'Panel', site: 'A', node: 'N', rack: 'R' }),
]

describe('emptyColumns', () => {
  it('a column with no value in any row is empty; never the first', () => {
    const out = emptyColumns(rows, shown, query())
    expect(out).toEqual(
      expect.arrayContaining([
        'role',
        'net',
        'unit',
        'used',
        'free',
        'model',
        'serial',
        'status',
      ]),
    )
    expect(out).not.toContain('name')
    expect(out).not.toContain('type')
    expect(out).not.toContain('place')
  })

  it('never hides the first column, even with no value', () => {
    const none = [row(0, {}), row(1, {})]
    expect(emptyColumns(none, shown, query())).not.toContain('name')
  })

  it('keeps an empty column the sort uses', () => {
    expect(
      emptyColumns(rows, shown, query({ sort: { key: 'model', dir: 1 } })),
    ).not.toContain('model')
  })

  it('keeps an empty column a pill uses', () => {
    const out = emptyColumns(rows, shown, query({ filters: { status: [''] } }))
    expect(out).not.toContain('status')
    // An empty pill (no values) is no filter.
    expect(
      emptyColumns(rows, shown, query({ filters: { status: [] } })),
    ).toContain('status')
  })

  it('keeps an empty column the grouping uses', () => {
    expect(emptyColumns(rows, shown, query({ group: 'role' }))).not.toContain(
      'role',
    )
  })

  it('Place is empty only when Site, Node and Rack all are; it keeps itself when one of them is sorted or filtered', () => {
    const bare = [row(0, { name: 'a' }), row(1, { name: 'b' })]
    expect(emptyColumns(bare, shown, query())).toContain('place')
    expect(
      emptyColumns(bare, shown, query({ sort: { key: 'site', dir: 1 } })),
    ).not.toContain('place')
    expect(
      emptyColumns(bare, shown, query({ filters: { node: [''] } })),
    ).not.toContain('place')
  })

  it('judges nothing when no row is listed', () => {
    expect(emptyColumns([], shown, query())).toEqual([])
  })

  it('only the columns given', () => {
    const two = COLUMNS.equipment.filter(
      (c) => c.key === 'name' || c.key === 'ip',
    )
    expect(emptyColumns(rows, two, query())).toEqual(['ip'])
  })
})

describe('emptyNote: the words under the table', () => {
  it('hidden: how many, and Show', () => {
    expect(emptyNote(['Model', 'Serial number', 'Status'], false)).toEqual({
      text: '3 empty columns hidden.',
      action: 'Show',
    })
    expect(emptyNote(['Model'], false)).toEqual({
      text: '1 empty column hidden.',
      action: 'Show',
    })
  })
  it('shown: which have no value, and Hide empty columns', () => {
    expect(emptyNote(['Model', 'Serial number', 'Status'], true)).toEqual({
      text: 'Model, Serial number and Status have no value in this list.',
      action: 'Hide empty columns',
    })
    expect(emptyNote(['Model'], true)).toEqual({
      text: 'Model has no value in this list.',
      action: 'Hide empty columns',
    })
  })
  it('nothing when no column is empty', () => {
    expect(emptyNote([], false)).toBeUndefined()
    expect(emptyNote([], true)).toBeUndefined()
  })
})
