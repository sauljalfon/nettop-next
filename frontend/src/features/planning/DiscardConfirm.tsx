import type { TextPiece } from '../../shared/textPieces'
import Pieces from '../../shared/ui/Pieces'
import { ConfirmShell } from './ConfirmShell'

/**
 * The question a half-filled form asks before anything drops its typing:
 * Discard goes on, Keep editing (or Escape) returns to the form. The question
 * is pieces so a name stays its own piece.
 */
export default function DiscardConfirm({
  question,
  openerKey,
  onDiscard,
  onKeep,
}: {
  question: readonly TextPiece[]
  /** The `data-opener` the focus goes back to when the question closes. */
  openerKey: string
  onDiscard: () => void
  onKeep: () => void
}) {
  return (
    <ConfirmShell
      label="Discard changes"
      openerKey={openerKey}
      onClose={onKeep}
    >
      <p>
        <Pieces pieces={question} />
      </p>
      <div className="form-actions">
        <button type="button" className="btn" onClick={onDiscard}>
          Discard
        </button>
        <button type="button" className="btn primary" onClick={onKeep}>
          Keep editing
        </button>
      </div>
    </ConfirmShell>
  )
}
