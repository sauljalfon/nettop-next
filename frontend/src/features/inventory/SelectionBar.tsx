import Pieces from '../../shared/ui/Pieces'
import Icon, { type IconName } from '../../shared/ui/Icon'
import { OPENER } from '../planning/useInlineDialog'
import type { ManyCommandId, RowBarCommand, RowCommandId } from './model'
import { CommandIcon } from './RowMenu'

/** The icon of each command on all the ticked rows (and of Print labels… in the toolbar). */
export const MANY_ICON: Record<ManyCommandId, IconName> = {
  edit: 'edit',
  setModel: 'model',
  deleteMany: 'delete',
  disconnectMany: 'disconnect',
  labels: 'label',
}

/**
 * One command button: off but focusable (aria-disabled), its reason as its
 * tooltip and its description.
 */
export function CommandButton({
  command,
  onRun,
}: {
  command: RowBarCommand
  onRun: () => void
}) {
  const c = command
  const off = c.disabled !== undefined
  const describedBy = off ? `inv-reason-${c.id}` : undefined
  return (
    <span className="inv-cmd">
      <button
        className={`btn quiet${c.danger ? ' danger-outline' : ''}`}
        aria-disabled={off || undefined}
        title={c.disabled}
        aria-describedby={describedBy}
        {...{ [OPENER]: c.many ? `many:${c.id}` : `one:${c.id}` }}
        onClick={() => {
          if (!off) onRun()
        }}
      >
        {c.many ? <Icon name={MANY_ICON[c.id]} /> : <CommandIcon id={c.id} />}
        {c.label}
      </button>
      {off && (
        <span id={describedBy} className="sr-only">
          {c.many && c.reason ? <Pieces pieces={c.reason} /> : c.disabled}
        </span>
      )}
    </span>
  )
}

/**
 * The selection bar (D66 R8): in the filter row's place while rows are ticked.
 * "2 selected · Clear", a rule, the row commands, and at the end one line of
 * reasons, cut with "…" and whole in its tooltip.
 */
export default function SelectionBar({
  count,
  hidden,
  commands,
  line,
  onClear,
  onOne,
  onMany,
}: {
  count: string
  hidden?: string
  commands: readonly RowBarCommand[]
  line: string
  onClear: () => void
  onOne: (id: RowCommandId) => void
  onMany: (id: ManyCommandId) => void
}) {
  return (
    <div className="inv-selbar" role="toolbar" aria-label="Selected rows">
      <span className="inv-batch" data-inventory-batch>
        <b>{count}</b>
        <span aria-hidden="true">·</span>
        <button className="inv-link" onClick={onClear}>
          Clear
        </button>
        {hidden && <span className="inv-hidden-count">{hidden}</span>}
      </span>
      {commands.length > 0 && (
        <span className="inv-selbar-rule" aria-hidden="true" />
      )}
      {commands.map((c) => (
        <CommandButton
          key={c.id}
          command={c}
          onRun={() => (c.many ? onMany(c.id) : onOne(c.id))}
        />
      ))}
      {line && (
        <span className="inv-why" title={line} data-inventory-why>
          {line}
        </span>
      )}
    </div>
  )
}
