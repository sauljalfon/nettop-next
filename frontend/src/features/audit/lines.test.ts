import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import type { AuditRow } from '../../shared/types'
import { auditLine, auditTitle, kindLabel, whoText } from './lines'

const ADA = { id: 'u-ada', displayName: 'Ada Admin' }

const row = (over: Partial<AuditRow>): AuditRow => ({
  id: 1,
  at: '2026-12-15T10:31:00Z',
  actor: ADA,
  kind: 'user',
  action: 'create',
  objectKind: 'user',
  objectId: 'u-noa',
  objectLabel: 'Noa Levi',
  details: {},
  ...over,
})

const text = (r: AuditRow) => piecesText(auditLine(r))

describe('auditLine: the demo’s eleven lines', () => {
  it('a direct fix of an equipment, with what it was', () => {
    const line = auditLine(
      row({
        kind: 'fix',
        action: 'details',
        objectKind: 'equipment',
        objectId: 'edge-17',
        objectLabel: 'EDGE-17',
        details: {
          fields: [
            { field: 'serialNumber', old: 'FOC1234A0BC', new: 'FOC2291J0QX' },
          ],
        },
      }),
    )
    expect(piecesText(line)).toBe(
      'Fixed the details of EDGE-17: Serial number FOC2291J0QX (was FOC1234A0BC)',
    )
    // The equipment is its own piece, and it opens the equipment.
    expect(line[1]).toEqual({
      name: 'EDGE-17',
      open: { kind: 'equipment', id: 'edge-17' },
    })
  })
  it('a port’s fix: the equipment and the port; text is quoted; no "was" when it was empty', () => {
    const line = auditLine(
      row({
        kind: 'fix',
        action: 'details',
        objectKind: 'endpoint',
        objectId: 'edge-17:p3',
        objectLabel: 'EDGE-17 port 3',
        details: {
          equipment: 'EDGE-17',
          port: '3',
          fields: [
            { field: 'description', old: '', new: 'Printer, 2nd floor' },
          ],
        },
      }),
    )
    expect(piecesText(line)).toBe(
      'Fixed the details of EDGE-17 port 3: Description "Printer, 2nd floor"',
    )
    expect(line[1]).toEqual({
      name: 'EDGE-17',
      open: { kind: 'endpoint', id: 'edge-17:p3' },
    })
    expect(line).toContainEqual({ name: '3' })
  })
  it('several fields, and a field cleared', () => {
    expect(
      text(
        row({
          kind: 'fix',
          action: 'details',
          objectKind: 'rack',
          objectId: 'rack-a03',
          objectLabel: 'Rack A03',
          details: {
            fields: [
              { field: 'location', old: '', new: 'Room 2' },
              { field: 'description', old: 'old one', new: '' },
            ],
          },
        }),
      ),
    ).toBe(
      'Fixed the details of Rack A03: Location "Room 2"; Description cleared (was "old one")',
    )
  })
  it('users: role, added, deactivated, reactivated, reset', () => {
    expect(
      text(
        row({
          action: 'role',
          objectLabel: 'Yossi Ben-David',
          details: { from: 'viewer', to: 'planner' },
        }),
      ),
    ).toBe('Changed the role of Yossi Ben-David: Viewer to Planner')
    expect(text(row({ action: 'create', details: { role: 'viewer' } }))).toBe(
      'Added Noa Levi as a Viewer',
    )
    expect(text(row({ action: 'create', details: { role: 'admin' } }))).toBe(
      'Added Noa Levi as an Admin',
    )
    expect(text(row({ action: 'deactivate' }))).toBe('Deactivated Noa Levi')
    expect(text(row({ action: 'reactivate' }))).toBe('Reactivated Noa Levi')
    expect(text(row({ action: 'reset_password' }))).toBe(
      'Reset the password of Noa Levi',
    )
    // The name is a piece of its own.
    expect(auditLine(row({ action: 'deactivate' }))).toContainEqual({
      name: 'Noa Levi',
    })
  })
  it('the first Admin, made with the server command', () => {
    expect(
      text(
        row({
          actor: null,
          action: 'create_admin',
          objectLabel: 'Ruth Katz',
          details: { first: true },
        }),
      ),
    ).toBe('Created the first Admin, Ruth Katz, with the server command')
  })
  it('a recorded plan, requested by another; and one’s own', () => {
    const recorded = row({
      kind: 'record',
      action: 'record',
      objectKind: 'plan',
      objectId: 'plan-9',
      objectLabel: 'Rack A03 refresh',
      actor: { id: 'u-avi', displayName: 'Avi Mizrahi' },
      details: {
        revision: 'r-212',
        requestedBy: 'u-yossi',
        requestedByName: 'Yossi Ben-David',
        note: 'ok',
      },
    })
    expect(text(recorded)).toBe(
      'Recorded Rack A03 refresh as installed, requested by Yossi Ben-David. Revision r-212',
    )
    expect(auditLine(recorded)[1]).toEqual({
      name: 'Rack A03 refresh',
      open: { kind: 'plan', id: 'plan-9' },
    })
    expect(
      text({
        ...recorded,
        details: {
          revision: 'r-213',
          requestedBy: null,
          requestedByName: null,
        },
      }),
    ).toBe('Recorded Rack A03 refresh as installed. Revision r-213')
    expect(
      text({
        ...recorded,
        details: {
          revision: 'r-214',
          requestedBy: 'u-avi',
          requestedByName: 'Avi Mizrahi',
        },
      }),
    ).toBe('Recorded Rack A03 refresh as installed. Revision r-214')
  })
  it('a network recoloured opens Manage networks', () => {
    const line = auditLine(
      row({
        kind: 'network',
        action: 'recolour',
        objectKind: 'network',
        objectId: 'net-b',
        objectLabel: 'Network B',
        details: { from: '#111111', to: '#222222' },
      }),
    )
    expect(piecesText(line)).toBe('Recoloured Network B')
    expect(line[1]).toEqual({
      name: 'Network B',
      open: { kind: 'network', id: 'net-b' },
    })
  })
  it('approval requests, with the count in words', () => {
    const request = row({
      kind: 'approval',
      action: 'request',
      objectKind: 'plan',
      objectId: 'plan-2',
      objectLabel: 'DR uplink',
      details: { changes: 1, note: '' },
    })
    expect(text(request)).toBe('Requested approval of DR uplink (1 change)')
    expect(text({ ...request, details: { changes: 4 } })).toBe(
      'Requested approval of DR uplink (4 changes)',
    )
  })
  it('a device model added opens Device models', () => {
    const line = auditLine(
      row({
        kind: 'model',
        action: 'create',
        objectKind: 'model',
        objectId: 'm-1',
        objectLabel: 'Catalyst 9200-24',
      }),
    )
    expect(piecesText(line)).toBe('Added the device model Catalyst 9200-24')
    expect(line[1]).toEqual({
      name: 'Catalyst 9200-24',
      open: { kind: 'model', id: 'm-1' },
    })
  })
})

