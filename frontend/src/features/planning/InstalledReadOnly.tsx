import { useContext } from 'react'
import { useSession } from '../account/session'
import { ReadOnlyActions } from './readOnlyActions'
import { readOnlyHint } from './readOnlyHint'

/**
 * The one "Installed is read-only" hint (M5d part 7 a), drawn where Installed
 * is shown and a change is asked for: the sentence, then Open draft and New
 * draft when this account may use them (`readOnlyHint`).
 */
export default function InstalledReadOnly() {
  const state = useSession()
  const { plans, openDraft, newDraft } = useContext(ReadOnlyActions)
  const hint = readOnlyHint(
    state.state === 'signed-in'
      ? state.session
      : state.state === 'guest'
        ? 'guest'
        : undefined,
    plans,
  )
  const open = hint.openDraft && openDraft ? hint.openDraft : undefined
  const create = hint.newDraft && newDraft
  return (
    <div className="read-only-hint" data-testid="read-only-hint">
      <p>{hint.text}</p>
      {(open || create) && (
        <div className="form-actions">
          {open && (
            <button
              type="button"
              className="btn"
              onClick={() => openDraft!(open)}
            >
              Open draft
            </button>
          )}
          {create && (
            <button type="button" className="btn" onClick={() => newDraft!()}>
              New draft
            </button>
          )}
        </div>
      )}
    </div>
  )
}
