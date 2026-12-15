import { BULK_PLAN_REFUSAL } from './bulkEdit'
import { COLUMNS, visibleColumns, DEFAULT_HIDDEN } from './columns'
import { DELETE_INSTALLED } from './disabledReason'
import { describe, expect, it } from 'vitest'
import type { Group, QueryResult } from './query'
import type { InventoryRow } from './rows'
import {
  MARGIN_ROWS,
  ROW_HEIGHT,
  barCommands,
  chosenValues,
  headFacts,
  listCommands,
  NAME_MIN,
  ONE_ROW,
  proposedChipFits,
  reasonsLine,
  rowCommands,
  deleteBatch,
  disconnectBatch,
  fitWidths,
  groupSummary,
  manyCommands,
  showsAdd,
  type ManyCommand,
  groupKey,
  menuCommands,
  metaText,
  networkChange,
  tableItems,
  visibleRange,
} from './model'

const row = (i: number): InventoryRow => ({
  key: `r${i}`,
  equipmentId: `r${i}`,
  proposed: false,
  i,
  values: {},
  raw: {},
  pieces: {},
})
const result = (over: Partial<QueryResult>): QueryResult => ({
  total: 0,
  all: [],
  rows: [],
  page: 1,
  pages: 1,
  ...over,
})

describe('metaText', () => {
  it('says there are no records', () => {
    expect(metaText(result({}))).toBe('No records.')
  })

  it('counts the page', () => {
    expect(
      metaText(result({ total: 120, rows: [row(1)], page: 2, pages: 3 })),
    ).toBe('Showing 51 to 51 of 120 records.')
    const rows = Array.from({ length: 20 }, (_, i) => row(i))
    expect(metaText(result({ total: 120, rows, page: 3, pages: 3 }))).toBe(
      'Showing 101 to 120 of 120 records.',
    )
  })

  it('counts every record when grouped, with thousands separated', () => {
    const groups: Group[] = [{ value: 'a', text: 'a', count: 1500, rows: [] }]
    expect(metaText(result({ total: 1500, groups }))).toBe(
      'Showing 1 to 1,500 of 1,500 records.',
    )
  })
})

describe('tableItems', () => {
  it('lists the page rows when not grouped', () => {
    const rows = [row(0), row(1)]
    expect(tableItems(result({ rows }), undefined, new Set())).toEqual([
      { kind: 'row', row: rows[0] },
      { kind: 'row', row: rows[1] },
    ])
  })

  it('puts a group row before its rows, and none of its rows when folded', () => {
    const groups: Group[] = [
      { value: 'A', text: 'Network A', count: 2, rows: [row(0), row(1)] },
      { value: '', text: 'No network', count: 1, rows: [row(2)] },
    ]
    const r = result({ total: 3, groups })
    const items = tableItems(r, 'net', new Set([groupKey('net', '')]))
    expect(
      items.map((i) =>
        i.kind === 'group'
          ? `g:${i.text}:${i.count}:${i.collapsed}`
          : i.row.key,
      ),
    ).toEqual(['g:Network A:2:false', 'r0', 'r1', 'g:No network:1:true'])
  })
})

describe('visibleRange', () => {
  it('shows the rows in view plus a margin', () => {
    const r = visibleRange(1000, 32 * 100, 320)
    expect(r.from).toBe(100 - MARGIN_ROWS)
    expect(r.to).toBe(100 + 10 + MARGIN_ROWS)
  })

  it('clamps to the list', () => {
    expect(visibleRange(10, 0, 3400)).toEqual({ from: 0, to: 10 })
    expect(visibleRange(0, 0, 340)).toEqual({ from: 0, to: 0 })
    expect(visibleRange(100, 99999, 340).to).toBe(100)
    expect(visibleRange(100, 99999, 340).from).toBeLessThan(100)
  })

  it('uses 32 px rows (--row)', () => {
    expect(ROW_HEIGHT).toBe(32)
  })
})

describe('chosenValues', () => {
  it('clears the pill for none or all values', () => {
    expect(chosenValues([], 3)).toEqual([])
    expect(chosenValues(['a', 'b', 'c'], 3)).toEqual([])
    expect(chosenValues(['a', 'b'], 3)).toEqual(['a', 'b'])
  })
})

describe('networkChange (D37)', () => {
  it('follows one network, none, and leaves several to the page', () => {
    expect(networkChange(['A'])).toEqual({ call: true, id: 'A' })
    expect(networkChange([])).toEqual({ call: true, id: undefined })
    expect(networkChange(['A', 'B'])).toEqual({ call: false })
  })
})