describe('auditLine: the proposed lines', () => {
  const plan = row({
    kind: 'approval',
    objectKind: 'plan',
    objectId: 'plan-2',
    objectLabel: 'DR uplink',
  })
  it('approval: withdraw, edited, sent back, deleted, taken over', () => {
    expect(
      text({ ...plan, action: 'withdraw', details: { edited: false } }),
    ).toBe('Withdrew the approval request of DR uplink')
    expect(
      text({ ...plan, action: 'withdraw', details: { edited: true } }),
    ).toBe('Withdrew the approval request of DR uplink (edited)')
    expect(
      text({
        ...plan,
        action: 'send_back',
        details: { to: 'u-y', toName: 'Yossi Ben-David', note: 'Use port 2' },
      }),
    ).toBe('Sent back DR uplink to Yossi Ben-David: "Use port 2"')
    // A deleted draft is gone: its name opens nothing.
    const deleted = auditLine({ ...plan, action: 'delete_draft' })
    expect(piecesText(deleted)).toBe('Deleted the draft DR uplink')
    expect(deleted[1]).toEqual({ name: 'DR uplink' })
    expect(
      text({
        ...plan,
        action: 'take_over',
        details: { from: 'u-y', fromName: 'Yossi Ben-David' },
      }),
    ).toBe('Took over DR uplink from Yossi Ben-David')
  })
  it('users: own password, renamed, a later Admin by the server command', () => {
    expect(text(row({ action: 'change_password' }))).toBe(
      'Changed their own password',
    )
    expect(
      text(
        row({
          action: 'rename',
          objectLabel: 'Noa Peretz',
          details: { from: 'Noa Levi', to: 'Noa Peretz' },
        }),
      ),
    ).toBe('Renamed the user Noa Levi to Noa Peretz')
    expect(
      text(
        row({
          actor: null,
          action: 'create_admin',
          objectLabel: 'Avi Mizrahi',
          details: { first: false },
        }),
      ),
    ).toBe('Created the Admin Avi Mizrahi with the server command')
  })
  it('networks: created, renamed, removed (a removed one opens nothing)', () => {
    const net = row({
      kind: 'network',
      objectKind: 'network',
      objectId: 'net-c',
      objectLabel: 'Network C',
    })
    expect(text({ ...net, action: 'create' })).toBe(
      'Created the network Network C',
    )
    expect(
      text({
        ...net,
        action: 'rename',
        details: { from: 'Net C', to: 'Network C' },
      }),
    ).toBe('Renamed the network Net C to Network C')
    const removed = auditLine({ ...net, action: 'remove' })
    expect(piecesText(removed)).toBe('Removed the network Network C')
    expect(removed[1]).toEqual({ name: 'Network C' })
  })
  it('device models: changed, deleted', () => {
    const model = row({
      kind: 'model',
      objectKind: 'model',
      objectId: 'm-1',
      objectLabel: 'C9300',
    })
    expect(text({ ...model, action: 'update' })).toBe(
      'Changed the device model C9300',
    )
    expect(text({ ...model, action: 'delete' })).toBe(
      'Deleted the device model C9300',
    )
  })
  it('an action it does not know reads "{kind}: {label}"', () => {
    expect(text(row({ kind: 'network', action: 'merge' }))).toBe(
      'Network: Noa Levi',
    )
  })
})

