import { useState, type FormEvent } from 'react'
import { APIError, changePassword } from '../../shared/api'
import Field from '../../shared/ui/Field'
import AccountShell from './AccountShell'
import { checkNewPassword, fieldOf, type PasswordField } from './passwordForm'
import { session } from './session'
import { en } from './strings'

/**
 * After an Admin's reset or at the first sign-in: a new password before
 * anything else. No frame; only Sign out besides Save and go on.
 */
export default function NewPasswordPage({ username }: { username: string }) {
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<{
    message: string
    field?: PasswordField
  }>()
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
      await changePassword(password)
      // Read: the gate opens the frame. Not read: the page stays, and says so.
      if (!(await session.refresh())) {
        setError({ message: en.newPassword.notRead })
        setSending(false)
      }
    } catch (e) {
      setError({
        message: e instanceof Error ? e.message : String(e),
        field: e instanceof APIError ? fieldOf(e.code) : undefined,
      })
      setSending(false)
    }
  }
  const invalid = (field: PasswordField) => error?.field === field || undefined
  return (
    <AccountShell title={en.newPassword.title} testId="new-password">
      <p className="account-lead">{en.newPassword.lead}</p>
      <form className="account-form" method="post" onSubmit={submit} noValidate>
        {/* For a password manager: whose password this is. */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={username}
          readOnly
          hidden
        />
        <Field label={en.newPassword.password} hint={en.newPassword.hint}>
          {(id) => (
            <input
              id={id}
              type="password"
              autoComplete="new-password"
              autoFocus
              aria-invalid={invalid('password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <Field label={en.newPassword.repeat}>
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
        <div className="account-actions">
          <button type="submit" className="btn primary" disabled={sending}>
            {en.newPassword.submit}
          </button>
          <button
            type="button"
            className="btn quiet"
            onClick={() => void session.signOut()}
          >
            {en.newPassword.signOut}
          </button>
        </div>
      </form>
    </AccountShell>
  )
}