describe('barCommands', () => {
  const installed = { installed: true, canEdit: false }
  const plan = { installed: false, canEdit: true }
  const ids = (cs: { id: string }[]) => cs.map((c) => c.id)
  const cabled = { proposed: false, cableId: 'L1' }
  const free = { proposed: false }

  it('offers only the three views in Installed, and nothing that edits', () => {
    for (const list of ['equipment', 'ports', 'cables'] as const)
      expect(ids(barCommands({ list, ...installed }, cabled))).toEqual([
        'open',
        'focus',
        'phys',
      ])
  })

  it('adds Delete… on Equipment and Disconnect… on Ports and Cables in a plan', () => {
    expect(ids(barCommands({ list: 'equipment', ...plan }, free))).toEqual([
      'open',
      'focus',
      'phys',
      'delete',
    ])
    for (const list of ['ports', 'cables'] as const)
      expect(ids(barCommands({ list, ...plan }, cabled))).toEqual([
        'open',
        'focus',
        'phys',
        'disconnect',
      ])
  })

  it('disables everything with the title "Needs one row" when no row is chosen', () => {
    for (const c of barCommands({ list: 'equipment', ...plan }, undefined))
      expect(c.disabled).toBe('Needs one row')
    for (const c of barCommands({ list: 'ports', ...plan }, undefined))
      expect(c.disabled).toBe('Needs one row')
  })

  it('enables the views for a chosen row', () => {
    const [open, focus, phys] = barCommands(
      { list: 'ports', ...installed },
      free,
    )
    expect([open.disabled, focus.disabled, phys.disabled]).toEqual([
      undefined,
      undefined,
      undefined,
    ])
  })

  it('disables Delete… for a proposed row, with the reason', () => {
    const del = barCommands(
      { list: 'equipment', ...plan },
      { proposed: true },
    ).find((c) => c.id === 'delete')
    expect(del?.disabled).toBe('Use Changes to undo a proposed item')
    expect(del?.danger).toBe(true)
    const ok = barCommands({ list: 'equipment', ...plan }, free).find(
      (c) => c.id === 'delete',
    )
    expect(ok?.disabled).toBeUndefined()
  })

  it('disables Disconnect… for a row without a cable', () => {
    const find = (row: { proposed: boolean; cableId?: string }) =>
      barCommands({ list: 'ports', ...plan }, row).find(
        (c) => c.id === 'disconnect',
      )
    expect(find(free)?.disabled).toBe('Select one connected row')
    expect(find(cabled)?.disabled).toBeUndefined()
    expect(find({ proposed: true, cableId: 'L9' })?.disabled).toBeUndefined()
  })
})

describe('menuCommands', () => {
  const installed = { installed: true, canEdit: false }
  const plan = { installed: false, canEdit: true }
  const labels = (cs: { label: string }[]) => cs.map((c) => c.label)
  const cabled = { proposed: false, cableId: 'L1' }

  it('lists the Equipment items, with Delete… after a separator in a plan', () => {
    expect(
      labels(menuCommands({ list: 'equipment', ...installed }, cabled)),
    ).toEqual([
      'Open details',
      'Show on map',
      'Show in Physical',
      'View its ports',
    ])
    const inPlan = menuCommands({ list: 'equipment', ...plan }, cabled)
    expect(labels(inPlan).at(-1)).toBe('Delete…')
    expect(inPlan.at(-1)).toMatchObject({ separatorBefore: true, danger: true })
  })

  it('leaves Delete… off a proposed equipment row', () => {
    expect(
      labels(menuCommands({ list: 'equipment', ...plan }, { proposed: true })),
    ).not.toContain('Delete…')
  })

  it('lists the Ports items; Edit port details is for Installed only', () => {
    expect(
      labels(menuCommands({ list: 'ports', ...installed }, cabled)),
    ).toEqual([
      'Show in Physical',
      'Open equipment details',
      'Show equipment on map',
      'Edit port details',
    ])
    expect(labels(menuCommands({ list: 'ports', ...plan }, cabled))).toEqual([
      'Show in Physical',
      'Open equipment details',
      'Show equipment on map',
      'Disconnect…',
    ])
  })

  it('words the Cables item for its A end, and offers Disconnect… only with a cable', () => {
    expect(
      labels(menuCommands({ list: 'cables', ...installed }, cabled)),
    ).toEqual([
      'Show A end in Physical',
      'Open equipment details',
      'Show equipment on map',
    ])
    expect(
      labels(menuCommands({ list: 'ports', ...plan }, { proposed: false })),
    ).not.toContain('Disconnect…')
  })
})

