import type { TextPiece } from '../../shared/textPieces'

/** The Users page's words (M7, D67): English, in one place, for M5d part 8 to move. */
export const en = {
  back: 'Back',
  title: 'Users',
  noAccess:
    'Only Admins see and manage users. Ask an Admin to change your role.',
  facts: { users: 'Users', active: 'Active' },
  addUser: 'Add user',
  loading: 'Loading the users…',
  loadFailed: 'Could not load the users: ',
  columns: {
    name: 'Name',
    username: 'Username',
    role: 'Role',
    lastSignIn: 'Last sign-in',
    active: 'Active',
    actions: 'Actions',
  },
  you: '(you)',
  never: 'Never',
  activeState: 'Active',
  deactivatedState: 'Deactivated',
  roleOf: (name: string) => `Role of ${name}`,
  rename: 'Rename…',
  resetPassword: 'Reset password…',
  deactivate: 'Deactivate…',
  reactivate: 'Reactivate',
  selfReset: 'Your own password: Change password… in your account menu.',
  selfDeactivate: 'You cannot deactivate yourself. Ask another Admin.',
  also: {
    title: 'Also only for Admins',
    text: 'networks (create, rename, recolour, remove) and device models. Other roles see them read-only.',
    networks: 'Manage networks…',
    models: 'Device models',
  },
  foot: 'A deactivated user cannot sign in, and is signed out at once; their name stays on every History and Audit entry. Passwords are at least 12 characters and stored only hashed.',
  add: {
    title: 'Add user',
    displayName: 'Display name',
    username: 'Username',
    usernameHint: 'What they type to sign in. It cannot change later.',
    role: 'Role',
    password: 'First password',
    passwordHint:
      'At least 12 characters. Give it to them yourself; Net-Top sends no email. They choose their own at the first sign-in.',
    cancel: 'Cancel',
    submit: 'Add user',
    discard: 'Discard the new user?',
  },
  reset: {
    title: (name: string): TextPiece[] => [
      { text: 'Reset the password of ' },
      { name },
    ],
    password: 'New password',
    hint: 'At least 12 characters. Give it to them yourself.',
    note: 'They are signed out everywhere now.',
    cancel: 'Cancel',
    submit: 'Reset password',
    discard: 'Discard the new password?',
  },
  deactivateDialog: {
    title: (name: string): TextPiece[] => [
      { text: 'Deactivate ' },
      { name },
      { text: '?' },
    ],
    text: 'They are signed out now and cannot sign in. Their name stays on every History and Audit entry. You can reactivate them later.',
    cancel: 'Cancel',
    submit: 'Deactivate',
  },
  renameDialog: {
    title: (name: string): TextPiece[] => [{ text: 'Rename ' }, { name }],
    displayName: 'Display name',
    hint: 'Shown on every History and Audit entry. The username stays.',
    cancel: 'Cancel',
    submit: 'Rename',
    discard: 'Discard the new name?',
  },
  status: {
    added: (name: string, role: string): TextPiece[] => [
      { text: 'Added ' },
      { name },
      { text: ` as ${role}` },
    ],
    roleChanged: (name: string, article: string, role: string): TextPiece[] => [
      { name },
      { text: ` is now ${article} ${role}. They see it at their next click.` },
    ],
    reset: (name: string): TextPiece[] => [
      { text: 'Password reset: ' },
      { name },
    ],
    deactivated: (name: string): TextPiece[] => [
      { text: 'Deactivated: ' },
      { name },
    ],
    reactivated: (name: string): TextPiece[] => [
      { text: 'Reactivated: ' },
      { name },
    ],
    renamed: (from: string, to: string): TextPiece[] => [
      { text: 'Renamed ' },
      { name: from },
      { text: ' to ' },
      { name: to },
    ],
  },
} as const
