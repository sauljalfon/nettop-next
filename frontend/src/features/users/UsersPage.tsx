import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getUsers, updateUser } from '../../shared/api'
import type { TextPiece } from '../../shared/textPieces'
import type { Role, User } from '../../shared/types'
import Facts from '../../shared/ui/Facts'
import Icon from '../../shared/ui/Icon'
import Name from '../../shared/ui/Name'
import { en as account } from '../account/strings'
import FullPage from '../account/FullPage'
import {
  session,
  sessionWritesIt,
  useCan,
  useSession,
} from '../account/session'
import { statusLog } from '../frame/statusLog'
import AddUserDialog, { ADD_OPENER } from './AddUserDialog'
import DeactivateConfirm from './DeactivateConfirm'
import RenameUserDialog from './RenameUserDialog'
import ResetPasswordDialog from './ResetPasswordDialog'
import {
  added,
  deactivated,
  lastSignIn,
  passwordReset,
  reactivated,
  renamed,
  roleChanged,
  rowRefusal,
  usersView,
} from './model'
import { en } from './strings'
import './users.css'

const ROLES: Role[] = ['viewer', 'planner', 'editor', 'admin']
export const USERS_KEY = ['users'] as const

type Dialog =
  { kind: 'add' } | { kind: 'reset' | 'deactivate' | 'rename'; user: User }

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Users (the account menu's page for Admins): every account with its role (a
 * select in place), last sign-in and state; Add user, Rename…, Reset
 * password…, Deactivate… / Reactivate. The server decides each change; a
 * refusal is shown in its words, on the row when it is about the row.
 */
