import type { EditCommand } from '../planning/editing'
import { BULK_PLAN_REFUSAL } from './bulkEdit'
import type { TextPiece } from '../../shared/textPieces'
import { piecesText } from '../../shared/textPieces'
import type { Column, InventoryList } from './columns'
import { disabledReason } from './disabledReason'
import { PAGE_SIZE, type QueryResult } from './query'
import type { InventoryRow } from './rows'

/** One row of the table is 32 px tall (`--row`): the CSS and the window both read this. */
export const ROW_HEIGHT = 32
/** Rows drawn beyond the visible ones, above and below. */
export const MARGIN_ROWS = 8

export type TableItem =
  | { kind: 'row'; row: InventoryRow }
  | {
      kind: 'group'
      key: string
      value: string
      text: string
      count: number
      collapsed: boolean
      /** "N used · M free" and the like, counted over the group's rows. */
      summary?: string
    }

/** The key under which a folded group is remembered. */
export const groupKey = (group: string, value: string) => `${group}:${value}`

const count = (n: number) => n.toLocaleString('en')
const sum = (rows: readonly InventoryRow[], key: string) =>
  rows.reduce((n, r) => n + (Number(r.values[key]) || 0), 0)

/**
 * What a group row of Ports, Equipment or Racks says about its rows: how many
 * ports are used and free, or how many units are free. Counted over the rows
 * listed, so a filter changes it.
 */
export function groupSummary(
  list: InventoryList,
  rows: readonly InventoryRow[],
): string | undefined {
  if (list === 'ports') {
    const used = rows.filter((r) => r.cableId).length
    return `${count(used)} used · ${count(rows.length - used)} free`
  }
  if (list === 'equipment')
    return `${count(sum(rows, 'used'))} ports used · ${count(sum(rows, 'free'))} free`
  if (list === 'racks') return `${count(sum(rows, 'free'))}U free`
  return undefined
}

/**
 * What the table lists: the page, or every group with its rows unless folded.
 * With the list given, a group row carries its summary.
 */
export function tableItems(
  result: QueryResult,
  group: string | undefined,
  collapsed: ReadonlySet<string>,
  list?: InventoryList,
): TableItem[] {
  if (!result.groups || !group)
    return result.rows.map((row) => ({ kind: 'row', row }))
  const items: TableItem[] = []
  for (const g of result.groups) {
    const key = groupKey(group, g.value)
    const folded = collapsed.has(key)
    const summary = list ? groupSummary(list, g.rows) : undefined
    items.push({
      kind: 'group',
      key,
      value: g.value,
      text: g.text,
      count: g.count,
      collapsed: folded,
      ...(summary === undefined ? {} : { summary }),
    })
    if (!folded) for (const row of g.rows) items.push({ kind: 'row', row })
  }
  return items
}

/** The items to draw for a scroll position: those in view and a margin. */
export function visibleRange(
  count: number,
  scrollTop: number,
  viewportHeight: number,
): { from: number; to: number } {
  const first = Math.min(
    Math.floor(scrollTop / ROW_HEIGHT),
    Math.max(0, count - 1),
  )
  const from = Math.max(0, Math.min(count, first - MARGIN_ROWS))
  const to = Math.min(
    count,
    first + Math.ceil(viewportHeight / ROW_HEIGHT) + MARGIN_ROWS,
  )
  return { from: Math.min(from, to), to }
}

const number = (n: number) => n.toLocaleString('en')

/** "Showing A to B of N records." (the meta line, without the selection count). */
export function metaText(result: QueryResult): string {
  if (result.total === 0) return 'No records.'
  if (result.groups)
    return `Showing 1 to ${number(result.total)} of ${number(result.total)} records.`
  const start = (result.page - 1) * PAGE_SIZE
  return `Showing ${number(start + 1)} to ${number(start + result.rows.length)} of ${number(result.total)} records.`
}

/** The values a picker applies: none or all of them is no filter. */
export const chosenValues = (picked: string[], optionCount: number) =>
  picked.length === 0 || picked.length === optionCount ? [] : picked

/** What the Network pill asks of the header (D37): one or none is followed; several are not. */
export function networkChange(
  values: readonly string[],
): { call: true; id: string | undefined } | { call: false } {
  if (values.length === 0) return { call: true, id: undefined }
  if (values.length === 1) return { call: true, id: values[0] }
  return { call: false }
}