/** A row with the fields the new commands read. */
const made = (
  over: Partial<InventoryRow>,
  values: Record<string, string> = {},
): InventoryRow => ({
  ...row(0),
  values,
  ...over,
})

describe('INV-10 group counts', () => {
  const ports = [made({ cableId: 'c1' }), made({ cableId: 'c2' }), made({})]

  it('says "N used · M free" on Ports, counted over the rows listed', () => {
    expect(groupSummary('ports', ports)).toBe('2 used · 1 free')
    expect(groupSummary('ports', [])).toBe('0 used · 0 free')
  })

  it('says "N ports used · M free" on Equipment', () => {
    const eq = [
      made({}, { used: '3', free: '21' }),
      made({}, { used: '0', free: '24' }),
    ]
    expect(groupSummary('equipment', eq)).toBe('3 ports used · 45 free')
  })

  it('says "NU free" on Racks and nothing on the other lists', () => {
    const racks = [made({}, { free: '7' }), made({}, { free: '12' })]
    expect(groupSummary('racks', racks)).toBe('19U free')
    for (const list of ['cables', 'problems', 'work'] as const)
      expect(groupSummary(list, ports)).toBeUndefined()
  })

  it('puts the summary on each group row of the table', () => {
    const groups: Group[] = [
      { value: 'a', text: 'AGG-03', count: 2, rows: [ports[0], ports[2]] },
    ]
    const items = tableItems(
      result({ total: 2, groups }),
      'equipment',
      new Set(),
      'ports',
    )
    expect(items[0]).toMatchObject({
      kind: 'group',
      summary: '1 used · 1 free',
    })
    const plain = tableItems(
      result({ total: 2, groups }),
      'equipment',
      new Set(),
    )
    expect(plain[0]).not.toHaveProperty('summary')
  })
})

describe('INV-08 INV-09 INV-11 the command bar of the new lists', () => {
  const plan = { installed: false, canEdit: true }
  const ids = (cs: { id: string }[]) => cs.map((c) => c.id)

  it('Racks has Show in Physical only', () => {
    const rack = made({ rackId: 'rack-1', equipmentId: '' })
    expect(barCommands({ list: 'racks', ...plan }, rack)).toEqual([
      { id: 'phys', label: 'Show in Physical' },
    ])
    expect(barCommands({ list: 'racks', ...plan }, undefined)[0].disabled).toBe(
      'Needs one row',
    )
  })

  it('Problems and the Work list have Open details and Show in Physical, and nothing that edits', () => {
    const row1 = made({ equipmentId: 'e1' })
    for (const list of ['problems', 'work'] as const) {
      const cs = barCommands({ list, ...plan }, row1)
      expect(cs.map((c) => [c.id, c.label, c.disabled])).toEqual([
        ['open', 'Open details', undefined],
        ['phys', 'Show in Physical', undefined],
      ])
    }
  })

  it('has nothing to open for a change with no equipment (a container)', () => {
    const [open, phys] = barCommands(
      { list: 'work', ...plan },
      made({ equipmentId: '' }), // no place either
    )
    expect(open.disabled).toBe('Nothing to open for this row')
    expect(phys.disabled).toBe('Nothing to open for this row')
  })

  it('turns off what a removed object cannot open, with the reason', () => {
    const gone = made({ equipmentId: 'e1', gone: true })
    for (const list of ['problems', 'work'] as const)
      for (const c of barCommands({ list, ...plan }, gone))
        expect(c.disabled).toBe('Removed in this plan: nothing to open')
    for (const item of menuCommands({ list: 'work', ...plan }, gone))
      expect(item.disabled).toBe('Removed in this plan: nothing to open')
  })

  it('opens the place of an added container', () => {
    const container = made({ equipmentId: '', place: { siteId: 's' } })
    for (const c of barCommands({ list: 'work', ...plan }, container))
      expect(c.disabled).toBeUndefined()
    for (const item of menuCommands({ list: 'work', ...plan }, container))
      expect(item.disabled).toBeUndefined()
  })

  it('offers Add in a plan on every list but Problems and the Work list', () => {
    expect(
      (
        ['equipment', 'ports', 'cables', 'racks', 'problems', 'work'] as const
      ).map(showsAdd),
    ).toEqual([true, true, true, true, false, false])
  })

  it('the ⋯ menu of the new lists', () => {
    const labels = (cs: { label: string }[]) => cs.map((c) => c.label)
    expect(
      labels(menuCommands({ list: 'racks', ...plan }, made({ rackId: 'r' }))),
    ).toEqual(['Show in Physical'])
    for (const list of ['problems', 'work'] as const)
      expect(
        labels(menuCommands({ list, ...plan }, made({ equipmentId: 'e' }))),
      ).toEqual(['Open details', 'Show in Physical'])
  })

  it('offers Connect… on a free port in a plan, not on a cabled one or in Installed', () => {
    const free = made({ equipmentId: 'e', endpointId: 'e:p1' })
    const cabled = made({ equipmentId: 'e', endpointId: 'e:p2', cableId: 'c' })
    expect(ids(menuCommands({ list: 'ports', ...plan }, free))).toContain(
      'connect',
    )
    expect(ids(menuCommands({ list: 'ports', ...plan }, cabled))).not.toContain(
      'connect',
    )
    expect(
      ids(
        menuCommands({ list: 'ports', installed: true, canEdit: false }, free),
      ),
    ).not.toContain('connect')
    expect(
      ids(menuCommands({ list: 'cables', ...plan }, cabled)),
    ).not.toContain('connect')
    const connect = menuCommands({ list: 'ports', ...plan }, free).find(
      (c) => c.id === 'connect',
    )
    expect(connect?.label).toBe('Connect…')
  })
})

