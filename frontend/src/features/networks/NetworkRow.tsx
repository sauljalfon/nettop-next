import { useState } from 'react'
import { updateNetwork } from '../../shared/api'
import type { Network } from '../../shared/types'
import Name from '../../shared/ui/Name'
import { useInlineDialog } from '../planning/useInlineDialog'
import { failure } from './failure'
import InlineField from './InlineField'
import { validateNetworkName } from './model'
import type { TextPiece } from '../../shared/textPieces'
import Icon from '../../shared/ui/Icon'

/** What is open on this row; the drawer allows one form at a time. */
export type RowMode = 'rename' | 'picker' | 'remove' | 'checking' | undefined

export const opener = (kind: string, id?: string) =>
  id ? `network:${kind}:${id}` : `network:${kind}`

/** One line under a row, in the error color. */
export const ErrorLine = ({ message }: { message: string }) => (
  <span className="field-error" role="alert">
    {message}
  </span>
)

/** The name cell while renaming: the field, ✓ and ✕, with Escape and focus return. */
function RenameCell({
  network,
  networks,
  onChanged,
  onClose,
}: {
  network: Network
  networks: readonly Network[]
  onChanged: (message: readonly TextPiece[]) => Promise<void>
  onClose: () => void
}) {
  const [draft, setDraft] = useState(network.name)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useInlineDialog<HTMLTableCellElement>(
    onClose,
    opener('rename', network.id),
  )
  const save = async () => {
    if (busy) return
    const problem = validateNetworkName(draft, networks, network.id)
    if (problem) return setError(problem)
    setBusy(true)
    try {
      await updateNetwork(network.id, { name: draft })
      await onChanged([
        { text: 'Renamed ' },
        { name: network.name },
        { text: ' to ' },
        { name: draft.trim() },
      ])
      onClose()
    } catch (e) {
      setError(failure(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <td colSpan={3} className="network-editing" {...dialog}>
      <div className="network-edit-line">
        <InlineField
          label="Network name"
          value={draft}
          busy={busy}
          invalid={!!error}
          cancelLabel="Cancel rename"
          onChange={(v) => {
            setDraft(v)
            setError('')
          }}
          onSave={() => void save()}
          onCancel={onClose}
        />
      </div>
      {error && <ErrorLine message={error} />}
    </td>
  )
}

/**
 * A network's row: swatch button (opens the picker), name, device count, a
 * pencil to rename in place and a quiet Remove…. Forms open under the row.
 */
export default function NetworkRow({
  network,
  networks,
  color,
  count,
  mode,
  readOnly,
  onOpen,
  onClose,
  onRemove,
  onChanged,
}: {
  network: Network
  networks: readonly Network[]
  color: string
  count: number
  mode: RowMode
  /** M7 T6: not an Admin: the swatch and the name only, no actions. */
  readOnly?: boolean
  onOpen: (mode: 'rename' | 'picker') => void
  onClose: () => void
  onRemove: () => void
  onChanged: (message: readonly TextPiece[]) => Promise<void>
}) {
  return (
    <tr
      className="network-row"
      data-testid="network-row"
      data-network-id={network.id}
    >
      <td className="col-dot">
        {readOnly ? (
          <span
            className="network-swatch"
            data-testid="network-swatch"
            style={{ background: color }}
          />
        ) : (
          <button
            className="network-swatch-button"
            aria-label={`Change the colour of ${network.name}`}
            aria-expanded={mode === 'picker'}
            {...{ 'data-opener': opener('picker', network.id) }}
            onClick={() => (mode === 'picker' ? onClose() : onOpen('picker'))}
          >
            <span
              className="network-swatch"
              data-testid="network-swatch"
              style={{ background: color }}
            />
          </button>
        )}
      </td>
      {mode === 'rename' ? (
        <RenameCell
          network={network}
          networks={networks}
          onChanged={onChanged}
          onClose={onClose}
        />
      ) : (
        <>
          <td className="col-label network-name">
            <Name text={network.name} className="name-cut" />
          </td>
          <td className="network-count">
            {count} {count === 1 ? 'device' : 'devices'}
          </td>
          <td className="col-actions network-actions">
            {!readOnly && (
              <>
                <button
                  className="row-action"
                  aria-label={`Rename ${network.name}`}
                  title={`Rename ${network.name}`}
                  {...{ 'data-opener': opener('rename', network.id) }}
                  onClick={() => onOpen('rename')}
                >
                  <Icon name="edit" />
                </button>
                <button
                  className="btn quiet"
                  disabled={mode === 'checking'}
                  aria-busy={mode === 'checking'}
                  {...{ 'data-opener': opener('remove', network.id) }}
                  onClick={onRemove}
                >
                  Remove…
                </button>
              </>
            )}
          </td>
        </>
      )}
    </tr>
  )
}
