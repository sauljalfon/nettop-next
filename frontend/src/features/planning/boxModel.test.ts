import { describe, expect, it } from 'vitest'
import type { Equipment, Rack, SwitchModel } from '../../shared/types'
import {
  boxFit,
  buildBox,
  firstFit,
  halfChoice,
  halfHint,
  otherHalfName,
  maxHowMany,
  unitHalves,
  startHeight,
  occupiedUnits,
  startName,
  unusedName,
  whereText,
  type BoxValues,
} from './boxModel'

const eq = (
  id: string,
  name: string,
  unit: number,
  over: Partial<Equipment> = {},
): Equipment => ({
  id,
  name,
  kind: 'switch',
  role: 'access',
  rackId: 'r1',
  unit,
  height: 1,
  ...over,
})
const racks: Rack[] = [
  { id: 'r1', nodeId: 'n1', name: 'Rack A03', units: 24 },
  { id: 'r2', nodeId: 'n1', name: 'Rack A04', units: 24 },
  { id: 'r3', nodeId: 'n2', name: 'Rack B01', units: 24 },
]
const model: SwitchModel = {
  id: 'model-1',
  name: 'C9300-48P',
  manufacturer: 'Cisco',
  height: 1,
  portGroups: [
    { count: 48, names: 'Gi1/0/{n}', start: 1 },
    { count: 4, names: 'Te1/1/{n}', start: 1 },
  ],
}
const values: BoxValues = {
  name: 'EDGE-33',
  count: '1',
  role: 'access',
  networkId: 'net-a',
  positions: '24',
  rows: '12',
  height: '4',
  itemText: '',
  half: false,
  side: 'left',
  networkIds: ['net-a'],
  deviceText: '',
}
const rack = { id: 'r1', units: 24 }

describe('where the box puts things', () => {
  it('occupiedUnits counts every unit of a tall equipment, in its rack only', () => {
    const list = [
      eq('a', 'A', 3, { height: 2 }),
      eq('b', 'B', 9, { rackId: 'r2' }),
    ]
    expect([...occupiedUnits(list, 'r1')].sort()).toEqual([3, 4])
  })

  it('firstFit is the top of the lowest free run, undefined when none', () => {
    expect(firstFit(new Set([1, 2]), 6, 2)).toBe(4)
    expect(firstFit(new Set(), 6, 1)).toBe(1)
    expect(firstFit(new Set([2, 4, 6]), 6, 2)).toBeUndefined()
  })

  it('boxFit refuses in words when the stack does not fit', () => {
    const fit = boxFit(new Set([8]), rack, 10, 1, 4)
    expect(fit).toEqual({
      error:
        'Not enough free units below U10 for 4 × 1U. Choose fewer or a higher unit.',
    })
    expect(boxFit(new Set([8]), rack, 10, 1, 2)).toEqual({ lowest: [10, 9] })
  })

  it('an HDF or a rack item has no How many: the refusal talks of its height only', () => {
    expect(boxFit(new Set([3]), rack, 5, 4, 1, false)).toEqual({
      error:
        'Not enough free units below U5 for 4U. Choose a lower height or a higher unit.',
    })
    expect(boxFit(new Set([9]), rack, 10, 2, 1)).toEqual({
      error: 'Not enough free units below U10 for 2U. Choose a higher unit.',
    })
  })

  it('startHeight keeps the wanted height when it fits, else the largest that does, 1 at least', () => {
    expect(startHeight(new Set([3]), rack, 5, 4)).toBe(2)
    expect(startHeight(new Set(), rack, 5, 4)).toBe(4)
    expect(startHeight(new Set([4]), rack, 5, 4)).toBe(1)
    expect(startHeight(new Set([5]), rack, 5, 4)).toBe(1)
  })

  it('whereText names the units, low to high with one U (D61 Q6)', () => {
    expect(whereText([10], 1)).toBe('U10')
    expect(whereText([10, 9, 8], 1)).toBe('U8–10')
    expect(whereText([7], 4)).toBe('U7–10')
    expect(whereText([5, 3], 2)).toBe('U3–6')
    expect(whereText([], 1)).toBeUndefined()
  })
  it('M5d 4a whereText names the half', () => {
    expect(whereText([7], 1, ['right'])).toBe('U7 right')
    expect(whereText([7, 7], 1, ['left', 'right'])).toBe('U7')
  })
})