describe('INV-12 INV-13 INV-15 the many-row commands', () => {
  const plan = { installed: false, canEdit: true }
  const installed = { installed: true, canEdit: false }
  const find = (cs: ManyCommand[], id: string) => cs.find((c) => c.id === id)
  const installedRow = made({
    proposed: false,
    equipmentId: 'a',
    cableId: 'c1',
  })
  const proposedRow = made({ proposed: true, equipmentId: 'b', cableId: 'c2' })

  it('Edit details… is for Equipment and Ports, on Installed and in a plan', () => {
    for (const list of ['equipment', 'ports'] as const) {
      expect(
        find(manyCommands({ list, ...installed }, [installedRow]), 'edit'),
      ).toEqual({ id: 'edit', label: 'Edit details…' })
    }
    for (const list of ['cables', 'racks', 'problems', 'work'] as const)
      expect(
        find(manyCommands({ list, ...plan }, [installedRow]), 'edit'),
      ).toBeUndefined()
  })

  it('Set model… (D51) is for Equipment on Installed and says where it works in a plan', () => {
    expect(
      find(
        manyCommands({ list: 'equipment', ...installed }, [installedRow]),
        'setModel',
      ),
    ).toEqual({ id: 'setModel', label: 'Set model…' })
    expect(
      find(manyCommands({ list: 'equipment', ...installed }, []), 'setModel')
        ?.disabled,
    ).toBe('Set model is off: select the switches to set.')
    expect(
      find(
        manyCommands({ list: 'equipment', ...plan }, [installedRow]),
        'setModel',
      )?.disabled,
    ).toBe(
      'Set model is off: a model is set on Installed, as a direct fix. Switch to Installed.',
    )
    expect(
      find(
        manyCommands({ list: 'ports', ...installed }, [installedRow]),
        'setModel',
      ),
    ).toBeUndefined()
  })

  it('Edit details… says why it is off', () => {
    const edit = (ctx: object, rows: InventoryRow[]) =>
      find(
        manyCommands({ list: 'equipment', ...(ctx as typeof plan) }, rows),
        'edit',
      )!
    expect(edit(installed, []).disabled).toBe(
      'Edit details is off: select the rows to edit.',
    )
    expect(edit(installed, []).reason).toEqual([
      { text: 'Edit details is off: select the rows to edit.' },
    ])
    const many = Array.from({ length: 501 }, () => installedRow)
    expect(edit(installed, many).disabled).toMatch(/a batch is up to 500/)
    expect(edit(plan, [proposedRow, installedRow]).disabled).toContain(
      BULK_PLAN_REFUSAL,
    )
    expect(edit(plan, [proposedRow]).disabled).toBeUndefined()
  })

  it('Delete N… is for Equipment in a plan, off when a proposed row is selected', () => {
    const del = (rows: InventoryRow[]) =>
      find(manyCommands({ list: 'equipment', ...plan }, rows), 'deleteMany')!
    expect(del([installedRow, installedRow])).toEqual({
      id: 'deleteMany',
      label: 'Delete 2…',
      danger: true,
    })
    expect(del([installedRow, proposedRow]).disabled).toContain(
      'Use Changes to undo a proposed item',
    )
    expect(del([]).disabled).toBe(
      'Delete is off: select the equipment to delete.',
    )
    expect(del([]).label).toBe('Delete…')
    // In Installed it is shown off, with the demo's sentence.
    const off = find(
      manyCommands({ list: 'equipment', ...installed }, [
        installedRow,
        installedRow,
      ]),
      'deleteMany',
    )!
    expect(off.label).toBe('Delete…')
    expect(off.disabled).toBe(DELETE_INSTALLED)
    expect(
      find(
        manyCommands({ list: 'ports', ...plan }, [installedRow]),
        'deleteMany',
      ),
    ).toBeUndefined()
  })

  it('Disconnect N… counts the distinct cables, on Ports and Cables in a plan', () => {
    const two = made({ cableId: 'c1' })
    const free = made({})
    const dis = (list: 'ports' | 'cables', rows: InventoryRow[]) =>
      find(manyCommands({ list, ...plan }, rows), 'disconnectMany')!
    expect(dis('ports', [installedRow, two, proposedRow, free])).toEqual({
      id: 'disconnectMany',
      label: 'Disconnect 2…',
      danger: true,
    })
    expect(dis('ports', [free]).disabled).toBe(
      'Disconnect is off: no selected row has a cable. Select rows with a cable.',
    )
    expect(dis('cables', []).disabled).toBe(
      'Disconnect is off: select the rows with a cable to disconnect.',
    )
    expect(
      find(
        manyCommands({ list: 'ports', ...installed }, [installedRow]),
        'disconnectMany',
      ),
    ).toBeUndefined()
    expect(
      find(
        manyCommands({ list: 'equipment', ...plan }, [installedRow]),
        'disconnectMany',
      ),
    ).toBeUndefined()
    const over = Array.from({ length: 501 }, (_, i) =>
      made({ cableId: `c${i}` }),
    )
    expect(dis('cables', over).disabled).toBe(
      'Disconnect is off: 501 cables are selected, and a batch is up to 500. Narrow the selection.',
    )
  })

  it('Print labels… is for Cables and the Work list, off only when nothing is listed', () => {
    for (const list of ['cables', 'work'] as const)
      expect(find(manyCommands({ list, ...installed }, []), 'labels')).toEqual({
        id: 'labels',
        label: 'Print labels…',
      })
    expect(
      find(manyCommands({ list: 'cables', ...installed }, [], 0), 'labels')
        ?.disabled,
    ).toBe('Print labels is off: no cable is listed. Change the filters.')
    expect(
      find(manyCommands({ list: 'ports', ...plan }, []), 'labels'),
    ).toBeUndefined()
  })

  it('builds one batch of delete_equipment, one per equipment', () => {
    const a = made({ equipmentId: 'a' })
    const b = made({ equipmentId: 'b' })
    expect(deleteBatch([a, b, a])).toEqual({
      type: 'batch',
      batch: {
        commands: [
          { type: 'delete_equipment', target: { id: 'a' } },
          { type: 'delete_equipment', target: { id: 'b' } },
        ],
      },
    })
  })

  it('builds one batch of disconnect_cable, one per cable, skipping rows without one', () => {
    const rows = [
      made({ cableId: 'c1' }),
      made({}),
      made({ cableId: 'c2' }),
      made({ cableId: 'c1' }),
    ]
    expect(disconnectBatch(rows)).toEqual({
      type: 'batch',
      batch: {
        commands: [
          { type: 'disconnect_cable', target: { id: 'c1' } },
          { type: 'disconnect_cable', target: { id: 'c2' } },
        ],
      },
    })
  })
})

