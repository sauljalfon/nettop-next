import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { APIError, deleteNetwork } from '../../shared/api'
import type { Network, NetworkUsage } from '../../shared/types'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { usagePieces } from './model'
import { useInlineDialog } from '../planning/useInlineDialog'
import { failure, isGone } from './failure'
import { ErrorLine, opener } from './NetworkRow'
import type { TextPiece } from '../../shared/textPieces'

/** What the usage call found: how it is used, or that the network is already gone. */
export type RemoveCheck =
  { usage: NetworkUsage } | { gone: true } | { error: string }

const inUse = (u: NetworkUsage) => u.installed > 0 || u.drafts.length > 0

/**
 * Under a row after `Remove…` asked the server what uses the network: a
 * refusal that says what uses it, or a confirm. A 409 from the delete itself
 * turns the confirm into the same refusal; a 404 means it is already gone.
 */
export default function RemoveNetwork({
  network,
  check,
  onChanged,
  onClose,
}: {
  network: Network
  check: RemoveCheck
  onChanged: (message: readonly TextPiece[]) => Promise<void>
  onClose: () => void
}) {
  const [usage, setUsage] = useState<NetworkUsage | undefined>(
    'usage' in check ? check.usage : undefined,
  )
  const [gone, setGone] = useState('gone' in check)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useInlineDialog<HTMLDivElement>(
    onClose,
    opener('remove', network.id),
  )

  const remove = async () => {
    if (busy) return
    setBusy(true)
    try {
      await deleteNetwork(network.id)
      await onChanged([{ name: network.name }, { text: ' removed.' }])
      onClose()
    } catch (e) {
      if (e instanceof APIError && e.status === 409 && e.usage)
        setUsage(e.usage)
      else if (isGone(e)) {
        setGone(true)
        await onChanged([
          { name: network.name },
          { text: ' was already removed.' },
        ])
      } else setError(failure(e))
    } finally {
      setBusy(false)
    }
  }

  if ('error' in check)
    return (
      <div className="network-well" {...dialog}>
        <ErrorLine message={check.error} />
        <div className="network-buttons">
          <button className="btn" onClick={onClose}>
            OK
          </button>
        </div>
      </div>
    )
  if (gone)
    return (
      <div className="network-well" {...dialog}>
        <p className="network-sentence">
          <Name text={network.name} /> was already removed.
        </p>
        <div className="network-buttons">
          <button className="btn" onClick={onClose}>
            OK
          </button>
        </div>
      </div>
    )
  if (usage && inUse(usage))
    return (
      <div className="network-well network-refuse" role="alert" {...dialog}>
        <AlertTriangle size={14} aria-hidden />
        <div>
          <p className="network-sentence">
            <Name text={network.name} /> can't be removed. Used by{' '}
            <Pieces pieces={usagePieces(usage)} />.
          </p>
          <p className="network-hint">
            Remove those switches in a plan, or remove them from the drafts,
            first.
          </p>
          <button className="btn" onClick={onClose}>
            OK
          </button>
        </div>
      </div>
    )
  return (
    <div className="network-well" {...dialog}>
      <p className="network-sentence">
        Remove <Name text={network.name} />? Nothing uses it, in Installed or in
        any draft.
      </p>
      {error && <ErrorLine message={error} />}
      <div className="network-buttons">
        <button
          className="btn danger"
          disabled={busy}
          onClick={() => void remove()}
        >
          Remove
        </button>
        <button className="btn" disabled={busy} onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}
