import type { TextPiece } from '../../shared/textPieces'
import type { Role, User } from '../../shared/types'
import { APIError } from '../../shared/api'
import { en as account } from '../account/strings'
import { shortWhen } from '../audit/when'
import { en } from './strings'

export interface UserRow {
  user: User
  /** The signed-in Admin's own row: "(you)". */
  self: boolean
  /** Deactivated: the role and the password are off; Reactivate is on. */
  inactive: boolean
  /** Why Deactivate… is off (oneself), as the server would say it. */
  deactivateOff?: string
  /** Why Reset password… is off (oneself: Change password… instead). */
  resetOff?: string
}

/** The Users page: its facts (users, active) and one row per user, in the server's order (by name). */
export function usersView(users: readonly User[], meId: string) {
  return {
    count: users.length,
    active: users.filter((u) => u.active).length,
    rows: users.map((user): UserRow => ({
      user,
      self: user.id === meId,
      inactive: !user.active,
      ...(user.id === meId
        ? { deactivateOff: en.selfDeactivate, resetOff: en.selfReset }
        : {}),
    })),
  }
}

export const added = (name: string, role: Role) =>
  en.status.added(name, account.roles[role])
export const roleChanged = (name: string, role: Role): TextPiece[] =>
  en.status.roleChanged(name, account.roleArticle(role), account.roles[role])
export const passwordReset = (name: string) => en.status.reset(name)
export const deactivated = (name: string) => en.status.deactivated(name)
export const reactivated = (name: string) => en.status.reactivated(name)
export const renamed = (from: string, to: string) => en.status.renamed(from, to)

/** The refusals a row shows under itself (in the server's words) besides the status line. */
const ON_THE_ROW = new Set(['last_admin', 'self_deactivate'])

export function rowRefusal(
  userId: string,
  error: unknown,
): { userId: string; message: string } | undefined {
  if (error instanceof APIError && error.code && ON_THE_ROW.has(error.code))
    return { userId, message: error.message }
  return undefined
}

/** Last sign-in: "Never", or when, as Audit writes it. */
export const lastSignIn = (user: User, now: Date = new Date()) =>
  user.lastSignInAt ? shortWhen(user.lastSignInAt, now) : en.never

export type UserField = 'displayName' | 'username' | 'password'

const FIELD_OF: Record<string, UserField> = {
  username_taken: 'username',
  username_invalid: 'username',
  name_long: 'displayName',
  password_short: 'password',
  password_long: 'password',
}

/** The form field a server refusal names (logic only; the sentence is the server's). */
export const userField = (code: string | undefined): UserField | undefined =>
  code ? FIELD_OF[code] : undefined
