import { useSyncExternalStore } from 'react'
import * as api from '../../shared/api'
import { APIError } from '../../shared/api'
import type { TextPiece } from '../../shared/textPieces'
import type { Ability, Plan, Session } from '../../shared/types'
import { statusLog } from '../frame/statusLog'
import { adoptAccountSettings } from './accountSettings'
import { en } from './strings'
import { whyNot, type Need } from './why'

/** Why the sign-in page is shown: the line it says above the form. */
/**
 * A 403 `role`: the session writes its line (and reads the role again), so the
 * caller that failed writes none. One refusal, one status line (final fix FR-21).
 */
export const sessionWritesIt = (e: unknown): boolean =>
  e instanceof APIError && e.status === 403 && e.code === 'role'

export type SignedOutNote = 'expired' | 'ended' | 'signed-out'

export type SessionState =
  | { state: 'loading' }
  | {
      state: 'signed-out'
      note?: SignedOutNote
      /** The first read failed for another reason than a 401: the server's sentence, with Retry. */
      unreachable?: string
    }
  | { state: 'signed-in'; session: Session }

/** What the store calls; tests pass their own. */
export interface SessionDeps {
  getSession(background?: boolean): Promise<Session>
  signIn(username: string, password: string): Promise<Session>
  signOut(): Promise<void>
  /** The account's settings put on screen (or, for an account with none, this browser's saved to it). */
  adopt(session: Session): Promise<void>
  status(pieces: readonly TextPiece[], tone: 'ok' | 'bad'): void
  /** Another user's session under this cookie (another tab signed in): back to the gate, nothing kept. */
  reload(): void
  /** The page is signed out: what the last user left on it goes (status lines, tab title). */
  signedOutPage(): void
}

/**
 * The signed-in session (M7): who, their settings and what their role may do,
 * read from the server, never decided here. A 401 from any call signs out; a
 * 403 for the role writes the server's sentence and reads the session again.
 */