describe('INV-26 Edit details on a serial-number problem', () => {
  const serial = (proposed: boolean) =>
    made({ key: 'serial:e1', equipmentId: 'e1', proposed })
  const other = made({ key: 'ip:e1', equipmentId: 'e1' })
  const pick = (cs: { id: string; disabled?: string }[]) =>
    cs.find((c) => c.id === 'editDetails')

  it('is on in Installed, in the bar and the menu', () => {
    const ctx = { list: 'problems' as const, installed: true, canEdit: false }
    expect(pick(barCommands(ctx, serial(false)))).toMatchObject({
      label: 'Edit details',
      disabled: undefined,
    })
    expect(pick(menuCommands(ctx, serial(false)))?.disabled).toBeUndefined()
  })

  it('is off in a plan on installed equipment, with the read-only reason', () => {
    const ctx = { list: 'problems' as const, installed: false, canEdit: true }
    expect(pick(barCommands(ctx, serial(false)))?.disabled).toBe(
      BULK_PLAN_REFUSAL,
    )
    expect(pick(menuCommands(ctx, serial(false)))?.disabled).toBe(
      BULK_PLAN_REFUSAL,
    )
    expect(pick(barCommands(ctx, serial(true)))?.disabled).toBeUndefined()
  })

  it("is only on that rule's rows", () => {
    const ctx = { list: 'problems' as const, installed: true, canEdit: false }
    expect(pick(barCommands(ctx, other))).toBeUndefined()
    expect(pick(menuCommands(ctx, other))).toBeUndefined()
  })
})