describe('the Kind and Who columns', () => {
  it('names each kind', () => {
    expect(
      (['fix', 'approval', 'record', 'network', 'model', 'user'] as const).map(
        kindLabel,
      ),
    ).toEqual([
      'Direct fix',
      'Approval',
      'Recorded plan',
      'Network',
      'Device model',
      'Users',
    ])
  })
  it('the server command has no account', () => {
    expect(whoText(row({ actor: null }))).toBe('Server command')
    expect(whoText(row({}))).toBe('Ada Admin')
  })
})

describe('fix round 1', () => {
  it('a send-back with no one to send it to leaves out " to {name}"', () => {
    expect(
      text(
        row({
          kind: 'approval',
          action: 'send_back',
          objectKind: 'plan',
          objectId: 'plan-2',
          objectLabel: 'DR uplink',
          details: { note: 'Use port 2' },
        }),
      ),
    ).toBe('Sent back DR uplink: "Use port 2"')
  })
  it('a long line is whole in its title, whatever the column cuts', () => {
    const note =
      'Use port 2 of PANEL-DR, not port 1, and label both ends. '.repeat(6)
    const long = row({
      kind: 'approval',
      action: 'send_back',
      objectKind: 'plan',
      objectId: 'plan-2',
      objectLabel: 'DR uplink',
      details: { to: 'u-y', toName: 'Yossi Ben-David', note },
    })
    expect(auditTitle(long)).toBe(
      `Sent back DR uplink to Yossi Ben-David: "${note}"`,
    )
    expect(auditTitle(long).length).toBeGreaterThan(300)
  })
})
