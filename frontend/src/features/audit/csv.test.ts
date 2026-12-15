import { describe, expect, it } from 'vitest'
import type { AuditRow } from '../../shared/types'
import { auditCsv, auditFileName } from './csv'

const row = (over: Partial<AuditRow>): AuditRow => ({
  id: 1,
  at: new Date(2026, 11, 15, 10, 31).toISOString(),
  actor: { id: 'u-ada', displayName: 'Ada Admin' },
  kind: 'fix',
  action: 'details',
  objectKind: 'equipment',
  objectId: 'edge-17',
  objectLabel: 'EDGE-17',
  details: {
    fields: [{ field: 'serialNumber', old: 'FOC1234A0BC', new: 'FOC2291J0QX' }],
  },
  ...over,
})

describe('the Audit’s CSV', () => {
  it('has the English header, then one plain line per entry', () => {
    const csv = auditCsv([row({})])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    const lines = csv.slice(1).split('\r\n')
    expect(lines[0]).toBe('When,Who,Kind,What')
    expect(lines[1]).toBe(
      '2026-12-15 10:31,Ada Admin,Direct fix,Fixed the details of EDGE-17: Serial number FOC2291J0QX (was FOC1234A0BC)',
    )
  })
  it('names the server command, and quotes commas and quotes', () => {
    const csv = auditCsv([
      row({
        actor: null,
        kind: 'user',
        action: 'create_admin',
        objectLabel: 'Katz, Ruth',
        details: { first: true },
      }),
    ])
    expect(csv.split('\r\n')[1]).toBe(
      '2026-12-15 10:31,Server command,Users,"Created the first Admin, Katz, Ruth, with the server command"',
    )
  })
  it('a label a spreadsheet would read as a formula starts with a quote', () => {
    const csv = auditCsv([
      row({ kind: 'model', action: 'create', objectLabel: '=HYPERLINK()' }),
      row({
        actor: { id: 'x', displayName: '@evil' },
        kind: 'model',
        action: 'delete',
        objectLabel: 'M',
      }),
    ])
    const lines = csv.split('\r\n')
    expect(lines[1]).toContain(',Added the device model =HYPERLINK()')
    expect(lines[2]).toContain(",'@evil,")
  })
  it('the file is named by the day', () => {
    expect(auditFileName(new Date(2026, 11, 15))).toBe('audit-2026-12-15.csv')
  })
})
