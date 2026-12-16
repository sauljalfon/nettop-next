import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { APIError, getHealth } from '../../shared/api'
import Field from '../../shared/ui/Field'
import AccountShell from './AccountShell'
import { session, type SignedOutNote } from './session'
import { checkSignIn } from './signInForm'
import { en } from './strings'

/** Which field a refusal marks: a wrong password the password, an empty field that field; the rest none. */
const markedBy = (error: { code?: string; field?: string } | undefined) =>
  error?.field ?? (error?.code === 'bad_credentials' ? 'password' : undefined)

/**
 * The sign-in page (the demo's step 1), in place of the frame while nobody is
 * signed in; the address stays as it was, so the frame opens where it was.
 * Opened by a guest (Guest Viewer), it has Back to the guest frame.
 */
export default function SignInPage({
  note,
  unreachable,
  onBack,
}: {
  note?: SignedOutNote
  /** The first read of the session failed (server down): its sentence, with Retry. */
  unreachable?: string
  /** A guest's way back to the frame; no Back without it. */
  onBack?: () => void
}) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<{
    message: string
    code?: string
    /** An empty field, said before anything is sent. */
    field?: 'username' | 'password'
  }>()
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const health = useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => getHealth(signal),
    staleTime: Infinity,
    retry: false,
  })
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    // An empty username or password is never sent: say so, and focus the first empty field.
    const missing = checkSignIn(username, password)
    if (missing) {
      setError({ message: missing.message, field: missing.field })
      ;(missing.field === 'username'
        ? usernameRef
        : passwordRef
      ).current?.focus()
      return
    }
    setSending(true)
    setError(undefined)
    try {
      await session.signIn(username.trim(), password)
    } catch (e) {
      setError({
        message: e instanceof Error ? e.message : String(e),
        code: e instanceof APIError ? e.code : undefined,
      })
      setPassword('')
      setSending(false)
    }
  }
  // Over the guest frame, the tab says so too (the frame's title comes back with it).
  const overGuest = !!onBack
  useEffect(() => {
    if (overGuest) document.title = en.signIn.tabTitle
  }, [overGuest])
  const marked = markedBy(error)
  return (
    <AccountShell title={en.signIn.title} testId="sign-in">
      {note && (
        <p className="account-note" role="status" data-testid="sign-in-note">
          {en.signIn.notes[note]}
        </p>
      )}
      {unreachable && (
        <p className="account-error" role="alert" data-testid="unreachable">
          {unreachable}{' '}
          <button
            type="button"
            className="text-button"
            onClick={() => void session.load()}
          >
            {en.signIn.retry}
          </button>
        </p>
      )}
      <form className="account-form" method="post" onSubmit={submit} noValidate>
        <Field label={en.signIn.username}>
          {(id) => (
            <input
              id={id}
              ref={usernameRef}
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              aria-invalid={marked === 'username' || undefined}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}
        </Field>
        <Field label={en.signIn.password}>
          {(id) => (
            <input
              id={id}
              ref={passwordRef}
              type="password"
              name="password"
              autoComplete="current-password"
              aria-invalid={marked === 'password' || undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        {error && (
          <p className="account-error" role="alert" data-code={error.code}>
            {error.message}
          </p>
        )}
        <button type="submit" className="btn primary lg" disabled={sending}>
          {sending ? en.signIn.sending : en.signIn.submit}
        </button>
        {onBack && (
          <button type="button" className="btn quiet lg" onClick={onBack}>
            {en.guest.back}
          </button>
        )}
      </form>
      <p className="account-help">{en.signIn.help}</p>
      {health.data?.tls === 'self-signed' && (
        <p className="account-help" data-testid="certificate-note">
          {en.signIn.certificate}
        </p>
      )}
    </AccountShell>
  )
}
