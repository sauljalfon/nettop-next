import { useId, useState } from 'react'
import { networksOf } from '../../shared/networks'
import { piecesText } from '../../shared/textPieces'
import type { Snapshot } from '../../shared/types'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { EditError } from './ConfirmShell'
import DiscardConfirm from './DiscardConfirm'
import type { PlanEdit } from './editing'
import {
  NETWORKS_FIELD,
  NETWORKS_NOTE,
  NETWORKS_SAVE,
  networksForm,
} from './networksModel'
import { useAsyncAction } from './useAsyncAction'
import { useInlineDialog } from './useInlineDialog'
import './editing.css'

/**
 * Networks… of a router or firewall in a draft (the equipment page's ⋯ menu),
 * inline under the bar: a tick per network, all equal, and one set_networks
 * command. Changed ticks ask before they are dropped.
 */
export default function NetworksForm({
  snapshot,
  index,
  equipmentId,
  edit,
  openerKey,
  onClose,
}: {
  /** The draft's proposed topology. */
  snapshot: Snapshot
  index: SnapshotIndex
  equipmentId: string
  edit: PlanEdit
  /** The `data-opener` the focus returns to when the form closes. */
  openerKey: string
  onClose: () => void
}) {
  const id = useId()
  // The ticks start from the networks when the form opened.
  const [before] = useState(() => networksOf(index, { id: equipmentId }))
  const [ticked, setTicked] = useState<ReadonlySet<string>>(
    () => new Set(before),
  )
  const action = useAsyncAction()
  const [asking, setAsking] = useState(false)
  const model = networksForm(snapshot, index, equipmentId, ticked)
  const dirty =
    ticked.size !== before.length || before.some((n) => !ticked.has(n))
  const leave = () => (dirty ? setAsking(true) : onClose())
  const dialog = useInlineDialog<HTMLFormElement>(leave, openerKey)
  const tick = (networkId: string, on: boolean) => {
    setTicked((old) => {
      const next = new Set(old)
      if (on) next.add(networkId)
      else next.delete(networkId)
      return next
    })
    action.clear()
  }
  return (
    <form
      {...dialog}
      className="inline-form proposes networks-form"
      aria-label={piecesText(model.title)}
      data-testid="networks-form"
      onSubmit={(event) => {
        event.preventDefault()
        const command = model.command
        if (!command) return
        void action
          .run(() => edit(command))
          .then((saved) => {
            if (saved) onClose()
            else dialog.ref.current?.focus()
          })
      }}
    >
      <div className="form-head">
        <strong className="form-title">
          <Pieces pieces={model.title} />
        </strong>
      </div>
      <p className="hint">
        <Pieces pieces={model.intro} />
      </p>
      <fieldset className="field">
        <legend className="label">{NETWORKS_FIELD}</legend>
        {snapshot.networks.map((n) => (
          <label key={n.id} htmlFor={`${id}-${n.id}`}>
            <input
              id={`${id}-${n.id}`}
              type="checkbox"
              checked={ticked.has(n.id)}
              disabled={action.pending}
              onChange={(e) => tick(n.id, e.target.checked)}
            />{' '}
            <Name text={n.name} />
          </label>
        ))}
      </fieldset>
      {model.error && (
        <span className="edit-error" role="alert">
          {model.error}
        </span>
      )}
      <p className="hint">{NETWORKS_NOTE}</p>
      <EditError message={action.error} />
      <div className="form-actions">
        <button
          className="btn primary"
          type="submit"
          disabled={!model.canSave || action.pending}
        >
          {NETWORKS_SAVE}
        </button>
        <button
          className="btn"
          type="button"
          data-opener="networks-cancel"
          onClick={leave}
        >
          Cancel
        </button>
      </div>
      {asking && (
        <DiscardConfirm
          question={[{ text: 'Discard the changes?' }]}
          openerKey="networks-cancel"
          onDiscard={onClose}
          onKeep={() => setAsking(false)}
        />
      )}
    </form>
  )
}