describe('fitWidths: the table fits its panel when it can (no column under a sticky one)', () => {
  const equipment = visibleColumns(
    'equipment',
    new Set(DEFAULT_HIDDEN.equipment),
  )
  const sum = (ws: number[]) => ws.reduce((n, w) => n + w, 0)

  it('keeps the widths when there is room, or when the room is unknown', () => {
    const own = equipment.map((c) => c.width)
    // Equipment's Name takes the spare width (below); the others keep theirs.
    expect(fitWidths(equipment, 5000).slice(1)).toEqual(own.slice(1))
    expect(fitWidths(equipment, 0)).toEqual(own)
  })

  it('narrows the text columns to fit, numbers keep their width', () => {
    // 1536×864: about 1131 px of records beside the check and ⋯ columns.
    const ws = fitWidths(equipment, 1131)
    expect(sum(ws)).toBeLessThanOrEqual(1131)
    equipment.forEach((c, i) => {
      if (c.numeric) expect(ws[i]).toBe(c.width)
      else expect(ws[i]).toBeLessThanOrEqual(c.width)
    })
  })

  it('never narrows a column below its header words or 60% of its width: then it scrolls', () => {
    const ws = fitWidths(equipment, 300)
    equipment.forEach((c, i) => {
      expect(ws[i]).toBeGreaterThanOrEqual(Math.round(c.width * 0.6))
      expect(ws[i]).toBeGreaterThanOrEqual(
        Math.min(c.width, Math.ceil(c.label.length * 6.2) + 34),
      )
    })
    expect(sum(ws)).toBeGreaterThan(300)
  })

  const lists = Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]
  const shown = (list: (typeof lists)[number]) =>
    visibleColumns(list, new Set(DEFAULT_HIDDEN[list]))

  it('every list as shown by default fits at 1536×864 (about 1131 px of records)', () => {
    for (const list of lists)
      expect(sum(fitWidths(shown(list), 1131))).toBeLessThanOrEqual(1131)
  })

  it('at 1280×720 (about 875 px) every list fits but Equipment, whose 13 columns scroll', () => {
    for (const list of lists) {
      const fits = sum(fitWidths(shown(list), 875)) <= 875
      expect([list, fits]).toEqual([list, list !== 'equipment'])
    }
  })
})

