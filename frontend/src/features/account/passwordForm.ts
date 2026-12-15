import { en } from './strings'

/** A field of the password forms. */
export type PasswordField = 'current' | 'password' | 'repeat'

/** What is wrong with a new password before it is sent, with the server's code for it. */
export interface PasswordProblem {
  code: 'password_short' | 'password_long' | 'password_mismatch'
  field: PasswordField
  message: string
}

/**
 * The checks the server makes too (at least 12 characters, counted as
 * characters; at most 72 bytes in UTF-8), and that the repeat matches.
 */
export function checkNewPassword(
  password: string,
  repeat: string,
): PasswordProblem | null {
  const count = [...password].length
  if (count < 12)
    return {
      code: 'password_short',
      field: 'password',
      message: en.password.short(count),
    }
  if (new TextEncoder().encode(password).length > 72)
    return {
      code: 'password_long',
      field: 'password',
      message: en.password.long,
    }
  if (password !== repeat)
    return {
      code: 'password_mismatch',
      field: 'repeat',
      message: en.password.mismatch,
    }
  return null
}

/** The field a server refusal's code is about; none for the rest (shown under the form). */
export function fieldOf(code: string | undefined): PasswordField | undefined {
  switch (code) {
    case 'password_wrong':
      return 'current'
    case 'password_short':
    case 'password_long':
    case 'password_same':
      return 'password'
  }
  return undefined
}