describe('the name the box starts with', () => {
  const list = [
    eq('a', 'EDGE-31', 1),
    eq('b', 'EDGE-32', 2, { rackId: 'r2' }),
    eq('c', 'AGG-40', 3, { role: 'aggregation' }),
    eq('d', 'EDGE-99', 4, { rackId: 'r3' }),
  ]
  it('continues the node’s switches of the chosen role', () => {
    const ctx = { equipment: list, racks, rackId: 'r1' }
    expect(startName({ type: 'model', modelId: 'm' }, ctx)).toBe('EDGE-33')
    expect(
      startName(
        { type: 'model', modelId: 'm' },
        { ...ctx, role: 'aggregation' },
      ),
    ).toBe('AGG-41')
  })
  it('adding several, the whole series is free: ×3 starts after a taken name in it', () => {
    // EDGE-21 would give EDGE-21, EDGE-22, EDGE-23; EDGE-22 is a router's.
    const equipment = [
      eq('a', 'EDGE-20', 1),
      eq('r', 'EDGE-22', 2, { role: 'backbone', deviceType: 'router' }),
    ]
    const ctx = { equipment, racks, rackId: 'r1' }
    expect(startName({ type: 'model', modelId: 'm' }, ctx)).toBe('EDGE-21')
    expect(
      startName({ type: 'model', modelId: 'm' }, { ...ctx, count: 3 }),
    ).toBe('EDGE-23')
    expect(unusedName('EDGE-21', equipment, 3)).toBe('EDGE-23')
  })
  it('never suggests a name already used by any equipment, whatever its role or type', () => {
    // A router (stored as backbone) took EDGE-21 after the access switch EDGE-20.
    const equipment = [
      eq('a', 'EDGE-20', 1),
      eq('r', 'EDGE-21', 2, { role: 'backbone', deviceType: 'router' }),
    ]
    const ctx = { equipment, racks, rackId: 'r1' }
    // A server (an access device) continues the access names and skips EDGE-21.
    expect(startName({ type: 'model', modelId: 'm' }, ctx)).toBe('EDGE-22')
    // A name taken in another node (or any case) is skipped too.
    const elsewhere = [
      eq('a', 'EDGE-31', 1),
      eq('x', 'edge-32', 4, { rackId: 'r3' }),
      eq('y', 'EDGE-33', 4, { rackId: 'r3', kind: 'panel' }),
    ]
    expect(
      startName(
        { type: 'model', modelId: 'm' },
        { equipment: elsewhere, racks, rackId: 'r1' },
      ),
    ).toBe('EDGE-34')
    // A panel too.
    expect(
      startName(
        { type: 'panel' },
        {
          equipment: [
            eq('p', 'PP-01', 1, { kind: 'panel' }),
            eq('q', 'PP-02', 2, { role: 'backbone' }),
          ],
          racks,
          rackId: 'r1',
        },
      ),
    ).toBe('PP-03')
  })
  it('is empty with nothing to continue from', () => {
    expect(
      startName({ type: 'panel' }, { equipment: list, racks, rackId: 'r1' }),
    ).toBe('')
  })
  it('a rack item is named by its type, place and unit', () => {
    expect(
      startName(
        { type: 'rack_item', itemType: 'ups' },
        {
          equipment: [],
          racks,
          rackId: 'r1',
          nodeName: 'Building A',
          rackName: 'Rack A03',
          unit: 4,
        },
      ),
    ).toBe('UPS Building A Rack A03 U4')
  })
})

