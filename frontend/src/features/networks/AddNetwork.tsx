import { useId, useState } from 'react'
import { createNetwork } from '../../shared/api'
import type { Network } from '../../shared/types'
import Name from '../../shared/ui/Name'
import { useInlineDialog } from '../planning/useInlineDialog'
import { DEFAULT_COLORS, nextColor } from './colors'
import { failure } from './failure'
import { ErrorLine, opener } from './NetworkRow'
import { MAX_NAME_LENGTH, validateNetworkName } from './model'
import type { TextPiece } from '../../shared/textPieces'
import Icon from '../../shared/ui/Icon'

function AddForm({
  networks,
  onChanged,
  onClose,
}: {
  networks: readonly Network[]
  onChanged: (message: readonly TextPiece[]) => Promise<void>
  onClose: () => void
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const id = useId()
  const dialog = useInlineDialog<HTMLDivElement>(onClose, opener('add'))
  const next = nextColor(networks)
  const label = DEFAULT_COLORS.find((c) => c.hex === next)?.name
  const add = async () => {
    if (busy) return
    const problem = validateNetworkName(name, networks)
    if (problem) return setError(problem)
    setBusy(true)
    try {
      // No colour is sent: the server picks the same next one.
      const created = await createNetwork(name)
      await onChanged([{ text: 'Added ' }, { name: created.name }])
      onClose()
    } catch (e) {
      setError(failure(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="network-well" {...dialog}>
      <label className="network-label" htmlFor={id}>
        Network name
      </label>
      <div className="network-add-line">
        <span
          className="network-swatch"
          data-testid="network-swatch"
          style={{ background: next }}
          aria-hidden
        />
        <input
          id={id}
          className="network-input"
          maxLength={MAX_NAME_LENGTH * 2}
          autoComplete="off"
          aria-invalid={!!error}
          value={name}
          disabled={busy}
          onChange={(e) => {
            setName(e.target.value)
            setError('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void add()
          }}
        />
      </div>
      <p className="network-hint">
        It starts with the next colour,{' '}
        {label ? <Name text={label} /> : 'the next default'}. Change it any time
        with its swatch.
      </p>
      {error && <ErrorLine message={error} />}
      <div className="network-buttons">
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => void add()}
        >
          Add network
        </button>
        <button className="btn" disabled={busy} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The last row: `+ Add network`, which opens the add form in place. */
export default function AddNetwork({
  networks,
  open,
  onOpen,
  onClose,
  onChanged,
}: {
  networks: readonly Network[]
  open: boolean
  onOpen: () => void
  onClose: () => void
  onChanged: (message: readonly TextPiece[]) => Promise<void>
}) {
  return (
    <tr className="network-add-row" data-testid="network-add-row">
      <td colSpan={4}>
        {open ? (
          <AddForm
            networks={networks}
            onChanged={onChanged}
            onClose={onClose}
          />
        ) : (
          <button
            className="network-add"
            {...{ 'data-opener': opener('add') }}
            onClick={onOpen}
          >
            <Icon name="add" /> Add network
          </button>
        )}
      </td>
    </tr>
  )
}