export type RowCommandId =
  | 'open'
  | 'focus'
  | 'phys'
  | 'ports'
  | 'editport'
  | 'editDetails'
  | 'connect'
  | 'delete'
  | 'disconnect'

/** Where the page is: the list, Installed or a plan, and whether the plan can be edited. */
export interface CommandContext {
  list: InventoryList
  installed: boolean
  canEdit: boolean
  /**
   * M7 T6: why this account cannot change the open draft (the role, or the
   * draft's own state). Its commands then stay in place, off with this reason.
   */
  planWhy?: string
  /** M7 T6: why this account cannot fix Installed directly (the role). */
  fixWhy?: string
}

/** A draft this account may not change: its commands show, off (M7 T6). */
const lockedPlan = (ctx: CommandContext) =>
  !ctx.installed && !ctx.canEdit && ctx.planWhy ? ctx.planWhy : undefined

type CommandRow = Pick<InventoryRow, 'proposed' | 'cableId'> &
  Partial<
    Pick<
      InventoryRow,
      'key' | 'equipmentId' | 'endpointId' | 'rackId' | 'place' | 'gone'
    >
  >

/**
 * Edit details of a Problems row that asks for it (a switch with no serial
 * number): on Installed it is a direct fix; in a plan only what the plan adds.
 */
function editDetails(
  ctx: CommandContext,
  row: CommandRow,
): { id: 'editDetails'; label: string; disabled?: string }[] {
  if (ctx.list !== 'problems' || !row.key?.startsWith('serial:')) return []
  const disabled = ctx.installed
    ? ctx.fixWhy
    : (lockedPlan(ctx) ??
      (!ctx.canEdit || !row.proposed ? BULK_PLAN_REFUSAL : undefined))
  return [
    {
      id: 'editDetails',
      label: 'Edit details',
      ...(disabled ? { disabled } : {}),
    },
  ]
}

/** Why a Problems or Work list row opens nothing; undefined when it does. */
function nothingToOpen(row: CommandRow): string | undefined {
  if (row.gone) return 'Removed in this plan: nothing to open'
  if (!row.equipmentId && !row.place) return 'Nothing to open for this row'
  return undefined
}

/** Lists that can add equipment in a plan: not the ones that only report. */
export const showsAdd = (list: InventoryList) =>
  list !== 'problems' && list !== 'work'

/** Why a one-row command is off when zero or several rows are ticked. */
export const ONE_ROW = 'Needs one row'

export interface BarCommand {
  id: RowCommandId
  label: string
  danger?: boolean
  /** Why it is off; this is also the button's title. */
  disabled?: string
}

/**
 * The command bar's one-row commands. They act on `row`, the one selected row
 * that is still listed (none when zero or several are selected).
 */
export function barCommands(
  ctx: CommandContext,
  row: CommandRow | undefined,
): BarCommand[] {
  const none = row ? undefined : ONE_ROW
  if (ctx.list === 'racks')
    return [{ id: 'phys', label: 'Show in Physical', disabled: none }]
  if (ctx.list === 'problems' || ctx.list === 'work') {
    // A container opens its place; a removed object opens nothing.
    const nothing = none ?? (row ? nothingToOpen(row) : undefined)
    return [
      { id: 'open', label: 'Open details', disabled: nothing },
      { id: 'phys', label: 'Show in Physical', disabled: nothing },
      ...editDetails(ctx, row ?? { proposed: false, cableId: undefined }).map(
        (c) => ({ ...c, disabled: nothing ?? c.disabled }),
      ),
    ]
  }
  const commands: BarCommand[] = [
    { id: 'open', label: 'Open details', disabled: none },
    { id: 'focus', label: 'Show on map', disabled: none },
    { id: 'phys', label: 'Show in Physical', disabled: none },
  ]
  const locked = lockedPlan(ctx)
  if ((ctx.canEdit || locked) && ctx.list === 'equipment')
    commands.push({
      id: 'delete',
      label: 'Delete…',
      danger: true,
      disabled:
        locked ??
        none ??
        (row?.proposed ? 'Use Changes to undo a proposed item' : undefined),
    })
  if ((ctx.canEdit || locked) && ctx.list !== 'equipment')
    commands.push({
      id: 'disconnect',
      label: 'Disconnect…',
      danger: true,
      disabled:
        locked ??
        none ??
        (row?.cableId ? undefined : 'Select one connected row'),
    })
  return commands
}

