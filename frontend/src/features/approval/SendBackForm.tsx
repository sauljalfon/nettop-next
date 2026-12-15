import { useState, type FormEvent } from 'react'
import type { Plan } from '../../shared/types'
import Field from '../../shared/ui/Field'
import Pieces from '../../shared/ui/Pieces'
import Name from '../../shared/ui/Name'
import { errorMessage } from '../planning/editing'
import { useInlineDialog } from '../planning/useInlineDialog'
import { draftNotes } from './draftNotes'
import { en, sendBackHint, sendBackTitle } from './strings'
import { approval, type OnSaved } from './useApproval'
import './approval.css'

/** The `data-opener` of Review's Send back… button: focus returns there. */
export const SEND_BACK_OPENER = 'approval:send-back'

/**
 * Send back (the demo's step 5): to the draft's requester, with a required
 * note. Nothing is recorded. The note typed is kept for the session.
 */
export default function SendBackForm({
  plan,
  onBack,
  onSaved,
  onSent,
}: {
  plan: Plan
  /** Back to review. */
  onBack: () => void
  onSaved: OnSaved
  onSent: (plan: Plan) => void
}) {
  const to = (plan.requestedBy ?? plan.createdBy)?.displayName ?? ''
  const [note, setNote] = useState(() => draftNotes.get(plan.id, 'sendBack'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // Focus on the note when it opens, Escape = Back to review, and focus back
  // on Send back… when it closes (answer 19).
  const dialog = useInlineDialog<HTMLFormElement>(onBack, SEND_BACK_OPENER)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!note.trim()) return setError(en.sendBack.noteRequired)
    setBusy(true)
    setError('')
    try {
      onSent(await approval.sendBack(plan, note, onSaved))
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <form
      {...dialog}
      className="approval-form"
      data-testid="send-back-form"
      aria-labelledby="send-back-title"
      onSubmit={submit}
      noValidate
    >
      <strong id="send-back-title">
        <Pieces pieces={sendBackTitle(plan.name)} />
      </strong>
      <span className="hint">
        {en.sendBack.to} <Name text={to} />
      </span>
      <Field label={en.sendBack.note} error={error || undefined}>
        {(id) => (
          <textarea
            id={id}
            value={note}
            maxLength={500}
            placeholder={en.sendBack.placeholder}
            onChange={(e) => {
              setNote(e.target.value)
              draftNotes.set(plan.id, 'sendBack', e.target.value)
            }}
          />
        )}
      </Field>
      <span className="hint">
        <Pieces pieces={sendBackHint(to)} />
      </span>
      <div className="actions">
        <button className="btn primary" disabled={busy}>
          {busy ? en.sendBack.sending : en.sendBack.submit}
        </button>
        <button type="button" className="btn" onClick={onBack}>
          {en.sendBack.back}
        </button>
      </div>
    </form>
  )
}
