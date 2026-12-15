import { saveSettings } from '../../shared/api'
import type { TextPiece } from '../../shared/textPieces'
import {
  chooseTheme,
  readThemeChoice,
  type ThemeChoice,
} from '../../shared/themeMode'
import type { AccountSettings, Session } from '../../shared/types'
import { statusLog } from '../frame/statusLog'
import {
  defaultNumbering,
  setDefaultNumbering,
  type HdfNumbering,
} from '../physical/hdfNumbering'
import { en } from './strings'

/**
 * Where the account's settings go: the theme and numbering stores (each keeps
 * localStorage as the first paint's cache and tells the other tabs), the
 * server, and the status line. Tests pass their own.
 */
export interface SettingsTargets {
  theme: { read(): ThemeChoice; choose(choice: ThemeChoice): void }
  numbering: { read(): HdfNumbering; choose(numbering: HdfNumbering): void }
  /** Whether an account is signed in to save to (a guest's choices stay in this browser). */
  account(): boolean
  save(settings: AccountSettings): Promise<AccountSettings>
  status(pieces: readonly TextPiece[], tone: 'ok' | 'bad'): void
}

let signedIn = () => true
/** The session store says whether an account is signed in (set once, by session.ts). */
export function settingsAccount(check: () => boolean): void {
  signedIn = check
}

const browser: SettingsTargets = {
  theme: { read: readThemeChoice, choose: chooseTheme },
  numbering: { read: defaultNumbering, choose: setDefaultNumbering },
  account: () => signedIn(),
  save: saveSettings,
  status: (pieces, tone) => statusLog.push(pieces, tone),
}

/** Puts the account's settings on screen; a field it does not keep stays as it is. */
export function applyAccountSettings(
  settings: AccountSettings,
  t: SettingsTargets = browser,
): void {
  if (settings.theme) t.theme.choose(settings.theme)
  if (settings.numbering) t.numbering.choose(settings.numbering)
  // `language` is kept as the server has it; part 8's Language row uses it.
}

// Every save waits for the one before it, so the account ends on the last choice.
let queue: Promise<unknown> = Promise.resolve()
function ordered<T>(save: () => Promise<T>): Promise<T> {
  const run = queue.then(save)
  queue = run.catch(() => {})
  return run
}

const isEmpty = (s: AccountSettings) => !s.theme && !s.numbering && !s.language

/**
 * At the start of a session: the account's settings are applied; an account
 * that has none (its first sign-in) is given this browser's choices once.
 */
export async function adoptAccountSettings(
  session: Session,
  t: SettingsTargets = browser,
): Promise<void> {
  if (!isEmpty(session.settings)) {
    applyAccountSettings(session.settings, t)
    return
  }
  try {
    await ordered(() =>
      t.save({ theme: t.theme.read(), numbering: t.numbering.read() }),
    )
  } catch {
    // Not saved: the browser's choices stay on screen, the account keeps none.
  }
}

type Choosable = { theme: ThemeChoice; numbering: HdfNumbering }

const LABEL: Record<keyof Choosable, string> = {
  theme: 'Theme',
  numbering: 'HDFs and panels',
}

const latest: Record<keyof Choosable, number> = { theme: 0, numbering: 0 }

/**
 * One choice in Settings: applied at once, then saved to the account (a
 * guest's is kept in this browser only). A failed
 * save puts the earlier choice back (unless a newer one was made meanwhile)
 * and writes the server's sentence to the status line.
 */
export async function chooseSetting<K extends keyof Choosable>(
  key: K,
  value: Choosable[K],
  t: SettingsTargets = browser,
): Promise<void> {
  const store = t[key] as {
    read(): Choosable[K]
    choose(v: Choosable[K]): void
  }
  const before = store.read()
  const turn = ++latest[key]
  store.choose(value)
  // A guest: the theme and numbering stores keep it in localStorage, nothing more.
  if (!t.account()) return
  try {
    await ordered(() => t.save({ [key]: value }))
    t.status(en.settings.saved(LABEL[key]), 'ok')
  } catch (error) {
    if (turn === latest[key]) store.choose(before)
    t.status(
      [{ text: error instanceof Error ? error.message : String(error) }],
      'bad',
    )
  }
}
