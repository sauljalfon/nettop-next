import type { TextPiece } from '../../shared/textPieces'
import type { Role } from '../../shared/types'

/**
 * The account's words (M7, D67): English, in one place, so M5d part 8 can move
 * them into its layer. A sentence with a name is a function that returns pieces.
 */
export const en = {
  brand: 'Net-Top',
  signIn: {
    title: 'Sign in',
    username: 'Username',
    password: 'Password',
    submit: 'Sign in',
    sending: 'Signing in…',
    empty: 'Type your username and password.',
    help: 'No account, or forgot the password? Ask an Admin. Net-Top sends no email.',
    certificate:
      'The test server uses a self-signed certificate. The browser warns once ("connection not private"); accept it and it remembers. A trusted certificate comes with the production servers.',
    notes: {
      expired:
        'You were signed out after 12 hours without activity. Sign in again to go on where you were.',
      'signed-out': 'You signed out.',
      ended: 'You were signed out. Sign in again.',
    },
    loading: 'Loading…',
    tabTitle: 'Sign in — Net-Top',
    retry: 'Retry',
  },
  newPassword: {
    title: 'Choose a new password',
    lead: 'An Admin set your password. Choose your own to go on.',
    password: 'New password',
    repeat: 'Repeat it',
    hint: 'At least 12 characters.',
    submit: 'Save and go on',
    signOut: 'Sign out',
    notRead:
      'Your new password is saved, but the session could not be read. Reload the page to go on.',
  },
  changePassword: {
    title: 'Change password',
    current: 'Current password',
    password: 'New password',
    repeat: 'Repeat it',
    hint: 'At least 12 characters. Your other sessions are signed out.',
    submit: 'Change password',
    cancel: 'Cancel',
    done: 'Password changed.',
    discard: 'Discard the new password?',
  },
  password: {
    short: (count: number) => `${count} characters. At least 12.`,
    long: 'That password is too long: at most 72 bytes (fewer characters in Hebrew).',
    mismatch: 'The two passwords differ.',
  },
  menu: {
    label: 'Account',
    settings: 'Settings',
    users: 'Users',
    audit: 'Audit',
    models: 'Device models',
    changePassword: 'Change password…',
    signOut: 'Sign out',
    /** Guest Viewer (proposed): the guest's way to the sign-in page. */
    signIn: 'Sign in…',
  },
  /** Guest Viewer (proposed words): reading without an account. */
  guest: {
    /** The circle's visible label. */
    label: 'Guest',
    /** The circle's accessible name. */
    circle: 'Guest, not signed in',
    /** The sign-in page's way back to the guest frame. */
    back: 'Back',
    /** Why every change is off for a guest (the server's own sentence too). */
    why: 'Sign in to change this.',
    /** The Settings panel's note for a guest. */
    settingsNote: 'Kept in this browser. Sign in to keep them in your account.',
  },
  roles: {
    viewer: 'Viewer',
    planner: 'Planner',
    editor: 'Editor',
    admin: 'Admin',
  } satisfies Record<Role, string>,
  /** "a Viewer", "an Admin": the article before a role's name. */
  roleArticle: (role: Role) =>
    role === 'admin' || role === 'editor' ? 'an' : 'a',
  roleSentences: {
    viewer: 'Sees everything and traces. Changes nothing.',
    planner:
      'Also makes drafts and fixes names and details, and requests approval.',
    editor: 'Also records plans as installed: requested ones and their own.',
    admin: 'Also manages users, networks and device models.',
  } satisfies Record<Role, string>,
  /** Why a control is off for this account (the server's own sentences, D60). */
  why: {
    planner: 'Viewers can look and trace; ask an Admin for Planner access.',
    editor: 'Only Editors and Admins record plans as installed.',
    users:
      'Only Admins see and manage users. Ask an Admin to change your role.',
    audit:
      "Only Admins read the audit trail. Your own changes are in each equipment's History.",
    networks: 'Only Admins create, rename, recolour and remove networks.',
    models:
      'Only Admins add and edit device models. Everyone can add from them in a draft.',
    /** A plan refuses an edit and the server gave no sentence. */
    locked: 'This draft cannot be changed now.',
    /** Answer 5a: a drag on the site screen by a role that cannot save it. */
    layoutNotSaved: (why: string): TextPiece[] => [
      { text: `Positions are not saved. ${why}` },
    ],
  },
  /** The Edit details hint (a direct fix). */
  directFix:
    'A direct fix: it changes Installed now, no draft needed. History names you.',
  settings: {
    note: 'Saved to your account. They follow you to any browser.',
    saved: (setting: string): TextPiece[] => [
      { text: `Saved to your account: ${setting}` },
    ],
  },
} as const

/** "{username} · {Role}": the username is a name, kept as its own piece. */
export const whoLine = (username: string, role: Role): TextPiece[] => [
  { name: username },
  { text: ` · ${en.roles[role]}` },
]

/** The account button's initials: the first letters of the first two words. */
export function initials(displayName: string): string {
  const words = displayName.trim().split(/\s+/).filter(Boolean)
  return words
    .slice(0, 2)
    .map((w) => [...w][0]!.toLocaleUpperCase())
    .join('')
}
