import { describe, expect, it } from 'vitest'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { facetCounts, menuCounts, pillText } from './facets'
import type { InventoryList } from './columns'
import type { Query } from './query'
import { buildRows, type InventoryRow } from './rows'

const snapshot = acceptanceSnapshot()
const rows = buildRows(
  snapshot,
  indexSnapshot(snapshot),
  new Set(snapshot.equipment.map((e) => e.id)),
  new Set(snapshot.links.map((l) => l.id)),
)

const query = (over: Partial<Query> = {}): Query => ({
  search: '',
  filters: {},
  sort: { key: 'name', dir: 1 },
  collapsed: new Set(),
  page: 1,
  ...over,
})

/** A hand-made equipment row: a site, a role and a network. */
const row = (
  i: number,
  site: string,
  role: string,
  net = '',
): InventoryRow => ({
  key: `r${i}`,
  equipmentId: `r${i}`,
  proposed: false,
  i,
  values: { name: `SW-${i}`, site, role, net },
  raw: { net },
  pieces: {},
})

const counted = (f: ReturnType<typeof facetCounts>) =>
  f.map((x) => [x.value, x.count])

describe('facetCounts', () => {
  const made = [
    row(0, 'Main Campus', 'Access', 'A'),
    row(1, 'Main Campus', 'Access', 'A'),
    row(2, 'Main Campus', 'Backbone', 'A'),
    row(3, 'DR Site', 'Access', 'B'),
    row(4, 'Lab', 'Backbone', 'B'),
  ]

  it('counts each value under the other filters, zero values last', () => {
    const f = facetCounts(
      made,
      'equipment',
      query({ filters: { role: ['Access'] } }),
      'site',
    )
    expect(counted(f)).toEqual([
      ['DR Site', 1],
      ['Main Campus', 2],
      ['Lab', 0],
    ])
  })

  it('leaves out the column’s own filter', () => {
    const f = facetCounts(
      made,
      'equipment',
      query({ filters: { site: ['Lab'] } }),
      'site',
    )
    expect(counted(f)).toEqual([
      ['DR Site', 1],
      ['Lab', 1],
      ['Main Campus', 3],
    ])
  })

  it('applies the header network, but not to the Network column itself', () => {
    expect(
      counted(facetCounts(made, 'equipment', query(), 'site', 'B')),
    ).toEqual([
      ['DR Site', 1],
      ['Lab', 1],
      ['Main Campus', 0],
    ])
    expect(
      counted(
        facetCounts(
          made,
          'equipment',
          query({ filters: { net: ['B'] } }),
          'net',
          'B',
        ),
      ),
    ).toEqual([
      ['A', 3],
      ['B', 2],
    ])
  })

  it('counts the search too', () => {
    const f = facetCounts(made, 'equipment', query({ search: 'sw-4' }), 'role')
    expect(counted(f)).toEqual([
      ['Backbone', 1],
      ['Access', 0],
    ])
  })

  it('labels a value as a name and the empty value in words', () => {
    const f = facetCounts(
      [...made, row(5, '', 'Access')],
      'equipment',
      query(),
      'net',
    )
    expect(f.map((x) => x.label)).toEqual([
      [{ name: 'A' }],
      [{ name: 'B' }],
      [{ text: 'No network' }],
    ])
  })

  it('sorts Hebrew values by the collator and keeps each a name piece', () => {
    const he = [
      row(0, 'בניין ב', 'Access'),
      row(1, 'בניין א', 'Access'),
      row(2, 'Main Campus', 'Access'),
    ]
    const f = facetCounts(he, 'equipment', query(), 'site')
    const collator = new Intl.Collator(undefined, { numeric: true })
    const expected = ['בניין ב', 'בניין א', 'Main Campus'].sort(
      collator.compare,
    )
    expect(f.map((x) => x.value)).toEqual(expected)
    expect(f.find((x) => x.value === 'בניין א')?.label).toEqual([
      { name: 'בניין א' },
    ])
  })

  it('counts a list-valued field once per value (an equipment on two networks)', () => {
    const f = facetCounts(rows.equipment, 'equipment', query(), 'net')
    const total = f.reduce((n, x) => n + x.count, 0)
    expect(total).toBeGreaterThanOrEqual(rows.equipment.length)
  })

  it('never applies the header network to a list without a Network column', () => {
    const f = facetCounts(rows.racks, 'racks', query(), 'site', 'A')
    expect(f.reduce((n, x) => n + x.count, 0)).toBe(rows.racks.length)
  })
})