describe('buildBox', () => {
  const base = {
    item: { type: 'model', modelId: 'model-1' } as const,
    model,
    rack,
    top: 10,
    occupied: new Set<number>(),
    taken: new Set<string>(),
  }
  it('a series of switches: one add_equipment each with the model’s ports and details', () => {
    const built = buildBox({ ...base, values: { ...values, count: '2' } })
    if ('error' in built) throw new Error(built.error)
    expect(built.names).toEqual(['EDGE-33', 'EDGE-34'])
    expect(built.commands).toHaveLength(2)
    expect(built.commands[0]).toMatchObject({
      type: 'add_equipment',
      equipment: {
        name: 'EDGE-33',
        unit: 10,
        networkId: 'net-a',
        details: { manufacturer: 'Cisco', model: 'C9300-48P' },
      },
    })
    expect(built.commands[1]).toMatchObject({
      equipment: { name: 'EDGE-34', unit: 9 },
    })
  })
  it('refuses a missing network, name, a taken name, a bad count and a model that is gone', () => {
    const err = (over: Partial<Parameters<typeof buildBox>[0]>, v = {}) =>
      (
        buildBox({ ...base, ...over, values: { ...values, ...v } }) as {
          error: string
        }
      ).error
    expect(err({}, { networkId: '' })).toBe('Choose its network.')
    expect(err({}, { name: ' ' })).toBe('Give it a name.')
    expect(err({ taken: new Set(['edge-34']) }, { count: '2' })).toBe(
      'EDGE-34 is already taken.',
    )
    expect(err({}, { count: '13' })).toBe('How many: 1 to 12.')
    expect(err({ model: undefined })).toBe('This model is gone.')
    expect(err({ occupied: new Set([9]) }, { count: '2' })).toContain(
      'Not enough free units below U10',
    )
  })
  it('a panel: positions and a series, 1U each, passive', () => {
    const built = buildBox({
      ...base,
      item: { type: 'panel' },
      model: undefined,
      values: { ...values, name: 'PNL-1', count: '2', positions: '12' },
    })
    if ('error' in built) throw new Error(built.error)
    expect(built.commands[1]).toMatchObject({
      type: 'add_equipment',
      equipment: {
        name: 'PNL-2',
        kind: 'panel',
        role: 'passive',
        unit: 9,
        portCount: 12,
      },
    })
    expect(
      (
        buildBox({
          ...base,
          item: { type: 'panel' },
          values: { ...values, positions: '49' },
        }) as { error: string }
      ).error,
    ).toContain('between 1 and 48')
  })
  it('an HDF: one add_hdf whose lowest unit is under the clicked one', () => {
    const built = buildBox({
      ...base,
      item: { type: 'hdf' },
      model: undefined,
      values: { ...values, name: 'HDF-1', rows: '12', height: '4' },
    })
    if ('error' in built) throw new Error(built.error)
    expect(built.commands).toEqual([
      {
        type: 'add_hdf',
        hdf: { name: 'HDF-1', rackId: 'r1', unit: 7, height: 4, rows: 12 },
      },
    ])
    expect(
      (
        buildBox({
          ...base,
          item: { type: 'hdf' },
          values: { ...values, rows: '33' },
        }) as { error: string }
      ).error,
    ).toContain('Rows')
  })
  it('a rack item: no ports, no network; an Other needs its text', () => {
    const item = { type: 'rack_item', itemType: 'other' } as const
    expect(
      (
        buildBox({
          ...base,
          item,
          values: { ...values, name: 'KVM', height: '1' },
        }) as {
          error: string
        }
      ).error,
    ).toContain('Say what it is')
    const built = buildBox({
      ...base,
      item,
      values: { ...values, name: 'KVM', height: '2', itemText: 'KVM switch' },
    })
    if ('error' in built) throw new Error(built.error)
    expect(built.commands[0]).toMatchObject({
      equipment: {
        kind: 'rack_item',
        role: 'none',
        unit: 9,
        height: 2,
        details: { itemType: 'other', itemText: 'KVM switch' },
      },
    })
  })
})

