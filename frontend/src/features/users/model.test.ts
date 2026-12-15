import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import type { User } from '../../shared/types'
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
import { APIError } from '../../shared/api'

const user = (over: Partial<User>): User => ({
  id: 'u-ada',
  username: 'ada',
  displayName: 'Ada Admin',
  role: 'admin',
  active: true,
  createdAt: '2026-12-01T08:00:00Z',
  ...over,
})

const USERS = [
  user({}),
  user({
    id: 'u-noa',
    username: 'noa.l',
    displayName: 'Noa Levi',
    role: 'viewer',
  }),
  user({
    id: 'u-eli',
    username: 'eli.s',
    displayName: 'Eli Shapiro',
    role: 'viewer',
    active: false,
  }),
]

describe('usersView', () => {
  it('counts the users and the active ones, for the facts', () => {
    const view = usersView(USERS, 'u-ada')
    expect(view.count).toBe(3)
    expect(view.active).toBe(2)
  })
  it('marks the signed-in Admin as "(you)", who cannot deactivate themselves', () => {
    const [me, noa] = usersView(USERS, 'u-ada').rows
    expect(me!.self).toBe(true)
    expect(me!.deactivateOff).toBe(
      'You cannot deactivate yourself. Ask another Admin.',
    )
    // One's own password is changed from the account menu, not reset.
    expect(me!.resetOff).toBe(
      'Your own password: Change password… in your account menu.',
    )
    expect(noa!.resetOff).toBeUndefined()
    expect(noa!.self).toBe(false)
    expect(noa!.deactivateOff).toBeUndefined()
  })
  it('a deactivated user keeps the order; their role and password are off', () => {
    const eli = usersView(USERS, 'u-ada').rows[2]!
    expect(eli.user.id).toBe('u-eli')
    expect(eli.inactive).toBe(true)
  })
})

describe('the status lines (a name is its own piece)', () => {
  it('a role change says "a" or "an"', () => {
    expect(roleChanged('Noa Levi', 'planner')).toEqual([
      { name: 'Noa Levi' },
      { text: ' is now a Planner. They see it at their next click.' },
    ])
    expect(piecesText(roleChanged('Noa Levi', 'editor'))).toBe(
      'Noa Levi is now an Editor. They see it at their next click.',
    )
    expect(piecesText(roleChanged('Noa Levi', 'admin'))).toBe(
      'Noa Levi is now an Admin. They see it at their next click.',
    )
  })
  it('added, reset, deactivated, reactivated, renamed', () => {
    expect(added('Noa Levi', 'viewer')).toEqual([
      { text: 'Added ' },
      { name: 'Noa Levi' },
      { text: ' as Viewer' },
    ])
    expect(piecesText(passwordReset('Noa Levi'))).toBe(
      'Password reset: Noa Levi',
    )
    expect(piecesText(deactivated('Noa Levi'))).toBe('Deactivated: Noa Levi')
    expect(piecesText(reactivated('Noa Levi'))).toBe('Reactivated: Noa Levi')
    expect(renamed('Noa Levi', 'Noa Peretz')).toEqual([
      { text: 'Renamed ' },
      { name: 'Noa Levi' },
      { text: ' to ' },
      { name: 'Noa Peretz' },
    ])
  })
})

describe('the row’s refusal', () => {
  it('the last Admin’s refusal is shown on that row, in the server’s words', () => {
    const error = new APIError(
      409,
      'There must always be at least one active Admin.',
    )
    error.code = 'last_admin'
    expect(rowRefusal('u-ada', error)).toEqual({
      userId: 'u-ada',
      message: 'There must always be at least one active Admin.',
    })
  })
  it('anything else goes to the status line only', () => {
    expect(rowRefusal('u-ada', new Error('offline'))).toBeUndefined()
  })
})

describe('Last sign-in', () => {
  it('reads "Never" before the first sign-in', () => {
    expect(lastSignIn(user({}), new Date())).toBe('Never')
    const now = new Date(2026, 11, 15, 11, 30)
    expect(
      lastSignIn(
        user({ lastSignInAt: new Date(2026, 11, 15, 8, 2).toISOString() }),
        now,
      ),
    ).toBe('Today 08:02')
  })
})

describe('the field a refusal marks in Add user', () => {
  it('maps the server’s codes to the form’s fields', async () => {
    const { userField } = await import('./model')
    expect(userField('username_taken')).toBe('username')
    expect(userField('username_invalid')).toBe('username')
    expect(userField('name_long')).toBe('displayName')
    expect(userField('password_short')).toBe('password')
    expect(userField('password_long')).toBe('password')
    expect(userField('last_admin')).toBeUndefined()
    expect(userField(undefined)).toBeUndefined()
  })
})
