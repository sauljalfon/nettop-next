import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { APIError, changePassword } from '../../shared/api'
import Field from '../../shared/ui/Field'
import DiscardConfirm from '../planning/DiscardConfirm'
import { useInlineDialog } from '../planning/useInlineDialog'
import { checkNewPassword, fieldOf, type PasswordField } from './passwordForm'
import { en } from './strings'

/** The `data-opener` focus returns to when the dialog closes: the account button. */
export const ACCOUNT_OPENER = 'account:menu'

/**
 * Change password… from the account menu: the current password, the new one
 * twice. The other sessions of the account are signed out; this one stays.
 */
export default function ChangePasswordDialog({
  username,
  onClose,
  onChanged,
}: {
  /** Whose password: for a password manager. */
  username: string
  onClose: () => void
  onChanged: () => void
}) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [sending, setSending] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<{
    message: string
    field?: PasswordField
  }>()
  const dirty = !!(current || password || repeat)
  const cancel = () => (dirty ? setAsking(true) : onClose())
  const dialog = useInlineDialog<HTMLDivElement>(cancel, ACCOUNT_OPENER)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    const problem = checkNewPassword(password, repeat)
    if (problem) {
      setError(problem)
      return
    }
    setSending(true)
    setError(undefined)
    try {
      await changePassword(password, current)
      onChanged()
    } catch (e) {
      setError({
        message: e instanceof Error ? e.message : String(e),
        field: e instanceof APIError ? fieldOf(e.code) : undefined,
      })
      setSending(false)
    }
  }
  const invalid = (field: PasswordField) => error?.field === field || undefined
  // Modal: Tab stays inside the dialog.
  const trap = (event: KeyboardEvent<HTMLDivElement>) => {
    dialog.onKeyDown(event)
    if (event.key !== 'Tab') return
    const all = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        'input:not([disabled]):not([hidden]), button:not([disabled])',
      ),
    ]
    if (all.length === 0) return
    const first = all[0]!
    const last = all[all.length - 1]!
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
  // On document.body, so the scrim covers the whole frame (the status line too).
  return createPortal(
    <div className="account-scrim">
      <div
        {...dialog}
        onKeyDown={trap}
        className="account-dialog drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="change-password-title"
        data-testid="change-password"
      >
        <h2 id="change-password-title">{en.changePassword.title}</h2>
        <form
          className="account-form"
          method="post"
          onSubmit={submit}
          noValidate
        >
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={username}
            readOnly
            hidden
          />
          <Field label={en.changePassword.current}>
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="current-password"
                aria-invalid={invalid('current')}
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            )}
          </Field>
          <Field label={en.changePassword.password}>
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="new-password"
                aria-invalid={invalid('password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
          </Field>
          <Field label={en.changePassword.repeat} hint={en.changePassword.hint}>
            {(id) => (
              <input
                id={id}
                type="password"
                autoComplete="new-password"
                aria-invalid={invalid('repeat')}
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
              />
            )}
          </Field>
          {error && (
            <p className="account-error" role="alert">
              {error.message}
            </p>
          )}
          {asking ? (
            <DiscardConfirm
              question={[{ text: en.changePassword.discard }]}
              openerKey="account:change-password-cancel"
              onDiscard={onClose}
              onKeep={() => setAsking(false)}
            />
          ) : (
            <div className="account-actions">
              <button type="submit" className="btn primary" disabled={sending}>
                {en.changePassword.submit}
              </button>
              <button
                type="button"
                className="btn quiet"
                data-opener="account:change-password-cancel"
                onClick={cancel}
              >
                {en.changePassword.cancel}
              </button>
            </div>
          )}
        </form>
      </div>
    </div>,
    document.body,
  )
}
