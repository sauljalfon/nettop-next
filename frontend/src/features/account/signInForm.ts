import { en } from './strings'

/** What is missing from the sign-in form, and the first empty field to focus. */
export interface SignInProblem {
  field: 'username' | 'password'
  message: string
}

/**
 * The sign-in form is sent only with a username and a password: an empty one
 * (a username of spaces too, as the form trims it) is said here, and the
 * server is not asked.
 */
export function checkSignIn(
  username: string,
  password: string,
): SignInProblem | null {
  if (!username.trim()) return { field: 'username', message: en.signIn.empty }
  if (!password) return { field: 'password', message: en.signIn.empty }
  return null
}
