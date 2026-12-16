import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { TextPiece } from '../../shared/textPieces'
import type { Plan } from '../../shared/types'
import Pieces from '../../shared/ui/Pieces'
import Modal from '../account/Modal'
import { errorMessage } from '../planning/editing'
import { en } from './strings'
import { approval, type OnSaved } from './useApproval'

export const TAKE_OVER_OPENER = 'approval:take-over'

/**
 * "Take over {draft}?" (M7's take-over, an Editor's): asked before the draft
 * of an owner who can no longer work on it becomes this user's. A refusal
 * shows the server's sentence in the dialog; a success refetches the plans.
 */
export default function TakeOverConfirm({
  plan,
  title,
  body,
  onSaved,
  onClose,
}: {
  plan: Plan
  title: TextPiece[]
  body: TextPiece[]
  onSaved: OnSaved
  onClose: () => void
}) {
  const client = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const takeOver = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await approval.takeOver(plan, onSaved)
      await client.invalidateQueries({ queryKey: ['plans'] })
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <Modal
      labelledBy="take-over-title"
      testId="take-over"
      openerKey={TAKE_OVER_OPENER}
      onCancel={onClose}
    >
      <h2 id="take-over-title">
        <Pieces pieces={title} />
      </h2>
      <p>
        <Pieces pieces={body} />
      </p>
      {error && (
        <p className="account-error" role="alert">
          {error}
        </p>
      )}
      <div className="account-actions">
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={() => void takeOver()}
        >
          {busy ? en.takeOver.taking : en.takeOver.button}
        </button>
        <button type="button" className="btn quiet" onClick={onClose}>
          {en.takeOver.cancel}
        </button>
      </div>
    </Modal>
  )
}
