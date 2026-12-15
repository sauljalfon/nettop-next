import { useState, type FormEvent } from 'react'
import type { Plan } from '../../shared/types'
import Field from '../../shared/ui/Field'
import { errorMessage } from '../planning/editing'
import { useInlineDialog } from '../planning/useInlineDialog'
import { draftNotes } from './draftNotes'
import { en } from './strings'
import { approval, type OnSaved } from './useApproval'

export const REQUEST_OPENER = 'approval:request'

/**
 * Request approval (the demo's step 4): an optional note for the Editors.
 * Escape or Cancel closes it and focus returns to Request approval; the note
 * typed is kept for the session (`draftNotes`).
 */
export default function RequestForm({
  plan,
  onClose,
  onSaved,
}: {
  plan: Plan
  onClose: () => void
  onSaved: OnSaved
}) {
  const [note, setNote] = useState(() => draftNotes.get(plan.id, 'request'))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialog = useInlineDialog<HTMLFormElement>(onClose, REQUEST_OPENER)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await approval.request(plan, note, onSaved)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <form
      {...dialog}
      className="approval-form"
      data-testid="request-form"
      aria-labelledby="request-form-title"
      onSubmit={submit}
      noValidate
    >
      <strong id="request-form-title">{en.requestForm.title}</strong>
      <Field label={en.requestForm.note} error={error || undefined}>
        {(id) => (
          <textarea
            id={id}
            value={note}
            maxLength={500}
            placeholder={en.requestForm.placeholder}
            onChange={(e) => {
              setNote(e.target.value)
              draftNotes.set(plan.id, 'request', e.target.value)
            }}
          />
        )}
      </Field>
      <span className="hint">{en.requestForm.hint}</span>
      <div className="actions">
        <button className="btn primary" disabled={busy}>
          {busy ? en.requestForm.sending : en.requestForm.submit}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          {en.requestForm.cancel}
        </button>
      </div>
    </form>
  )
}