export interface MenuCommand {
  id: RowCommandId
  label: string
  danger?: boolean
  separatorBefore?: boolean
  /** Why it is off; shown as the item's title. */
  disabled?: string
}

/** The ⋯ menu of one row. */
export function menuCommands(
  ctx: CommandContext,
  row: CommandRow,
): MenuCommand[] {
  if (ctx.list === 'racks') return [{ id: 'phys', label: 'Show in Physical' }]
  if (ctx.list === 'problems' || ctx.list === 'work') {
    const disabled = nothingToOpen(row)
    return [
      { id: 'open', label: 'Open details', ...(disabled ? { disabled } : {}) },
      {
        id: 'phys',
        label: 'Show in Physical',
        ...(disabled ? { disabled } : {}),
      },
      ...editDetails(ctx, row).map((c) => ({
        ...c,
        ...(disabled ? { disabled } : {}),
      })),
    ]
  }
  if (ctx.list === 'equipment') {
    const items: MenuCommand[] = [
      { id: 'open', label: 'Open details' },
      { id: 'focus', label: 'Show on map' },
      { id: 'phys', label: 'Show in Physical' },
      { id: 'ports', label: 'View its ports' },
    ]
    const locked = lockedPlan(ctx)
    if ((ctx.canEdit || locked) && !row.proposed)
      items.push({
        id: 'delete',
        label: 'Delete…',
        danger: true,
        separatorBefore: true,
        ...(locked ? { disabled: locked } : {}),
      })
    return items
  }
  const items: MenuCommand[] = [
    {
      id: 'phys',
      label:
        ctx.list === 'ports' ? 'Show in Physical' : 'Show A end in Physical',
    },
    { id: 'open', label: 'Open equipment details' },
    { id: 'focus', label: 'Show equipment on map' },
  ]
  const locked = lockedPlan(ctx)
  const off = locked ? { disabled: locked } : {}
  if (ctx.list === 'ports' && ctx.installed)
    items.push({
      id: 'editport',
      label: 'Edit port details',
      ...(ctx.fixWhy ? { disabled: ctx.fixWhy } : {}),
    })
  if (ctx.list === 'ports' && (ctx.canEdit || locked) && !row.cableId)
    items.push({
      id: 'connect',
      label: 'Connect…',
      separatorBefore: true,
      ...off,
    })
  if ((ctx.canEdit || locked) && row.cableId)
    items.push({
      id: 'disconnect',
      label: 'Disconnect…',
      danger: true,
      separatorBefore: true,
      ...off,
    })
  return items
}

export type ManyCommandId =
  'edit' | 'setModel' | 'deleteMany' | 'disconnectMany' | 'labels'

export interface ManyCommand {
  id: ManyCommandId
  label: string
  danger?: boolean
  /** Why it is off, in words; also the button's title. */
  disabled?: string
  /** The same reason as pieces, for the selection bar's line of reasons. */
  reason?: TextPiece[]
}

/** A command with its reason when `disabledReason` gives one. */
const withReason = (
  command: Omit<ManyCommand, 'disabled' | 'reason'>,
  reason: TextPiece[] | null,
): ManyCommand =>
  reason ? { ...command, disabled: piecesText(reason), reason } : command

/**
 * The command bar's commands on the selected rows (all of them, however many).
 * Each says why it is off (`disabledReason`). Delete… is shown on Equipment
 * everywhere, off outside a draft that can be edited; Edit details… also works
 * on Installed. `listed` is how many rows the list shows (Print labels…).
 */
