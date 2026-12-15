import { describe, expect, it } from 'vitest'
import type {
  ChangeLogEntry,
  Endpoint,
  Equipment,
  Plan,
} from '../../shared/types'
import {
  EQUIPMENT_FIELDS,
  PORT_FIELDS,
  canRenamePort,
  changedFix,
  CONNECTORS,
  SPEEDS,
  historyItems,
  editMode,
  equipmentFields,
  planEditCommand,
  equipmentValues,
  fixLine,
  hasChanges,
  missingRequired,
  optionsFor,
  portFields,
  portValues,
  recordedLine,
} from './model'

const agg: Equipment = {
  id: 'agg-03',
  name: 'AGG-03',
  kind: 'switch',
  role: 'aggregation',
  networkId: 'net-a',
  rackId: 'rack-core-01',
  unit: 8,
  height: 1,
  manufacturer: 'Cisco',
  status: 'active',
}

describe('FD-model where details are edited', () => {
  it('fixes on Installed, saves in a plan only for proposed objects, and otherwise only shows', () => {
    expect(editMode('installed', false, false)).toBe('fix')
    expect(editMode('planned', true, true)).toBe('plan')
    expect(editMode('planned', false, true)).toBe('none')
    expect(editMode('planned', true, false)).toBe('none') // stale or recorded
  })

  it('a plan renames equipment it adds (rename_equipment), so its form has the name', () => {
    expect(equipmentFields('fix').map((f) => f.key)).toContain('name')
    expect(equipmentFields('plan').map((f) => f.key)).toContain('name')
  })

  it('only a switch port with a position can be renamed, and only by a fix', () => {
    expect(canRenamePort({ kind: 'switch' }, { position: 3 })).toBe(true)
    expect(canRenamePort({ kind: 'switch' }, {})).toBe(false)
    expect(canRenamePort({ kind: 'panel' }, { position: 3 })).toBe(false)
    expect(portFields('fix', true).map((f) => f.key)).toContain('name')
    expect(portFields('fix', false).map((f) => f.key)).not.toContain('name')
    expect(portFields('plan', true).map((f) => f.key)).not.toContain('name')
  })
})

describe('FD-model values and dropdowns', () => {
  it('reads every field, empty when not set', () => {
    expect(equipmentValues(agg)).toEqual({
      name: 'AGG-03',
      manufacturer: 'Cisco',
      model: '',
      serialNumber: '',
      ipAddress: '',
      status: 'active',
      description: '',
    })
    const port: Endpoint = {
      id: 'agg-03:p2',
      equipmentId: 'agg-03',
      label: 'Te1/1/2',
      position: 2,
      connector: 'MPO',
    }
    expect(portValues(port)).toEqual({
      name: 'Te1/1/2',
      portType: '',
      connector: 'MPO',
      speed: '',
      state: '',
      description: '',
    })
  })

  it('a dropdown starts with the empty choice and keeps a saved value that is not in its list', () => {
    const portType = PORT_FIELDS.find((f) => f.key === 'portType')!
    expect(optionsFor(portType, '')).toEqual(['', 'copper', 'fiber'])
    expect(optionsFor(portType, 'coax')).toEqual([
      '',
      'copper',
      'fiber',
      'coax',
    ])
    const status = EQUIPMENT_FIELDS.find((f) => f.key === 'status')!
    expect(optionsFor(status, 'active')).toEqual([
      '',
      'active',
      'inactive',
      'maintenance',
    ])
  })
})

describe('FD-model what a save sends', () => {
  const fields = equipmentFields('fix')
  const before = equipmentValues(agg)

  it('sends only the changed fields, trimmed; the name separately; an emptied field as ""', () => {
    const fix = changedFix(
      fields,
      before,
      { ...before, name: ' AGG-03A ', model: 'C9500 ', manufacturer: '' },
      ' Asset audit ',
    )
    expect(fix).toEqual({
      name: 'AGG-03A',
      details: { manufacturer: '', model: 'C9500' },
      note: 'Asset audit',
    })
    expect(hasChanges(fix)).toBe(true)
  })

  it('an unchanged form sends nothing, and a note alone is not a change', () => {
    const fix = changedFix(fields, before, { ...before, model: '  ' }, 'why')
    expect(fix).toEqual({ note: 'why' })
    expect(hasChanges(fix)).toBe(false)
  })
})

