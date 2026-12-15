import { describe, expect, it } from 'vitest'
import { circleName, menuEntries } from './menuEntries'

describe('the account circle’s menu', () => {
  it('a guest: Sign in… and the settings, nothing that needs an account', () => {
    expect(menuEntries({ guest: true })).toEqual([
      { key: 'signIn', label: 'Sign in…' },
      { key: 'settings', label: 'Settings' },
    ])
    expect(circleName({ guest: true })).toBe('Guest, not signed in')
  })
  it('signed in: as before; the Admin’s pages only for an Admin', () => {
    expect(
      menuEntries({ guest: false, admin: false }).map((e) => e.key),
    ).toEqual(['settings', 'changePassword', 'signOut'])
    expect(
      menuEntries({ guest: false, admin: true }).map((e) => e.key),
    ).toEqual([
      'settings',
      'users',
      'audit',
      'models',
      'changePassword',
      'signOut',
    ])
    expect(circleName({ guest: false })).toBeUndefined()
  })
})