describe('two bars (D66 R8): the list commands and the row commands', () => {
  const installed = { installed: true, canEdit: false }
  const plan = { installed: false, canEdit: true }
  const ids = (cs: { id: string }[]) => cs.map((c) => c.id)
  const inst = { proposed: false }
  const prop = { proposed: true }
  const cabled = { proposed: false, cableId: 'L1' }

  it('the toolbar keeps what acts on the list', () => {
    expect(listCommands({ list: 'equipment', ...plan }, false)).toEqual([
      'add',
      'refresh',
      'csv',
      'columns',
    ])
    expect(listCommands({ list: 'problems', ...plan }, false)).toEqual([
      'refresh',
      'csv',
      'columns',
    ])
  })

  it('Print labels… is in the toolbar while nothing is ticked, then in the selection bar; only on Cables and the Work list', () => {
    expect(listCommands({ list: 'cables', ...installed }, false)).toContain(
      'labels',
    )
    expect(listCommands({ list: 'cables', ...installed }, true)).not.toContain(
      'labels',
    )
    expect(
      ids(rowCommands({ list: 'cables', ...installed }, [cabled], 3)),
    ).toContain('labels')
    for (const list of ['equipment', 'ports', 'racks', 'problems'] as const) {
      expect(listCommands({ list, ...plan }, false)).not.toContain('labels')
      expect(ids(rowCommands({ list, ...plan }, [inst], 3))).not.toContain(
        'labels',
      )
    }
  })

  it('rows ticked but all hidden by filters: Print labels… leaves the toolbar too, never two of it', () => {
    // `ticking` is any ticked row, listed or hidden; the selection bar then
    // shows the count and Clear (and its commands only for listed rows).
    expect(listCommands({ list: 'cables', ...installed }, true)).not.toContain(
      'labels',
    )
    expect(listCommands({ list: 'work', ...plan }, true)).not.toContain(
      'labels',
    )
  })

  it('the row commands on Equipment, one row and two, in a plan', () => {
    expect(
      ids(rowCommands({ list: 'equipment', ...plan }, [inst], 16)),
    ).toEqual(['open', 'focus', 'phys', 'delete', 'edit', 'setModel'])
    const two = rowCommands({ list: 'equipment', ...plan }, [inst, inst], 16)
    expect(ids(two)).toEqual([
      'open',
      'focus',
      'phys',
      'edit',
      'setModel',
      'deleteMany',
    ])
    expect(two.find((c) => c.id === 'deleteMany')?.label).toBe('Delete 2…')
    for (const id of ['open', 'focus', 'phys'])
      expect(two.find((c) => c.id === id)?.disabled).toBe(ONE_ROW)
  })

  it('the row commands on Installed: Delete… stays, off, with its reason', () => {
    const cs = rowCommands({ list: 'equipment', ...installed }, [inst], 16)
    expect(ids(cs)).toEqual([
      'open',
      'focus',
      'phys',
      'edit',
      'setModel',
      'deleteMany',
    ])
    expect(cs.find((c) => c.id === 'deleteMany')?.disabled).toBe(
      DELETE_INSTALLED,
    )
  })

  it('the reasons line for one row', () => {
    const cs = rowCommands({ list: 'equipment', ...plan }, [inst], 16)
    expect(reasonsLine(cs, 1)).toBe(
      `Edit details is off: the selection holds installed rows. ${BULK_PLAN_REFUSAL}. Set model is off: a model is set on Installed, as a direct fix. Switch to Installed.`,
    )
    // Nothing off: no line.
    expect(
      reasonsLine(rowCommands({ list: 'ports', ...installed }, [cabled], 3), 1),
    ).toBe('')
  })

  it('the reasons line for two rows says which commands need one row', () => {
    const cs = rowCommands({ list: 'equipment', ...plan }, [prop, prop], 16)
    expect(reasonsLine(cs, 2)).toBe(
      'Set model is off: a model is set on Installed, as a direct fix. Switch to Installed. Delete is off: the selection holds equipment this plan adds. Use Changes to undo a proposed item. Open details, Show on map and Show in Physical need one row.',
    )
    const racks = rowCommands({ list: 'racks', ...plan }, [inst, inst], 8)
    expect(reasonsLine(racks, 2)).toBe('Show in Physical needs one row.')
  })

  it('a one-row command off for its own reason says so in the line', () => {
    const cs = rowCommands({ list: 'equipment', ...plan }, [prop], 16)
    expect(reasonsLine(cs, 1)).toContain(
      'Delete is off: use Changes to undo a proposed item.',
    )
  })

  it('the Proposed chip shows when the Name column is 280 px or wider', () => {
    expect(proposedChipFits(279)).toBe(false)
    expect(proposedChipFits(280)).toBe(true)
  })

  it('the name never shrinks below 120 px', () => {
    expect(NAME_MIN).toBe(120)
    const ws = fitWidths(COLUMNS.equipment, 200)
    expect(ws[0]).toBeGreaterThanOrEqual(120)
  })

  it('the page head facts: the list count, and in a plan the proposed', () => {
    const rows = [row(1), { ...row(2), proposed: true }, row(3)]
    expect(headFacts('equipment', rows, false)).toEqual([
      { value: '3', label: 'equipment' },
    ])
    expect(headFacts('equipment', rows, true)).toEqual([
      { value: '3', label: 'equipment' },
      { value: '1', label: 'proposed' },
    ])
    expect(headFacts('cables', rows, false)).toEqual([
      { value: '3', label: 'cables' },
    ])
  })
})

