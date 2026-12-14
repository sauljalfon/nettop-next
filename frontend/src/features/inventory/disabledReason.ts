import type { TextPiece } from '../../shared/textPieces'
import { BULK_MAX, BULK_PLAN_REFUSAL } from './bulkEdit'
import type { CommandContext } from './model'

/** The batch commands that say why they are off. */
export type ReasonCommand =
  'edit' | 'setModel' | 'deleteMany' | 'labels' | 'disconnectMany'

/** The selected rows still listed, and how many rows the list shows. */
export interface ReasonSelection {
  rows: readonly { proposed: boolean; cableId?: string }[]
  listed: number
}

/** Why a command is off, and whether the selection itself causes it. */
export interface Reason {
  pieces: TextPiece[]
  /** True when the ticked rows cause it; false when the page always has it (a plan, nothing ticked). */
  bySelection: boolean
}

/** The demo's sentence (D64 call 6): Delete on Installed. */
export const DELETE_INSTALLED =
  "Delete is off: the selection holds installed equipment, and Installed is read-only. Open the plan's rows instead."

const TITLE: Record<ReasonCommand, string> = {
  edit: 'Edit details',
  setModel: 'Set model',
  deleteMany: 'Delete',
  labels: 'Print labels',
  disconnectMany: 'Disconnect',
}

const count = (n: number) => n.toLocaleString('en')

/**
 * Why a batch command is off, in words ("Delete is off: …"), or null when it
 * is on. Shown under the batch bar for the command hovered or focused, and as
 * the button's description. Plain words only: no name is joined into them.
 */
export function disabledReason(
  command: ReasonCommand,
  selection: ReasonSelection,
  ctx: CommandContext,
): TextPiece[] | null {
  return reasonOf(command, selection, ctx)?.pieces ?? null
}

/** `disabledReason`, marked with whether the selection causes it (the default line shows only those). */
export function reasonOf(
  command: ReasonCommand,
  selection: ReasonSelection,
  ctx: CommandContext,
): Reason | null {
  const why = (text: string, bySelection: boolean): Reason => ({
    pieces: [{ text: `${TITLE[command]} is off: ${text}` }],
    bySelection,
  })
  const n = selection.rows.length
  const overBy = (k: number, what: string) =>
    why(
      `${count(k)} ${what} are selected, and a batch is up to ${count(BULK_MAX)}. Narrow the selection.`,
      true,
    )
  const over = n > BULK_MAX ? overBy(n, 'rows') : null
  const frozen =
    !ctx.installed && !ctx.canEdit
      ? why("this plan can't be changed. Open a current draft.", false)
      : null
  switch (command) {
    case 'deleteMany':
      if (ctx.installed)
        return n > 0
          ? { pieces: [{ text: DELETE_INSTALLED }], bySelection: true }
          : why(
              'Installed is read-only. Open a plan to delete equipment.',
              false,
            )
      if (frozen) return frozen
      if (n === 0) return why('select the equipment to delete.', false)
      if (selection.rows.some((r) => r.proposed))
        return why(
          'the selection holds equipment this plan adds. Use Changes to undo a proposed item.',
          true,
        )
      return over
    case 'edit':
      if (frozen) return frozen
      if (n === 0) return why('select the rows to edit.', false)
      if (over) return over
      if (!ctx.installed && selection.rows.some((r) => !r.proposed))
        return why(
          `the selection holds installed rows. ${BULK_PLAN_REFUSAL}.`,
          true,
        )
      return null
    case 'setModel':
      if (!ctx.installed)
        return why(
          'a model is set on Installed, as a direct fix. Switch to Installed.',
          false,
        )
      if (n === 0) return why('select the switches to set.', false)
      return over
    case 'disconnectMany': {
      if (n === 0)
        return why('select the rows with a cable to disconnect.', false)
      const cables = new Set(selection.rows.flatMap((r) => r.cableId ?? []))
      if (cables.size === 0)
        return why(
          'no selected row has a cable. Select rows with a cable.',
          true,
        )
      return cables.size > BULK_MAX ? overBy(cables.size, 'cables') : null
    }
    case 'labels':
      if (n === 0 && selection.listed === 0)
        return why(
          `no ${ctx.list === 'work' ? 'line' : 'cable'} is listed. Change the filters.`,
          false,
        )
      return null
  }
}

/**
 * The command whose reason is the line under the batch bar: the one hovered or
 * focused when it is off; otherwise the first whose reason the selection
 * causes, never one the page has in every state (Set model in a plan).
 */
export function whyLine<
  C extends { id: string; reason?: unknown; bySelection?: boolean },
>(commands: readonly C[], pointed: string | undefined): C | undefined {
  return (
    commands.find((c) => c.id === pointed && c.reason) ??
    commands.find((c) => c.reason && c.bySelection)
  )
}
