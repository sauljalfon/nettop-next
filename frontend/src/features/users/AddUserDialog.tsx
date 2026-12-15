import { useState, type FormEvent } from 'react'
import { APIError, createUser } from '../../shared/api'
import type { Role, User } from '../../shared/types'
import Field from '../../shared/ui/Field'
import { en as account } from '../account/strings'
import Modal from '../account/Modal'
import { checkNewPassword } from '../account/passwordForm'
import DiscardConfirm from '../planning/DiscardConfirm'
import { userField, type UserField } from './model'
import { en } from './strings'

const ROLES: Role[] = ['viewer', 'planner', 'editor', 'admin']
export const ADD_OPENER = 'users:add'

/** Add user: display name, username, role (the four with their sentences), a first password. */
export default function AddUserDialog({
  onClose,
  onAdded,
}: {
  onClose: () => void
  onAdded: (user: User) => void
}) {
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [role, setRole] = useState<Role>('viewer')
  const [password, setPassword] = useState('')
  const [sending, setSending] = useState(false)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<{ message: string; field?: UserField }>()
  const dirty = !!(displayName || username || password)
  const cancel = () => (dirty ? setAsking(true) : onClose())
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (sending) return
    const problem = checkNewPassword(password, password)
    if (problem) {
      setError({ message: problem.message, field: 'password' })
      return
    }
    setSending(true)
    setError(undefined)
    try {
      onAdded(
        await createUser({
          username: username.trim(),
          displayName: displayName.trim(),
          role,
          password,
        }),
      )
    } catch (e) {
      setError({
        message: e instanceof Error ? e.message : String(e),
        field: e instanceof APIError ? userField(e.code) : undefined,
      })
      setSending(false)
    }
  }
  const invalid = (field: UserField) => error?.field === field || undefined
  return (
    <Modal
      labelledBy="add-user-title"
      testId="add-user"
      openerKey={ADD_OPENER}
      onCancel={cancel}
    >
      <h2 id="add-user-title">{en.add.title}</h2>
      <form className="account-form" method="post" onSubmit={submit} noValidate>
        <Field label={en.add.displayName}>
          {(id) => (
            <input
              id={id}
              dir="auto"
              autoComplete="off"
              aria-invalid={invalid('displayName')}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}
        </Field>
        <Field label={en.add.username} hint={en.add.usernameHint}>
          {(id) => (
            <input
              id={id}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={invalid('username')}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}
        </Field>
        <fieldset className="users-roles">
          <legend>{en.add.role}</legend>
          {ROLES.map((r) => (
            <label key={r} className="users-role">
              <input
                type="radio"
                name="role"
                value={r}
                checked={role === r}
                onChange={() => setRole(r)}
              />
              <span>
                <b>{account.roles[r]}</b>
                <small>{account.roleSentences[r]}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <Field label={en.add.password} hint={en.add.passwordHint}>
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
        {error && (
          <p className="account-error" role="alert">
            {error.message}
          </p>
        )}
        {asking ? (
          <DiscardConfirm
            question={[{ text: en.add.discard }]}
            openerKey="users:add-cancel"
            onDiscard={onClose}
            onKeep={() => setAsking(false)}
          />
        ) : (
          <div className="account-actions">
            <button type="submit" className="btn primary" disabled={sending}>
              {en.add.submit}
            </button>
            <button
              type="button"
              className="btn quiet"
              data-opener="users:add-cancel"
              onClick={cancel}
            >
              {en.add.cancel}
            </button>
          </div>
        )}
      </form>
    </Modal>
  )
}
