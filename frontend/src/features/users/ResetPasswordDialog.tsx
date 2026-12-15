import { useState, type FormEvent } from 'react'
import { resetUserPassword } from '../../shared/api'
import type { User } from '../../shared/types'
import Field from '../../shared/ui/Field'
import Pieces from '../../shared/ui/Pieces'
import Modal from '../account/Modal'
import { checkNewPassword } from '../account/passwordForm'
import DiscardConfirm from '../planning/DiscardConfirm'
import { en } from './strings'

/** Reset password…: a new password the Admin gives the user; they are signed out everywhere. */
export default function ResetPasswordDialog({
  user,
  openerKey,
  onClose,
  onReset,
}: {
  user: User
  openerKey: string
  onClose: () => void
  onReset: () => void
}) {
  const [password, setPassword] = useState('')
  const [sending, setSending] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string>()
  const cancel = () => (password ? setAsking(true) : onClose())
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    const problem = checkNewPassword(password, password)
    if (problem) {
      setError(problem.message)
      return
    }
    setSending(true)
    setError(undefined)
    try {
      await resetUserPassword(user.id, password)
      onReset()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setSending(false)
    }
  }
  return (
    <Modal
      labelledBy="reset-password-title"
      testId="reset-password"
      openerKey={openerKey}
      onCancel={cancel}
    >
      <h2 id="reset-password-title">
        <Pieces pieces={en.reset.title(user.displayName)} />
      </h2>
      <form className="account-form" method="post" onSubmit={submit} noValidate>
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={user.username}
          readOnly
          hidden
        />
        <Field label={en.reset.password} hint={en.reset.hint}>
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="new-password"
              aria-invalid={error ? true : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <p className="account-help">{en.reset.note}</p>
        {error && (
          <p className="account-error" role="alert">
            {error}
          </p>
        )}
        {asking ? (
          <DiscardConfirm
            question={[{ text: en.reset.discard }]}
            openerKey="users:reset-cancel"
            onDiscard={onClose}
            onKeep={() => setAsking(false)}
          />
        ) : (
          <div className="account-actions">
            <button type="submit" className="btn primary" disabled={sending}>
              {en.reset.submit}
            </button>
            <button
              type="button"
              className="btn quiet"
              data-opener="users:reset-cancel"
              onClick={cancel}
            >
              {en.reset.cancel}
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
}