describe('fitWidths: Name takes the spare width (D66 R8)', () => {
  const equipment = visibleColumns(
    'equipment',
    new Set(DEFAULT_HIDDEN.equipment),
  )
  const sum = (ws: number[]) => ws.reduce((n, w) => n + w, 0)
  it('the growing column (Name) takes the room left; the others keep theirs', () => {
    const own = equipment.map((c) => c.width)
    const ws = fitWidths(equipment, sum(own) + 150)
    expect(ws[0]).toBe(own[0] + 150)
    expect(ws.slice(1)).toEqual(own.slice(1))
  })
  it('a list with no growing column keeps its widths', () => {
    const cables = visibleColumns('cables', new Set())
    const own = cables.map((c) => c.width)
    expect(fitWidths(cables, sum(own) + 150)).toEqual(own)
  })
})

describe('M7 T6: the commands by role', () => {
  const VIEWER = 'Viewers can look and trace; ask an Admin for Planner access.'
  const WAITING =
    "Pat Planner's draft waits for approval. Only Pat Planner can change it now."
  const viewerInstalled = {
    installed: true,
    canEdit: false,
    fixWhy: VIEWER,
  }
  const lockedPlan = {
    installed: false,
    canEdit: false,
    planWhy: WAITING,
  }
  const one = { ...row(1), cableId: 'c1' }
  const free = { ...row(2), cableId: undefined }

  it('on Installed, a Viewer’s Edit details… and Set model… are off with the reason', () => {
    const cmds = manyCommands({ list: 'equipment', ...viewerInstalled }, [
      row(1),
    ])
    expect(cmds.find((c) => c.id === 'edit')?.disabled).toBe(VIEWER)
    expect(cmds.find((c) => c.id === 'setModel')?.disabled).toBe(VIEWER)
  })

  it('on Installed, a Viewer’s Edit port details is off with the reason', () => {
    const item = menuCommands({ list: 'ports', ...viewerInstalled }, free).find(
      (c) => c.id === 'editport',
    )
    expect(item?.disabled).toBe(VIEWER)
  })

  it('on a serial-number problem, a Viewer’s Edit details is off', () => {
    const serial = { ...row(3), key: 'serial:s1', equipmentId: 's1' }
    const item = menuCommands(
      { list: 'problems', ...viewerInstalled },
      serial,
    ).find((c) => c.id === 'editDetails')
    expect(item?.disabled).toBe(VIEWER)
  })

  it('in a draft that may not be changed, Delete N… and Disconnect N… stay, off with the reason', () => {
    const equipment = manyCommands({ list: 'equipment', ...lockedPlan }, [
      row(1),
      row(2),
    ])
    expect(equipment.find((c) => c.id === 'deleteMany')?.disabled).toBe(WAITING)
    expect(equipment.find((c) => c.id === 'edit')?.disabled).toBe(WAITING)
    const cables = manyCommands({ list: 'cables', ...lockedPlan }, [one])
    expect(cables.find((c) => c.id === 'disconnectMany')?.disabled).toBe(
      WAITING,
    )
  })

  it('in such a draft, the row menu and the bar keep Delete…, Connect… and Disconnect…, off', () => {
    expect(
      menuCommands({ list: 'equipment', ...lockedPlan }, row(1)).find(
        (c) => c.id === 'delete',
      )?.disabled,
    ).toBe(WAITING)
    const ports = menuCommands({ list: 'ports', ...lockedPlan }, free)
    expect(ports.find((c) => c.id === 'connect')?.disabled).toBe(WAITING)
    expect(
      menuCommands({ list: 'cables', ...lockedPlan }, one).find(
        (c) => c.id === 'disconnect',
      )?.disabled,
    ).toBe(WAITING)
    expect(
      barCommands({ list: 'equipment', ...lockedPlan }, row(1)).find(
        (c) => c.id === 'delete',
      )?.disabled,
    ).toBe(WAITING)
    expect(
      barCommands({ list: 'cables', ...lockedPlan }, one).find(
        (c) => c.id === 'disconnect',
      )?.disabled,
    ).toBe(WAITING)
  })

  it('a recorded plan (no reason) still hides them, as before', () => {
    const recorded = {
      list: 'equipment' as const,
      installed: false,
      canEdit: false,
    }
    expect(menuCommands(recorded, row(1)).some((c) => c.id === 'delete')).toBe(
      false,
    )
  })
})