export function manyCommands(
  ctx: CommandContext,
  rows: readonly CommandRow[],
  listed = 1,
): ManyCommand[] {
  const out: ManyCommand[] = []
  const n = rows.length
  const selection = { rows, listed }
  if (ctx.list === 'equipment' || ctx.list === 'ports')
    out.push(
      withReason(
        { id: 'edit', label: 'Edit details…' },
        disabledReason('edit', selection, ctx),
      ),
    )
  if (ctx.list === 'equipment') {
    // Set model… (D51) is a direct fix of installed switches; the dialog lists what it skips.
    out.push(
      withReason(
        { id: 'setModel', label: 'Set model…' },
        disabledReason('setModel', selection, ctx),
      ),
    )
    out.push(
      withReason(
        {
          id: 'deleteMany',
          label: n === 0 || !ctx.canEdit ? 'Delete…' : `Delete ${n}…`,
          danger: true,
        },
        disabledReason('deleteMany', selection, ctx),
      ),
    )
  }
  if (
    (ctx.canEdit || lockedPlan(ctx)) &&
    (ctx.list === 'ports' || ctx.list === 'cables')
  ) {
    const cables = new Set(rows.flatMap((r) => (r.cableId ? [r.cableId] : [])))
    out.push(
      withReason(
        {
          id: 'disconnectMany',
          label:
            cables.size === 0 ? 'Disconnect…' : `Disconnect ${cables.size}…`,
          danger: true,
        },
        disabledReason('disconnectMany', selection, ctx),
      ),
    )
  }
  if (ctx.list === 'cables' || ctx.list === 'work')
    out.push(
      withReason(
        { id: 'labels', label: 'Print labels…' },
        disabledReason('labels', selection, ctx),
      ),
    )
  return out
}

/** Text columns are not narrowed below this share of their width. */
const MIN_SHARE = 0.6
/** The first column (the name) never shrinks below this (D66 R8). */
export const NAME_MIN = 120
/** The Proposed chip shows in the name cell only from this width of the column (D66 R8, call 4). */
export const PROPOSED_CHIP_MIN = 280

/** Whether the Name column has room for the Proposed chip; without it the row's bar and fill say it. */
export const proposedChipFits = (nameWidth: number) =>
  nameWidth >= PROPOSED_CHIP_MIN
/** A header's words need about this much: 6.2 px a letter, plus padding and the sort mark. */
const headerNeed = (label: string) => Math.ceil(label.length * 6.2) + 34

/**
 * The columns' widths in a panel of `room` pixels (beside the check and ⋯
 * columns). With room, each keeps its own width. Without, the text columns
 * narrow in proportion, never below 60% of their width or their header's
 * words, so the table fits and no column sits under the sticky ⋯ column; numbers keep
 * theirs. When even that is too wide, the table scrolls sideways. A room of 0
 * (not measured yet) keeps the widths.
 */
export function fitWidths(columns: readonly Column[], room: number): number[] {
  const own = columns.map((c) => c.width)
  const total = own.reduce((n, w) => n + w, 0)
  if (room <= 0) return own
  if (total <= room) {
    // Name takes the spare width (D66 R8).
    const grow = columns.findIndex((c) => c.grow)
    return grow < 0
      ? own
      : own.map((w, i) => (i === grow ? w + room - total : w))
  }
  const min = columns.map((c) =>
    c.numeric
      ? c.width
      : Math.min(
          c.width,
          Math.max(
            Math.round(c.width * MIN_SHARE),
            headerNeed(c.label),
            c.first ? NAME_MIN : 0,
          ),
        ),
  )
  const slack = own.reduce((n, w, i) => n + (w - min[i]), 0)
  const need = total - room
  if (slack <= need) return min
  return own.map((w, i) => Math.floor(w - ((w - min[i]) * need) / slack))
}

/** One batch of delete_equipment, one command per equipment. */
export function deleteBatch(rows: readonly CommandRow[]): EditCommand {
  const ids = new Set(
    rows.flatMap((r) => (r.equipmentId ? [r.equipmentId] : [])),
  )
  return {
    type: 'batch',
    batch: {
      commands: [...ids].map((id) => ({
        type: 'delete_equipment' as const,
        target: { id },
      })),
    },
  }
}

/** One batch of disconnect_cable, one command per distinct cable. */
export function disconnectBatch(rows: readonly CommandRow[]): EditCommand {
  const ids = new Set(rows.flatMap((r) => (r.cableId ? [r.cableId] : [])))
  return {
    type: 'batch',
    batch: {
      commands: [...ids].map((id) => ({
        type: 'disconnect_cable' as const,
        target: { id },
      })),
    },
  }
}