describe('halves in the box', () => {
  const free = { whole: false, left: false, right: false }
  const base = {
    item: { type: 'model', modelId: 'model-1' } as const,
    model,
    rack,
    top: 5,
    occupied: new Set<number>(),
    taken: new Set<string>(),
  }
  const built = (over: object, v: Partial<BoxValues> = {}) => {
    const b = buildBox({
      ...base,
      ...over,
      values: { ...values, ...v },
    } as Parameters<typeof buildBox>[0])
    if ('error' in b) throw new Error(b.error)
    return b
  }
  const eqs = (b: ReturnType<typeof built>) =>
    b.commands.map(
      (c) => (c as unknown as { equipment: Record<string, unknown> }).equipment,
    )

  it('unitHalves says which halves of a unit are taken', () => {
    const list = [
      eq('a', 'A', 5, { half: 'right' }),
      eq('b', 'B', 6),
      eq('c', 'C', 8, { height: 2 }),
    ]
    expect(unitHalves(list, 'r1', 5)).toEqual({
      whole: false,
      left: false,
      right: true,
    })
    expect(unitHalves(list, 'r1', 6)).toEqual({
      whole: true,
      left: false,
      right: false,
    })
    expect(unitHalves(list, 'r1', 9)).toEqual({
      whole: true,
      left: false,
      right: false,
    })
    expect(unitHalves(list, 'r1', 4)).toEqual(free)
  })

  it('with both halves free, Half width starts on the left and can be turned on', () => {
    expect(halfChoice(free)).toEqual({
      on: false,
      side: 'left',
      fixed: false,
      canTurnOn: true,
    })
  })
  it('from a free right half, Half width is on and fixed on the right', () => {
    expect(
      halfChoice({ whole: false, left: true, right: false }, 'right'),
    ).toEqual({
      on: true,
      side: 'right',
      fixed: true,
      canTurnOn: true,
    })
  })
  it('opened from a free half whose other half has since been freed, Half width is no longer fixed', () => {
    expect(halfChoice(free, 'right')).toMatchObject({
      on: true,
      side: 'right',
      fixed: false,
    })
  })
  it('a unit with one free half takes the free one', () => {
    expect(
      halfChoice({ whole: false, left: true, right: false }),
    ).toMatchObject({ side: 'right' })
  })

  it('Half width on with both halves free is the left half by default', () => {
    const b = built({ halves: free }, { half: true, side: 'left' })
    expect(eqs(b)).toHaveLength(1)
    expect(eqs(b)[0]).toMatchObject({ unit: 5, half: 'left' })
  })
  it('opened from a free right half it adds on the right', () => {
    const b = built(
      { halves: { whole: false, left: true, right: false } },
      { half: true, side: 'right' },
    )
    expect(eqs(b)[0]).toMatchObject({ unit: 5, half: 'right' })
  })
  it('How many 2 with Half width fills the left and the right half of one unit', () => {
    const b = built({ halves: free }, { half: true, side: 'left', count: '2' })
    expect(eqs(b).map((e) => [e.unit, e.half, e.name])).toEqual([
      [5, 'left', 'EDGE-33'],
      [5, 'right', 'EDGE-34'],
    ])
  })
  it('refuses a half that is taken and two on a unit that has one taken', () => {
    const one = { whole: false, left: true, right: false }
    const err = (v: Partial<BoxValues>) =>
      (
        buildBox({
          ...base,
          halves: one,
          values: { ...values, half: true, ...v },
        }) as {
          error: string
        }
      ).error
    expect(err({ side: 'left' })).toBe('U5 has no free left half.')
    expect(err({ side: 'right', count: '2' })).toBe(
      'U5 needs both halves free for 2 devices.',
    )
    expect(err({ side: 'right', count: '3' })).toBe(
      'How many: 1 or 2 on halves of one unit.',
    )
  })
  it('a whole device is refused on a unit with a half taken', () => {
    const err = (
      buildBox({ ...base, occupied: new Set([5]), values }) as { error: string }
    ).error
    expect(err).toContain('Not enough free units below U5')
  })
})

describe('typed devices in the box', () => {
  const typed = (deviceType: SwitchModel['deviceType'], over: object = {}) => ({
    item: { type: 'model', modelId: 'model-1' } as const,
    model: { ...model, deviceType },
    rack,
    top: 10,
    occupied: new Set<number>(),
    taken: new Set<string>(),
    values,
    ...over,
  })
  const first = (b: ReturnType<typeof buildBox>) => {
    if ('error' in b) throw new Error(b.error)
    return (b.commands[0] as unknown as { equipment: Record<string, unknown> })
      .equipment
  }
  it('a router with no network ticked is refused in these words', () => {
    const b = buildBox(
      typed('router', { values: { ...values, networkIds: [], networkId: '' } }),
    )
    expect(b).toEqual({ error: 'Tick at least one network.' })
  })
  it('a router with two ticks sends both networks', () => {
    const e = first(
      buildBox(
        typed('router', {
          values: { ...values, networkIds: ['net-a', 'net-b'] },
        }),
      ),
    )
    expect(e).toMatchObject({
      deviceType: 'router',
      role: 'backbone',
      networkIds: ['net-a', 'net-b'],
    })
  })
  it('a firewall needs a tick too', () => {
    expect(
      buildBox(typed('firewall', { values: { ...values, networkIds: [] } })),
    ).toEqual({ error: 'Tick at least one network.' })
  })
  it('a server is on the one network chosen', () => {
    expect(first(buildBox(typed('server')))).toMatchObject({
      deviceType: 'server',
      role: 'access',
      networkId: 'net-a',
    })
    expect(
      buildBox(typed('server', { values: { ...values, networkId: '' } })),
    ).toEqual({
      error: 'Choose its network.',
    })
  })
  it('an Other device sends what it is, and is refused without it', () => {
    expect(
      first(
        buildBox(
          typed('other', {
            values: { ...values, deviceText: ' Wireless controller ' },
          }),
        ),
      ),
    ).toMatchObject({ deviceType: 'other', deviceText: 'Wireless controller' })
    expect(buildBox(typed('other'))).toEqual({
      error:
        'Say what it is: an Other device needs a short text (1–100 characters).',
    })
  })
  it('a Lancast is a passive panel of converters, one to sixteen', () => {
    const lc = {
      ...typed('switch'),
      item: { type: 'lancast' } as const,
      model: undefined,
    }
    const e = first(buildBox({ ...lc, values: { ...values, positions: '4' } }))
    expect(e).toMatchObject({
      kind: 'panel',
      deviceType: 'lancast',
      role: 'passive',
      portCount: 4,
    })
    expect(buildBox({ ...lc, values: { ...values, positions: '17' } })).toEqual(
      {
        error: 'Converters must be between 1 and 16.',
      },
    )
  })
})

