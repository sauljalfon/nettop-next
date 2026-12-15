import { useState, type FormEvent } from 'react'
import { updateUser } from '../../shared/api'
import type { User } from '../../shared/types'
import Field from '../../shared/ui/Field'
import Pieces from '../../shared/ui/Pieces'
import Modal from '../account/Modal'
import DiscardConfirm from '../planning/DiscardConfirm'
import { en } from './strings'

/** Rename… (answer 5c): an Admin fixes a display name; the username never changes. */
export default function RenameUserDialog({
  user,
  openerKey,
  onClose,
  onRenamed,
}: {
  user: User
  openerKey: string
  onClose: () => void
  onRenamed: (before: User, after: User) => void
}) {
  const [name, setName] = useState(user.displayName)
  const [sending, setSending] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()
  const dirty = name !== user.displayName
  const cancel = () => (dirty ? setAsking(true) : onClose())
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    if (!dirty) return onClose()
    setSending(true)
    setError(undefined)
    try {
      onRenamed(user, await updateUser(user.id, { displayName: name.trim() }))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSending(false)
    }
  }
  return (
    <Modal
      labelledBy="rename-user-title"
      testId="rename-user"
      openerKey={openerKey}
      onCancel={cancel}
    >
      <h2 id="rename-user-title">
        <Pieces pieces={en.renameDialog.title(user.displayName)} />
      </h2>
      <form className="account-form" onSubmit={submit} noValidate>
        <Field label={en.renameDialog.displayName} hint={en.renameDialog.hint}>
          {(id) => (
            <input
              id={id}
              dir="auto"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        {error && (
          <p className="account-error" role="alert">
            {error}
          </p>
        )}
        {asking ? (
          <DiscardConfirm
            question={[{ text: en.renameDialog.discard }]}
            openerKey="users:rename-cancel"
            onDiscard={onClose}
            onKeep={() => setAsking(false)}
          />
        ) : (
          <div className="account-actions">
            <button type="submit" className="btn primary" disabled={sending}>
              {en.renameDialog.submit}
            </button>
            <button
              type="button"
              className="btn quiet"
              data-opener="users:rename-cancel"
              onClick={cancel}
            >
              {en.renameDialog.cancel}
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
}