describe('pillText', () => {
  it('reads "Site: Main Campus" for one value', () => {
    expect(pillText('Site', [{ value: 'Main', text: 'Main Campus' }])).toEqual([
      { text: 'Site: ' },
      { name: 'Main Campus' },
    ])
  })

  it('adds "+N" for more values', () => {
    expect(
      pillText('Site', [
        { value: 'M', text: 'Main Campus' },
        { value: 'D', text: 'DR Site' },
        { value: 'L', text: 'Lab' },
      ]),
    ).toEqual([{ text: 'Site: ' }, { name: 'Main Campus' }, { text: ' +2' }])
  })

  it('words the empty value as text, not a name', () => {
    expect(pillText('Network', [{ value: '', text: 'No network' }])).toEqual([
      { text: 'Network: ' },
      { text: 'No network' },
    ])
  })

  it('is the label alone with no value', () => {
    expect(pillText('Site', [])).toEqual([{ text: 'Site' }])
  })
})

describe('menuCounts', () => {
  const lists = (over: Partial<Record<InventoryList, Query>> = {}) =>
    ({
      equipment: query(),
      ports: query({ sort: { key: 'equipment', dir: 1 } }),
      cables: query({ sort: { key: 'id', dir: 1 } }),
      racks: query({ sort: { key: 'rack', dir: 1 } }),
      problems: query({ sort: { key: 'problem', dir: 1 } }),
      work: query({ sort: { key: 'n', dir: 1 } }),
      ...over,
    }) as Record<InventoryList, Query>
  const rowsOf = (l: InventoryList) => (l === 'work' ? [] : rows[l])
  const under = (id: string) => (r: InventoryRow) =>
    (r.lists?.net ?? [r.raw.net ?? '']).includes(id)

  it('counts every row with no network and no filter', () => {
    const c = menuCounts(rowsOf, lists(), 'equipment', undefined)
    expect(c.equipment).toBe(rows.equipment.length)
    expect(c.ports).toBe(rows.ports.length)
    expect(c.racks).toBe(rows.racks.length)
  })

  it('follows Network A on the lists that have a network', () => {
    const c = menuCounts(
      rowsOf,
      lists({ equipment: query({ filters: { net: ['A'] } }) }),
      'equipment',
      'A',
    )
    expect(c.equipment).toBe(rows.equipment.filter(under('A')).length)
    expect(c.ports).toBe(rows.ports.filter(under('A')).length)
    expect(c.cables).toBe(rows.cables.filter(under('A')).length)
    expect(c.equipment).toBeLessThan(rows.equipment.length)
    // Racks and Problems have no network: Network A leaves them whole.
    expect(c.racks).toBe(rows.racks.length)
    expect(c.problems).toBe(rows.problems.length)
  })

  it('follows each list’s own filters and the current list as shown', () => {
    const c = menuCounts(
      rowsOf,
      lists({
        equipment: query({ filters: { net: ['A'], role: ['Access'] } }),
        ports: query({
          sort: { key: 'equipment', dir: 1 },
          filters: { equipment: ['EDGE-17'] },
        }),
      }),
      'equipment',
      'A',
    )
    expect(c.equipment).toBe(
      rows.equipment.filter((r) => under('A')(r) && r.values.role === 'Access')
        .length,
    )
    expect(c.ports).toBe(
      rows.ports.filter(
        (r) => under('A')(r) && r.values.equipment === 'EDGE-17',
      ).length,
    )
  })

  it('keeps a list’s several networks when the header has none', () => {
    const c = menuCounts(
      rowsOf,
      lists({
        ports: query({
          sort: { key: 'equipment', dir: 1 },
          filters: { net: ['A', 'B'] },
        }),
        cables: query({ sort: { key: 'id', dir: 1 }, filters: { net: ['A'] } }),
      }),
      'equipment',
      undefined,
    )
    expect(c.ports).toBe(
      rows.ports.filter((r) => under('A')(r) || under('B')(r)).length,
    )
    // One network left on another list follows the header: none.
    expect(c.cables).toBe(rows.cables.length)
  })
})