describe('halves on every kind of item', () => {
  const free = { whole: false, left: false, right: false }
  const eqs = (b: ReturnType<typeof buildBox>) => {
    if ('error' in b) throw new Error(b.error)
    return b.commands.map(
      (c) => (c as unknown as { equipment: Record<string, unknown> }).equipment,
    )
  }
  const base = {
    rack,
    top: 5,
    occupied: new Set<number>(),
    taken: new Set<string>(),
    halves: free,
  }
  it('a 1U rack item with Half width on the right sends half right', () => {
    const b = buildBox({
      ...base,
      item: { type: 'rack_item', itemType: 'ups' },
      values: {
        ...values,
        name: 'UPS-9',
        height: '1',
        half: true,
        side: 'right',
      },
    })
    expect(eqs(b)[0]).toMatchObject({
      kind: 'rack_item',
      unit: 5,
      half: 'right',
    })
  })
  it('a rack item taller than 1U never has a half', () => {
    const b = buildBox({
      ...base,
      item: { type: 'rack_item', itemType: 'ups' },
      values: {
        ...values,
        name: 'UPS-9',
        height: '2',
        half: true,
        side: 'right',
      },
    })
    expect(eqs(b)[0]).not.toHaveProperty('half')
  })
  it('a panel and a Lancast carry their halves, and two of them take both', () => {
    for (const item of [{ type: 'panel' }, { type: 'lancast' }] as const) {
      const one = eqs(
        buildBox({
          ...base,
          item,
          values: {
            ...values,
            name: 'X-1',
            half: true,
            side: 'right',
            positions: '4',
          },
        }),
      )
      expect(one[0]).toMatchObject({ unit: 5, half: 'right' })
      const two = eqs(
        buildBox({
          ...base,
          item,
          values: {
            ...values,
            name: 'X-1',
            half: true,
            count: '2',
            positions: '4',
          },
        }),
      )
      expect(two.map((e) => [e.unit, e.half])).toEqual([
        [5, 'left'],
        [5, 'right'],
      ])
    }
  })
})

describe('how many on halves', () => {
  it('is 12 on whole units, 2 with Half width, and 1 when the half is fixed', () => {
    expect(maxHowMany(false, false)).toBe(12)
    expect(maxHowMany(true, false)).toBe(2)
    expect(maxHowMany(true, true)).toBe(1)
    expect(maxHowMany(false, true)).toBe(12)
  })
})

describe('the add box on a free half (D61, amended 2026-12-16)', () => {
  const list = [
    eq('a', 'SRV-01', 5, { half: 'left' }),
    eq('b', 'WLC-01', 6, { half: 'right' }),
    eq('c', 'EDGE-01', 7),
  ]
  it('names what holds the other half', () => {
    expect(otherHalfName(list, 'r1', 5, 'right')).toBe('SRV-01')
    expect(otherHalfName(list, 'r1', 6, 'left')).toBe('WLC-01')
    expect(otherHalfName(list, 'r1', 5, 'left')).toBeUndefined()
    expect(otherHalfName(list, 'r2', 5, 'right')).toBeUndefined()
  })
  it('the hint says why Half width is fixed, the name as its own piece', () => {
    expect(halfHint({ halved: true, fixed: true, other: 'SRV-01' })).toEqual([
      { text: 'The other half holds ' },
      { name: 'SRV-01' },
      { text: '.' },
    ])
    expect(halfHint({ halved: true, fixed: false })).toEqual([
      {
        text: 'Half width: 1U, and the other half stays free for one more device.',
      },
    ])
    expect(halfHint({ halved: false, fixed: false })).toEqual([
      {
        text: 'Full width. Click Half width to share the unit with one other device.',
      },
    ])
  })
  it('on a wholly free unit Half width starts off and can be turned on', () => {
    expect(halfChoice({ whole: false, left: false, right: false })).toEqual({
      on: false,
      side: 'left',
      fixed: false,
      canTurnOn: true,
    })
  })
})
