import { piecesText, type TextPiece } from '../../shared/textPieces'
import type { AuditKind, AuditRow, Role } from '../../shared/types'
import { en as account } from '../account/strings'
import { FIELD_LABELS, fieldValue } from '../details/model'
import { en, line } from './strings'

/** What a name in a What line opens (useWorkspaceOpeners' `openAuditTarget`). */
export type AuditTarget = {
  kind:
    | 'equipment'
    | 'endpoint'
    | 'site'
    | 'node'
    | 'rack'
    | 'link'
    | 'plan'
    | 'network'
    | 'model'
  id: string
}

/** A piece of a What line: text, or a name that may open its object. */
export type LinePiece = { text: string } | { name: string; open?: AuditTarget }

const FIXABLE = new Set([
  'equipment',
  'endpoint',
  'site',
  'node',
  'rack',
  'link',
])

const str = (v: unknown) => (typeof v === 'string' ? v : '')
const num = (v: unknown) => (typeof v === 'number' ? v : 0)

const roleLabel = (role: unknown) => account.roles[role as Role] ?? str(role)
const article = (role: unknown) => account.roleArticle(role as Role)

/** The row's object as a piece: a name that opens it while it still exists. */
function object(
  row: AuditRow,
  opens: boolean,
  name = row.objectLabel,
): LinePiece {
  const kind = row.objectKind as AuditTarget['kind']
  return opens ? { name, open: { kind, id: row.objectId } } : { name }
}

/** A value of a fix: text with a space goes in quotes ("Printer, 2nd floor"). */
const quoted = (field: string, v: string) => {
  const words = fieldValue(field, v)
  return /\s/.test(words) ? `"${words}"` : words
}

function fixFields(details: Record<string, unknown>): TextPiece[] {
  const fields = Array.isArray(details.fields) ? details.fields : []
  return fields.flatMap((f: Record<string, unknown>, i: number) => {
    const field = str(f.field)
    const label = FIELD_LABELS[field] ?? field
    const old = str(f.old)
    const next = str(f.new)
    return [
      ...(i > 0 ? [{ text: line.fieldSep }] : []),
      { text: label },
      next ? { text: ` ${quoted(field, next)}` } : { text: line.cleared },
      ...(old ? [{ text: line.was(quoted(field, old)) }] : []),
    ]
  })
}

function fixLine(row: AuditRow): LinePiece[] {
  const opens = FIXABLE.has(row.objectKind)
  const head: LinePiece[] =
    row.objectKind === 'endpoint' && str(row.details.equipment)
      ? [
          object(row, opens, str(row.details.equipment)),
          { text: line.port },
          { name: str(row.details.port) },
        ]
      : [object(row, opens)]
  return [
    { text: line.fixed },
    ...head,
    { text: line.colon },
    ...fixFields(row.details),
  ]
}

function userLine(row: AuditRow): LinePiece[] | undefined {
  const d = row.details
  const name = { name: row.objectLabel }
  switch (row.action) {
    case 'create':
      return [
        { text: line.addedUser },
        name,
        { text: line.asRole(article(d.role), roleLabel(d.role)) },
      ]
    case 'role':
      return [
        { text: line.roleOf },
        name,
        {
          text: `${line.colon}${roleLabel(d.from)}${line.to}${roleLabel(d.to)}`,
        },
      ]
    case 'rename':
      return [
        { text: line.renamedUser },
        { name: str(d.from) },
        { text: line.to },
        { name: str(d.to) },
      ]
    case 'deactivate':
      return [{ text: line.deactivated }, name]
    case 'reactivate':
      return [{ text: line.reactivated }, name]
    case 'reset_password':
      return [{ text: line.resetOf }, name]
    case 'change_password':
      return [{ text: line.ownPassword }]
    case 'create_admin':
      return d.first
        ? [{ text: line.firstAdmin }, name, { text: line.firstAdminEnd }]
        : [{ text: line.laterAdmin }, name, { text: line.laterAdminEnd }]
  }
}

function planLine(row: AuditRow): LinePiece[] | undefined {
  const d = row.details
  const plan = object(row, row.action !== 'delete_draft')
  switch (row.action) {
    case 'record': {
      const requester = str(d.requestedBy)
      const other = requester && requester !== row.actor?.id
      return [
        { text: line.recorded },
        plan,
        { text: line.asInstalled },
        ...(other
          ? [{ text: line.requestedBy }, { name: str(d.requestedByName) }]
          : []),
        { text: line.revision(str(d.revision)) },
      ]
    }
    case 'request':
      return [
        { text: line.requested },
        plan,
        { text: line.changes(num(d.changes)) },
      ]
    case 'withdraw':
      return [
        { text: line.withdrew },
        plan,
        ...(d.edited ? [{ text: line.edited }] : []),
      ]
    case 'send_back':
      return [
        { text: line.sentBack },
        plan,
        // The server names no one when the draft had no requester or owner.
        ...(str(d.toName) ? [{ text: line.to }, { name: str(d.toName) }] : []),
        { text: line.note(str(d.note)) },
      ]
    case 'delete_draft':
      return [{ text: line.deletedDraft }, plan]
    case 'take_over':
      return [
        { text: line.tookOver },
        plan,
        { text: line.from },
        { name: str(d.fromName) },
      ]
  }
}

function networkLine(row: AuditRow): LinePiece[] | undefined {
  const network = object(row, row.action !== 'remove')
  switch (row.action) {
    case 'create':
      return [{ text: line.createdNetwork }, network]
    case 'rename':
      return [
        { text: line.renamedNetwork },
        { name: str(row.details.from) },
        { text: line.to },
        object(row, true, str(row.details.to) || row.objectLabel),
      ]
    case 'recolour':
      return [{ text: line.recoloured }, network]
    case 'remove':
      return [{ text: line.removedNetwork }, network]
  }
}

function modelLine(row: AuditRow): LinePiece[] | undefined {
  const model = object(row, row.action !== 'delete')
  switch (row.action) {
    case 'create':
      return [{ text: line.addedModel }, model]
    case 'update':
      return [{ text: line.changedModel }, model]
    case 'delete':
      return [{ text: line.deletedModel }, model]
  }
}

/** The whole What line as text: the cell's `title`, since the column may cut it. */
export const auditTitle = (row: AuditRow) => piecesText(auditLine(row))

export const kindLabel = (kind: AuditKind) => en.kinds[kind] ?? kind

/** Who made the change: the account's name, or the server command (cmd/db). */
export const whoText = (row: AuditRow) =>
  row.actor?.displayName ?? en.serverCommand

/**
 * The What line of an audit entry, as pieces: every name (an object, a plan, a
 * user, a network, a model) is its own piece, and the object's name opens it
 * while it can still exist. An action it does not know reads "{kind}: {label}".
 */
export function auditLine(row: AuditRow): LinePiece[] {
  const known =
    row.kind === 'fix' && row.action === 'details'
      ? fixLine(row)
      : row.kind === 'user'
        ? userLine(row)
        : row.kind === 'approval' || row.kind === 'record'
          ? planLine(row)
          : row.kind === 'network'
            ? networkLine(row)
            : row.kind === 'model'
              ? modelLine(row)
              : undefined
  return (
    known ?? [
      { text: `${kindLabel(row.kind)}${line.unknown}` },
      { name: row.objectLabel },
    ]
  )
}
