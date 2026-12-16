import { describe, expect, it } from 'vitest'
import { checkSignIn } from './signInForm'

describe('checkSignIn: an empty form is never sent', () => {
  const message = 'Type your username and password.'
  it('an empty username: the message, and the username is focused', () => {
    expect(checkSignIn('', 'secret')).toEqual({ field: 'username', message })
    expect(checkSignIn('   ', '')).toEqual({ field: 'username', message })
  })
  it('a username with an empty password: the password is focused', () => {
    expect(checkSignIn('pat', '')).toEqual({ field: 'password', message })
  })
  it('both typed: nothing to say, the form is sent', () => {
    expect(checkSignIn('pat', 'secret')).toBeNull()
    // A password of spaces is still a password; the server decides.
    expect(checkSignIn('pat', '  ')).toBeNull()
  })
})
