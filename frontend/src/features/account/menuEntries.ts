import { en } from './strings'

/** One entry of the account circle's menu. */
export type MenuKey =
  | 'signIn'
  | 'settings'
  | 'users'
  | 'audit'
  | 'models'
  | 'changePassword'
  | 'signOut'

export type Who = { guest: true } | { guest: false; admin: boolean }

/**
 * What the circle's menu offers: a guest only Sign in… and the settings (kept
 * in this browser); an account Settings, the Admin's pages for an Admin,
 * Change password… and Sign out.
 */
export function menuEntries(who: Who): { key: MenuKey; label: string }[] {
  if (who.guest)
    return [
      { key: 'signIn', label: en.menu.signIn },
      { key: 'settings', label: en.menu.settings },
    ]
  return [
    { key: 'settings', label: en.menu.settings },
    ...(who.admin
      ? [
          { key: 'users' as const, label: en.menu.users },
          { key: 'audit' as const, label: en.menu.audit },
          { key: 'models' as const, label: en.menu.models },
        ]
      : []),
    { key: 'changePassword', label: en.menu.changePassword },
    { key: 'signOut', label: en.menu.signOut },
  ]
}

/** The circle's accessible name: a guest's says so; an account's is its own text. */
export const circleName = (who: { guest: boolean }): string | undefined =>
  who.guest ? en.guest.circle : undefined