export function createSessionStore(
  deps: SessionDeps,
  visible: () => boolean = () =>
    typeof document === 'undefined' || document.visibilityState === 'visible',
) {
  let state: SessionState = { state: 'loading' }
  const listeners = new Set<() => void>()
  const hooks = new Set<(session: Session) => void>()
  const roleHooks = new Set<(session: Session) => void>()
  const set = (next: SessionState) => {
    if (state.state === 'signed-in' && next.state === 'signed-out')
      deps.signedOutPage()
    state = next
    listeners.forEach((l) => l())
  }
  /** The session without the sign-in's own field, to compare two reads. */
  const plain = (s: Session) => {
    const { previousSignInAt: _, ...rest } = s
    return JSON.stringify(rest)
  }
  const signedInAs = (session: Session) => {
    set({ state: 'signed-in', session })
    void deps.adopt(session)
  }

  /** Signed out by the server: why decides the note; a page already signed out keeps its own. */
  const signedOut = (code?: string) => {
    if (code === 'session_expired')
      set({ state: 'signed-out', note: 'expired' })
    else if (state.state === 'signed-in')
      set({ state: 'signed-out', note: 'ended' })
    else if (state.state === 'loading') set({ state: 'signed-out' })
  }

  /**
   * Reads the session again (a role changed, a new password chosen); a 401 is
   * the listener's. True when it was read.
   */
  const refresh = async (background = false): Promise<boolean> => {
    let session: Session
    try {
      session = await deps.getSession(background)
    } catch {
      // A 401 signed out through `refused`; anything else keeps the session as it was.
      return false
    }
    if (state.state !== 'signed-in') return true
    const held = state.session
    if (session.user.id !== held.user.id) {
      // Another tab signed in as someone else: this page holds the other's data and settings.
      deps.reload()
      return true
    }
    // An answer like the one held changes nothing (the minute's check would redraw the frame).
    if (plain(session) !== plain(held)) {
      set({
        state: 'signed-in',
        session: held.previousSignInAt
          ? { ...session, previousSignInAt: held.previousSignInAt }
          : session,
      })
      // Raised or lowered: what the server computed for the old role (each
      // plan's `allowed`) is old too (M7 T6 review I2).
      if (session.user.role !== held.user.role)
        roleHooks.forEach((h) => h(session))
    }
    return true
  }

  return {
    get: (): SessionState => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    /** The first read, when the app opens: signed in, or the sign-in page. */
    async load() {
      try {
        signedInAs(await deps.getSession())
      } catch (error) {
        if (error instanceof APIError && error.status === 401)
          set(
            error.code === 'session_expired'
              ? { state: 'signed-out', note: 'expired' }
              : { state: 'signed-out' },
          )
        else
          set({
            state: 'signed-out',
            unreachable: error instanceof Error ? error.message : String(error),
          })
      }
    },
    signedOut,
    refresh,
    /**
     * Every refusal of the API comes here (`setRefusalListener`). `stale`: the
     * request was sent before the latest sign-in, so its 401 is the old session's.
     */
    refused(error: APIError, stale = false) {
      if (stale) return
      if (
        error.status === 401 &&
        (error.code === 'signed_out' || error.code === 'session_expired')
      )
        signedOut(error.code)
      else if (
        error.status === 403 &&
        error.code === 'password_change_required'
      )
        void refresh()
      else if (sessionWritesIt(error)) {
        deps.status([{ text: error.message }], 'bad')
        void refresh()
      }
    },
    /** Throws the server's refusal to the page; on success the frame opens where the address is. */
    async signIn(username: string, password: string) {
      const session = await deps.signIn(username, password)
      signedInAs(session)
      hooks.forEach((h) => h(session))
    },
    async signOut() {
      try {
        await deps.signOut()
      } finally {
        set({ state: 'signed-out', note: 'signed-out' })
      }
    },
    /** Hears each sign-in on this page (T7: the sent-back lines). */
    onSignedIn(hook: (session: Session) => void) {
      hooks.add(hook)
      return () => {
        hooks.delete(hook)
      }
    },
    /** Hears a read that found another role for the same user (App reads the plans again). */
    onRoleChanged(hook: (session: Session) => void) {
      roleHooks.add(hook)
      return () => {
        roleHooks.delete(hook)
      }
    },
    /** What the signed-in role may do, as the server says (`can`). */
    can: (ability: Ability) =>
      state.state === 'signed-in' && state.session.can.includes(ability),
    /**
     * Every `every` ms while the page is shown, a background read of the
     * session (it keeps no session alive): a reset password or a deactivation
     * reaches an open page within a minute. Returns the function that stops it.
     */
    startCheck(every = 60_000) {
      const id = setInterval(() => {
        if (state.state === 'signed-in' && visible()) void refresh(true)
      }, every)
      return () => clearInterval(id)
    },
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>

/** The app's one session. */
export const session = createSessionStore({
  getSession: api.getSession,
  signIn: async (username, password) => {
    const answer = await api.signIn(username, password)
    // Requests sent before this sign-in answer for the old session.
    api.newEpoch()
    return answer
  },
  signOut: api.signOut,
  adopt: (s) => adoptAccountSettings(s),
  status: (pieces, tone) => statusLog.push(pieces, tone),
  reload: () => location.reload(),
  signedOutPage: () => {
    statusLog.clear()
    document.title = en.signIn.tabTitle
  },
})
api.setRefusalListener((error, stale) => session.refused(error, stale))

export const useSession = (): SessionState =>
  useSyncExternalStore(session.subscribe, session.get, session.get)

/** What the signed-in role may do; re-renders when the session changes. */
export function useCan(ability: Ability): boolean {
  useSession()
  return session.can(ability)
}

export const can = (ability: Ability) => session.can(ability)

/** Why this account cannot do `need` (on `plan`), or undefined; re-renders when the session changes. */
export function useWhyNot(need: Need, plan?: Plan): string | undefined {
  const state = useSession()
  return whyNot(
    state.state === 'signed-in' ? state.session : undefined,
    need,
    plan,
  )
}