describe('FD-model history lines', () => {
  it('says the field in words and shows an empty value as (empty)', () => {
    const entry: ChangeLogEntry = {
      id: 7,
      at: '2026-10-13T09:10:00Z',
      entityKind: 'equipment',
      entityId: 'agg-03',
      field: 'serialNumber',
      oldValue: '',
      newValue: 'SN-1',
      note: 'Asset audit',
    }
    expect(fixLine(entry)).toEqual({
      id: 7,
      at: '2026-10-13T09:10:00Z',
      field: 'Serial number',
      from: '(empty)',
      to: 'SN-1',
      note: 'Asset audit',
      who: [{ text: 'Before accounts' }],
    })
  })

  it('M7 a fix names its user, or reads "Before accounts"', () => {
    const entry: ChangeLogEntry = {
      id: 8,
      at: '2026-12-15T09:10:00Z',
      entityKind: 'equipment',
      entityId: 'agg-03',
      field: 'serialNumber',
      oldValue: 'A',
      newValue: 'B',
      user: { id: 'u1', displayName: 'Ada Admin' },
    }
    expect(fixLine(entry).who).toEqual([{ name: 'Ada Admin' }])
    expect(fixLine({ ...entry, user: undefined }).who).toEqual([
      { text: 'Before accounts' },
    ])
  })

  it('M7 a recorded plan names who recorded it and who requested it', () => {
    const plan = {
      id: 'p2',
      name: 'Rack A03 refresh',
      status: 'recorded',
      recordedAt: '2026-12-15T09:05:00Z',
      recordNote: 'done',
      recordedBy: 'Eden Editor',
      recordedByUser: { id: 'e', displayName: 'Eden Editor' },
      requestedBy: { id: 'p', displayName: 'Pat Planner' },
    } as Plan
    expect(recordedLine(plan).by).toEqual([
      { text: 'Recorded by ' },
      { name: 'Eden Editor' },
      { text: ', requested by ' },
      { name: 'Pat Planner' },
    ])
    // Recorded by its own requester (an Editor's own draft): one name.
    expect(
      recordedLine({ ...plan, requestedBy: plan.recordedByUser }).by,
    ).toEqual([{ text: 'Recorded by ' }, { name: 'Eden Editor' }])
    expect(recordedLine({ ...plan, requestedBy: undefined }).by).toEqual([
      { text: 'Recorded by ' },
      { name: 'Eden Editor' },
    ])
  })

  it('a recorded plan reads with its name, note and who recorded it', () => {
    const plan = {
      id: 'p1',
      name: 'Expansion',
      status: 'recorded',
      recordedAt: '2026-10-10T08:00:00Z',
      recordNote: 'EDGE-18 installed',
      recordedBy: 'Saul',
    } as Plan
    expect(recordedLine(plan)).toEqual({
      id: 'p1',
      at: '2026-10-10T08:00:00Z',
      name: 'Expansion',
      note: 'EDGE-18 installed',
      by: [
        { text: 'Recorded by ' },
        { name: 'Saul' },
        { text: ' (typed, before accounts)' },
      ],
    })
  })
})

describe('P2-3 what a save in a plan sends', () => {
  const fields = equipmentFields('plan')
  const before = { name: 'REN-1', model: '' }
  const send = (after: Record<string, string>) =>
    planEditCommand('eq-1', changedFix(fields, before, after))
  const rename = {
    type: 'rename_equipment',
    target: { id: 'eq-1' },
    name: 'Lab switch',
  } as const
  const update = {
    type: 'update_details',
    target: { id: 'eq-1' },
    details: { model: 'C9300' },
  } as const

  it('sends rename_equipment for a name alone', () => {
    expect(send({ name: ' Lab switch ', model: '' })).toEqual(rename)
  })

  it('sends update_details for details alone, never with a name', () => {
    expect(send({ name: 'REN-1', model: 'C9300' })).toEqual(update)
  })

  it('sends one batch, the rename first, when both changed', () => {
    expect(send({ name: 'Lab switch', model: 'C9300' })).toEqual({
      type: 'batch',
      batch: {
        commands: [
          {
            type: 'rename_equipment',
            target: rename.target,
            name: rename.name,
          },
          {
            type: 'update_details',
            target: update.target,
            details: update.details,
          },
        ],
      },
    })
  })

  it('sends nothing when nothing changed, and passes a cleared name on for the server to refuse', () => {
    expect(send({ name: 'REN-1', model: '' })).toBeUndefined()
    expect(send({ name: '  ', model: '' })).toEqual({
      type: 'rename_equipment',
      target: { id: 'eq-1' },
      name: '',
    })
  })
})

