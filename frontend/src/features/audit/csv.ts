import { piecesText } from '../../shared/textPieces'
import type { AuditRow } from '../../shared/types'
import { csvCell, fileDay } from '../inventory/csv'
import { auditLine, kindLabel, whoText } from './lines'
import { en } from './strings'
import { csvWhen } from './when'

/**
 * The audit entries as CSV: When, Who, Kind, What (English), each What line as
 * plain text; every cell formula-safe like the Inventory's. The leading byte
 * order mark makes Excel read the UTF-8 (Hebrew names) correctly.
 */
export function auditCsv(rows: readonly AuditRow[]): string {
  const c = en.columns
  const lines = [
    [c.when, c.who, c.kind, c.what].map(csvCell).join(','),
    ...rows.map((r) =>
      [csvWhen(r.at), whoText(r), kindLabel(r.kind), piecesText(auditLine(r))]
        .map(csvCell)
        .join(','),
    ),
  ]
  return '\uFEFF' + lines.join('\r\n')
}

export const auditFileName = (date: Date) => `audit-${fileDay(date)}.csv`