/** What the toolbar holds: the commands that act on the list (D66 R8). */
export type ListCommandId = 'add' | 'refresh' | 'csv' | 'columns' | 'labels'

/**
 * The toolbar's commands: Add in a plan (where a list can add), Refresh,
 * Export to CSV and Edit columns. Print labels… (Cables and the Work list)
 * prints the listed cables while nothing is ticked, so it sits here then; once
 * rows are ticked it moves to the selection bar.
 */
export function listCommands(
  ctx: CommandContext,
  /** Any row is ticked, listed or hidden by filters: the selection bar is shown. */
  ticking: boolean,
): ListCommandId[] {
  const out: ListCommandId[] = []
  if (showsAdd(ctx.list)) out.push('add')
  out.push('refresh', 'csv', 'columns')
  if (!ticking && (ctx.list === 'cables' || ctx.list === 'work'))
    out.push('labels')
  return out
}

/** A command of the selection bar: a one-row command or one on all the ticked rows. */
export type RowBarCommand =
  | (BarCommand & { many?: undefined; reason?: undefined })
  | (ManyCommand & { many: true })

/**
 * The selection bar's commands, left to right: the one-row commands (off with
 * "Needs one row" unless exactly one row is ticked; Delete… and Disconnect…
 * give way to Delete N… and Disconnect N… from two rows), then the commands on
 * all the ticked rows. `listed` is how many rows the list shows.
 */
export function rowCommands(
  ctx: CommandContext,
  rows: readonly CommandRow[],
  listed: number,
): RowBarCommand[] {
  const n = rows.length
  const one = barCommands(ctx, n === 1 ? rows[0] : undefined).filter(
    (c) => n < 2 || (c.id !== 'delete' && c.id !== 'disconnect'),
  )
  // In a draft, Delete N… and Disconnect N… are for two or more rows; one keeps
  // its confirm. Elsewhere Delete… stays, off, with its reason.
  const many = manyCommands(ctx, rows, listed).filter(
    (c) =>
      (c.id !== 'deleteMany' && c.id !== 'disconnectMany') ||
      !ctx.canEdit ||
      n >= 2,
  )
  return [...one, ...many.map((c) => ({ ...c, many: true as const }))]
}

const bare = (label: string) => label.replace(/…$/, '')
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`)
const andList = (words: readonly string[]) =>
  words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`

/**
 * The selection bar's one line of reasons, at its end: why each command is
 * off, in the bar's order, then which commands need one row ("Open details,
 * Show on map and Show in Physical need one row."). Empty when all are on.
 * Plain words only; the page cuts it with "…" and keeps it whole in its tooltip.
 */
export function reasonsLine(
  commands: readonly RowBarCommand[],
  ticked: number,
): string {
  const parts: string[] = []
  const needOne: string[] = []
  for (const c of commands) {
    if (c.disabled === undefined) continue
    if (c.many) {
      parts.push(sentence(c.reason ? piecesText(c.reason) : c.disabled))
    } else if (c.disabled === ONE_ROW) {
      if (ticked !== 1) needOne.push(bare(c.label))
    } else
      parts.push(`${bare(c.label)} is off: ${sentence(lowerFirst(c.disabled))}`)
  }
  if (needOne.length)
    parts.push(
      `${andList(needOne)} ${needOne.length === 1 ? 'needs' : 'need'} one row.`,
    )
  return parts.join(' ')
}

/** What each list counts in the page head's facts strip. */
const FACT_LABEL: Record<InventoryList, string> = {
  equipment: 'equipment',
  ports: 'ports and positions',
  cables: 'cables',
  racks: 'racks',
  problems: 'problems',
  work: 'lines',
}

/**
 * The page head's facts (D66 R8): how many rows the list holds ("16
 * equipment") and, in a plan, how many of them the plan adds ("2 proposed").
 */
export function headFacts(
  list: InventoryList,
  rows: readonly Pick<InventoryRow, 'proposed'>[],
  inPlan: boolean,
): { value: string; label: string }[] {
  const facts = [{ value: count(rows.length), label: FACT_LABEL[list] }]
  if (inPlan)
    facts.push({
      value: count(rows.filter((r) => r.proposed).length),
      label: 'proposed',
    })
  return facts
}