describe('RI-10 a rack item’s type is a detail', () => {
  const shelf: Equipment = {
    id: 'shelf-1',
    name: 'Shelf A03 U5',
    kind: 'rack_item',
    role: 'none',
    rackId: 'rack-a03',
    unit: 5,
    height: 1,
    itemType: 'shelf',
  }
  const kvm: Equipment = {
    ...shelf,
    id: 'kvm-1',
    name: 'KVM-01',
    itemType: 'other',
    itemText: 'KVM switch',
  }

  it('lists Type after Name, and What it is only while the type is Other', () => {
    expect(equipmentFields('fix', shelf).map((f) => f.key)).toEqual([
      'name',
      'itemType',
      ...EQUIPMENT_FIELDS.slice(1).map((f) => f.key),
    ])
    expect(
      equipmentFields('fix', shelf, {
        ...equipmentValues(shelf),
        itemType: 'other',
      })
        .map((f) => f.key)
        .slice(0, 3),
    ).toEqual(['name', 'itemType', 'itemText'])
    expect(
      equipmentFields('none', kvm)
        .map((f) => f.key)
        .slice(0, 2),
    ).toEqual(['itemType', 'itemText'])
    expect(equipmentFields('fix', agg).map((f) => f.key)).not.toContain(
      'itemType',
    )
  })

  it('offers the five types in words, with no empty choice', () => {
    const type = equipmentFields('fix', shelf).find(
      (f) => f.key === 'itemType',
    )!
    expect(optionsFor(type, 'shelf')).toEqual([
      'ups',
      'pdu',
      'shelf',
      'cable-manager',
      'other',
    ])
    expect(type.options?.map((o) => type.optionLabel!(o))).toEqual([
      'UPS',
      'PDU',
      'Shelf',
      'Cable manager',
      'Other',
    ])
  })

  it('holds the type and text of a rack item only', () => {
    expect(equipmentValues(kvm)).toMatchObject({
      itemType: 'other',
      itemText: 'KVM switch',
    })
    expect(equipmentValues(agg)).not.toHaveProperty('itemType')
  })

  it('Shelf → Other sends the type and its text', () => {
    const before = equipmentValues(shelf)
    const after = { ...before, itemType: 'other', itemText: ' Fan tray ' }
    expect(
      changedFix(equipmentFields('fix', shelf, after), before, after),
    ).toEqual({ details: { itemType: 'other', itemText: 'Fan tray' } })
  })

  it('leaving Other always sends itemText: ""', () => {
    const before = equipmentValues(kvm)
    const after = { ...before, itemType: 'ups' }
    expect(
      changedFix(equipmentFields('fix', kvm, after), before, after),
    ).toEqual({ details: { itemType: 'ups', itemText: '' } })
  })

  it('History reads the type in words: "Type: Shelf → Other"', () => {
    const entry: ChangeLogEntry = {
      id: 8,
      at: '2026-11-03T09:00:00Z',
      entityKind: 'equipment',
      entityId: 'shelf-1',
      field: 'itemType',
      oldValue: 'shelf',
      newValue: 'other',
    }
    expect(
      fixLine({ ...entry, field: 'portGroup', oldValue: '1', newValue: '2' }),
    ).toMatchObject({ field: 'Port group', from: '1', to: '2' })
    expect(fixLine(entry)).toMatchObject({
      field: 'Type',
      from: 'Shelf',
      to: 'Other',
    })
    expect(
      fixLine({
        ...entry,
        field: 'itemText',
        oldValue: '',
        newValue: 'Fan tray',
      }),
    ).toMatchObject({ field: 'What it is', from: '(empty)', to: 'Fan tray' })
  })
})