export default function UsersPage({
  onBack,
  onManageNetworks,
  onOpenModels,
}: {
  onBack: () => void
  onManageNetworks: () => void
  onOpenModels: () => void
}) {
  const allowed = useCan('admin')
  const state = useSession()
  const meId = state.state === 'signed-in' ? state.session.user.id : ''
  const client = useQueryClient()
  const users = useQuery({
    queryKey: USERS_KEY,
    queryFn: ({ signal }) => getUsers(signal),
    enabled: allowed,
  })
  const [dialog, setDialog] = useState<Dialog>()
  const [refusal, setRefusal] = useState<{ userId: string; message: string }>()
  // The role a select shows while its change is on the way (put back on a refusal).
  const [pending, setPending] = useState<Record<string, Role>>({})
  const view = usersView(users.data ?? [], meId)

  const ok = (pieces: TextPiece[]) => statusLog.push(pieces, 'ok')
  const refused = (userId: string, e: unknown) => {
    setRefusal(rowRefusal(userId, e))
    if (!sessionWritesIt(e)) statusLog.push([{ text: errorText(e) }], 'bad')
  }
  const changed = async () => {
    await client.invalidateQueries({ queryKey: USERS_KEY })
  }
  const changeRole = async (user: User, role: Role) => {
    setRefusal(undefined)
    setPending((p) => ({ ...p, [user.id]: role }))
    try {
      const after = await updateUser(user.id, { role })
      client.setQueryData<User[]>(USERS_KEY, (all) =>
        all?.map((u) => (u.id === after.id ? after : u)),
      )
      ok(roleChanged(after.displayName, after.role))
    } catch (e) {
      refused(user.id, e)
    } finally {
      setPending(({ [user.id]: _, ...rest }) => rest)
    }
  }
  const reactivate = async (user: User) => {
    setRefusal(undefined)
    try {
      await updateUser(user.id, { active: true })
      await changed()
      ok(reactivated(user.displayName))
    } catch (e) {
      refused(user.id, e)
    }
  }
  const opener = (kind: string, user: User) => `users:${kind}:${user.id}`

  return (
    <FullPage
      page="users"
      title={en.title}
      back={{ label: en.back, onClick: onBack }}
      refused={allowed ? undefined : en.noAccess}
      facts={
        users.data && (
          <Facts
            items={[
              { value: view.count, label: en.facts.users },
              { value: view.active, label: en.facts.active },
            ]}
          />
        )
      }
      actions={
        <button
          type="button"
          className="btn primary"
          data-opener={ADD_OPENER}
          onClick={() => setDialog({ kind: 'add' })}
        >
          <Icon name="add" />
          {en.addUser}
        </button>
      }
    >
      <div className="users-body">
        {users.isPending ? (
          <p className="full-page-note" role="status">
            {en.loading}
          </p>
        ) : users.isError ? (
          <p className="full-page-note" role="alert">
            {en.loadFailed}
            {users.error.message}
          </p>
        ) : (
          <div className="users-card">
            <table className="tbl users-table" data-testid="users-table">
              <colgroup>
                <col className="users-col-name" />
                <col className="users-col-username" />
                <col className="users-col-role" />
                <col className="users-col-last" />
                <col className="users-col-active" />
                <col className="users-col-actions" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">{en.columns.name}</th>
                  <th scope="col">{en.columns.username}</th>
                  <th scope="col">{en.columns.role}</th>
                  <th scope="col">{en.columns.lastSignIn}</th>
                  <th scope="col">{en.columns.active}</th>
                  <th scope="col">
                    <span className="sr-only">{en.columns.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.rows.flatMap(
                  ({ user, self, inactive, deactivateOff, resetOff }) => {
                    const shown = pending[user.id] ?? user.role
                    const rows = [
                      <tr
                        key={user.id}
                        className={inactive ? 'users-inactive' : undefined}
                        data-testid="user-row"
                        data-username={user.username}
                      >
                        <td>
                          <Name text={user.displayName} className="name-cut" />
                          {self && <span className="users-you"> {en.you}</span>}
                        </td>
                        <td className="users-username">{user.username}</td>
                        <td>
                          <select
                            aria-label={en.roleOf(user.displayName)}
                            value={shown}
                            disabled={inactive || user.id in pending}
                            aria-invalid={
                              refusal?.userId === user.id ? true : undefined
                            }
                            onChange={(e) =>
                              void changeRole(user, e.target.value as Role)
                            }
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {account.roles[r]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="users-when">{lastSignIn(user)}</td>
                        <td>
                          <span
                            className={
                              inactive ? 'users-state off' : 'users-state on'
                            }
                          >
                            {inactive ? en.deactivatedState : en.activeState}
                          </span>
                        </td>
                        <td className="users-actions">
                          <button
                            type="button"
                            className="btn"
                            data-opener={opener('rename', user)}
                            onClick={() => setDialog({ kind: 'rename', user })}
                          >
                            {en.rename}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            disabled={inactive || !!resetOff}
                            title={resetOff}
                            data-opener={opener('reset', user)}
                            onClick={() => setDialog({ kind: 'reset', user })}
                          >
                            {en.resetPassword}
                          </button>
                          {inactive ? (
                            <button
                              type="button"
                              className="btn"
                              onClick={() => void reactivate(user)}
                            >
                              {en.reactivate}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="btn danger-outline"
                              disabled={!!deactivateOff}
                              title={deactivateOff}
                              data-opener={opener('deactivate', user)}
                              onClick={() =>
                                setDialog({ kind: 'deactivate', user })
                              }
                            >
                              {en.deactivate}
                            </button>
                          )}
                        </td>
                      </tr>,
                    ]
                    if (refusal?.userId === user.id)
                      rows.push(
                        <tr
                          key={`${user.id}:refusal`}
                          className="users-refusal"
                        >
                          <td colSpan={6} role="alert">
                            <Icon name="warning" size={16} />
                            {refusal.message}
                          </td>
                        </tr>,
                      )
                    return rows
                  },
                )}
              </tbody>
            </table>
          </div>
        )}
        <section className="users-also" aria-labelledby="users-also-title">
          <b id="users-also-title">{en.also.title}</b>
          <span className="users-also-text">{en.also.text}</span>
          <span className="users-also-actions">
            <button type="button" className="btn" onClick={onManageNetworks}>
              {en.also.networks}
            </button>
            <button type="button" className="btn" onClick={onOpenModels}>
              {en.also.models}
            </button>
          </span>
        </section>
        <p className="users-foot">{en.foot}</p>
      </div>
      {dialog?.kind === 'add' && (
        <AddUserDialog
          onClose={() => setDialog(undefined)}
          onAdded={async (user) => {
            setDialog(undefined)
            await changed()
            ok(added(user.displayName, user.role))
          }}
        />
      )}
      {dialog?.kind === 'reset' && (
        <ResetPasswordDialog
          user={dialog.user}
          openerKey={opener('reset', dialog.user)}
          onClose={() => setDialog(undefined)}
          onReset={() => {
            setDialog(undefined)
            ok(passwordReset(dialog.user.displayName))
          }}
        />
      )}
      {dialog?.kind === 'deactivate' && (
        <DeactivateConfirm
          user={dialog.user}
          openerKey={opener('deactivate', dialog.user)}
          onClose={() => setDialog(undefined)}
          onDone={async (after) => {
            setDialog(undefined)
            setRefusal(undefined)
            await changed()
            ok(deactivated(after.displayName))
          }}
          onRefused={(e) => {
            setDialog(undefined)
            refused(dialog.user.id, e)
          }}
        />
      )}
      {dialog?.kind === 'rename' && (
        <RenameUserDialog
          user={dialog.user}
          openerKey={opener('rename', dialog.user)}
          onClose={() => setDialog(undefined)}
          onRenamed={async (before, after) => {
            setDialog(undefined)
            await changed()
            ok(renamed(before.displayName, after.displayName))
            // One's own new name goes to the header too.
            if (after.id === meId) void session.refresh()
          }}
        />
      )}
    </FullPage>
  )
}