describe('M5d Model-1 port lines in History', () => {
  const port = (
    id: number,
    at: string,
    entityId = 'sw:p3',
  ): ChangeLogEntry => ({
    id,
    at,
    entityKind: 'endpoint',
    entityId,
    field: 'speed',
    oldValue: '1G',
    newValue: '10G',
  })

  it('a port fix names the port from the snapshot, apart from the words', () => {
    const ports = new Map([['sw:p3', 'Gi1/0/3']])
    expect(fixLine(port(1, 'a'), ports)).toMatchObject({
      port: 'Gi1/0/3',
      field: 'Speed',
      from: '1G',
      to: '10G',
    })
  })

  it('a port that is gone shows its ID; equipment lines have no port', () => {
    expect(fixLine(port(1, 'a'), new Map()).port).toBe('sw:p3')
    expect(
      fixLine({ ...port(1, 'a'), entityKind: 'equipment' }, new Map()),
    ).not.toHaveProperty('port')
  })

  it('more than 10 port lines from one moment fold into one group; 10 or fewer stay', () => {
    const at = '2026-12-06T10:00:00Z'
    const many = Array.from({ length: 11 }, (_, i) =>
      port(100 - i, at, `sw:p${i}`),
    )
    const eq: ChangeLogEntry = {
      ...port(200, at),
      entityKind: 'equipment',
      entityId: 'sw',
      field: 'model',
    }
    const items = historyItems([eq, ...many], new Map())
    expect(items.map((i) => i.kind)).toEqual(['fix', 'ports'])
    const group = items[1]
    expect(group.kind === 'ports' && group.lines).toHaveLength(11)
    const few = historyItems(many.slice(0, 10), new Map())
    expect(few.every((i) => i.kind === 'fix')).toBe(true)
    // two moments of 6 are not folded together
    const two = [
      ...many.slice(0, 6),
      ...many.slice(6, 11).map((e) => ({ ...e, at: 'later' })),
    ]
    expect(historyItems(two, new Map()).every((i) => i.kind === 'fix')).toBe(
      true,
    )
  })
})

describe('Model-2 connector and speed are free text with suggestions', () => {
  it('are text fields offering the model editor lists', () => {
    const connector = PORT_FIELDS.find((f) => f.key === 'connector')!
    const speed = PORT_FIELDS.find((f) => f.key === 'speed')!
    expect(connector.kind).toBe('text')
    expect(connector.suggestions).toEqual(CONNECTORS)
    expect(speed.kind).toBe('text')
    expect(speed.suggestions).toEqual(SPEEDS)
  })

  it('a value outside the list is a change a save sends', () => {
    const fix = changedFix(
      PORT_FIELDS,
      { speed: '10G' },
      { speed: ' 40G QSFP+ ' },
    )
    expect(fix.details).toEqual({ speed: '40G QSFP+' })
  })
})

describe('2b Part 2: What it is of an Other device', () => {
  const wlc: Equipment = {
    ...agg,
    id: 'wlc-01',
    name: 'WLC-01',
    role: 'access',
    deviceType: 'other',
    deviceText: 'Wireless controller',
  }
  const server: Equipment = { ...wlc, id: 'srv-01', name: 'SRV-01' }
  delete server.deviceText
  server.deviceType = 'server'

  it('is a required name field after Name, for an Other device only', () => {
    expect(
      equipmentFields('fix', wlc)
        .map((f) => f.key)
        .slice(0, 2),
    ).toEqual(['name', 'deviceText'])
    const field = equipmentFields('fix', wlc)[1]
    expect(field).toMatchObject({
      key: 'deviceText',
      label: 'What it is',
      kind: 'text',
      name: true,
      required: true,
      // The server's MaxDeviceText.
      maxLength: 100,
    })
    expect(EQUIPMENT_FIELDS.some((f) => f.maxLength !== undefined)).toBe(false)
    expect(equipmentFields('none', wlc)[0].key).toBe('deviceText')
    expect(equipmentFields('fix', server).map((f) => f.key)).not.toContain(
      'deviceText',
    )
    expect(equipmentFields('fix', agg).map((f) => f.key)).not.toContain(
      'deviceText',
    )
  })

  it('holds the text, and a change sends details.deviceText', () => {
    const before = equipmentValues(wlc)
    expect(before.deviceText).toBe('Wireless controller')
    expect(equipmentValues(server)).not.toHaveProperty('deviceText')
    const after = { ...before, deviceText: ' Access point controller ' }
    expect(changedFix(equipmentFields('fix', wlc), before, after)).toEqual({
      details: { deviceText: 'Access point controller' },
    })
  })

  it('refuses a blank before sending', () => {
    const fields = equipmentFields('fix', wlc)
    const before = equipmentValues(wlc)
    expect(missingRequired(fields, before)).toBeUndefined()
    expect(missingRequired(fields, { ...before, deviceText: '  ' })).toBe(
      'What it is is required.',
    )
  })

  it('History reads the field as What it is', () => {
    expect(
      fixLine({
        id: 9,
        at: '2026-12-14T09:00:00Z',
        entityKind: 'equipment',
        entityId: 'wlc-01',
        field: 'deviceText',
        oldValue: 'Wireless controller',
        newValue: 'Access point controller',
      }),
    ).toMatchObject({ field: 'What it is' })
  })
})
