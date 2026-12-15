import { describe, expect, it, vi } from 'vitest'
import { APIError } from '../../shared/api'
import type { Session } from '../../shared/types'
import {
  createSessionStore,
  sessionWritesIt,
  VIEWER_CAN,
  type SessionDeps,
} from './session'
import { en } from './strings'

const pat: Session = {
  user: {
    id: 'u1',
    username: 'pat',
    displayName: 'Pat Planner',
    role: 'planner',
    mustChangePassword: false,
  },
  settings: { theme: 'dark' },
  can: ['plan', 'fix'],
}

const refusal = (status: number, code: string, error = code) => {
  const e = new APIError(status, error)
  e.code = code
  return e
}

function deps(over: Partial<SessionDeps> = {}) {
  const lines: string[] = []
  const d: SessionDeps = {
    getSession: vi.fn(async () => pat),
    signIn: vi.fn(async () => pat),
    signOut: vi.fn(async () => {}),
    adopt: vi.fn(async () => {}),
    reload: vi.fn(),
    signedOutPage: vi.fn(),
    status: (pieces) =>
      lines.push(pieces.map((p) => ('text' in p ? p.text : p.name)).join('')),
    ...over,
  }
  return { d, lines }
}

describe('the session store', () => {
  it('starts loading, then is signed in with the account’s settings adopted', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    expect(s.get()).toEqual({ state: 'loading' })
    await s.load()
    expect(s.get()).toEqual({ state: 'signed-in', session: pat })
    expect(d.adopt).toHaveBeenCalledWith(pat)
    expect(s.can('plan')).toBe(true)
    expect(s.can('admin')).toBe(false)
  })
  it('no session at the start: the sign-in page, with no note', async () => {
    const e = refusal(401, 'signed_out', 'Sign in to go on.')
    const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    await s.load()
    expect(s.get()).toEqual({ state: 'signed-out' })
  })
  it('401 session_expired → signed out with the note expired', async () => {
    const s = createSessionStore(deps().d)
    await s.load()
    s.refused(refusal(401, 'session_expired'))
    expect(s.get()).toEqual({ state: 'signed-out', note: 'expired' })
  })
  it('401 signed_out while signed in (a reset, a deactivation) → the note ended', async () => {
    const s = createSessionStore(deps().d)
    await s.load()
    s.refused(refusal(401, 'signed_out'))
    expect(s.get()).toEqual({ state: 'signed-out', note: 'ended' })
    // A second refusal keeps the note.
    s.refused(refusal(401, 'signed_out'))
    expect(s.get()).toEqual({ state: 'signed-out', note: 'ended' })
  })
  it('a wrong password at sign-in is the page’s, not a sign-out', async () => {
    const s = createSessionStore(deps().d)
    s.refused(refusal(401, 'bad_credentials'))
    expect(s.get()).toEqual({ state: 'loading' })
  })
  it('signs in (the hooks hear it) and signs out with the note signed-out', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    await s.load()
    await s.signOut()
    expect(s.get()).toEqual({ state: 'signed-out', note: 'signed-out' })
    const heard: Session[] = []
    const stop = s.onSignedIn((x) => heard.push(x))
    await s.signIn('pat', 'a long password')
    expect(d.signIn).toHaveBeenCalledWith('pat', 'a long password')
    expect(s.get()).toEqual({ state: 'signed-in', session: pat })
    expect(heard).toEqual([pat])
    stop()
  })
  it('a failed sign-in throws to the page and stays signed out', async () => {
    const e = refusal(401, 'bad_credentials')
    const { d } = deps({ signIn: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    s.signedOut()
    await expect(s.signIn('pat', 'wrong')).rejects.toBe(e)
    expect(s.get()).toEqual({ state: 'signed-out' })
  })
  it('a 403 for the role: the server’s sentence in the status line, and the session read again', async () => {
    const { d, lines } = deps()
    const s = createSessionStore(d)
    await s.load()
    const viewer = { ...pat, can: [] }
    d.getSession = vi.fn(async () => viewer)
    s.refused(
      refusal(
        403,
        'role',
        'Viewers can look and trace; ask an Admin for Planner access.',
      ),
    )
    await vi.waitFor(() => expect(s.can('plan')).toBe(false))
    expect(lines).toEqual([
      'Viewers can look and trace; ask an Admin for Planner access.',
    ])
  })
  it('a 403 password_change_required reads the session again (the gate shows the new-password page)', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    await s.load()
    const must = { ...pat, user: { ...pat.user, mustChangePassword: true } }
    d.getSession = vi.fn(async () => must)
    s.refused(refusal(403, 'password_change_required'))
    await vi.waitFor(() =>
      expect(s.get()).toEqual({ state: 'signed-in', session: must }),
    )
  })
  it('the minute’s check is a background read, only while signed in and the page is shown', async () => {
    vi.useFakeTimers()
    try {
      const { d } = deps()
      let visible = true
      const s = createSessionStore(d, () => visible)
      await s.load()
      const stop = s.startCheck(60_000)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(d.getSession).toHaveBeenLastCalledWith(true)
      const calls = vi.mocked(d.getSession).mock.calls.length
      visible = false
      await vi.advanceTimersByTimeAsync(60_000)
      expect(vi.mocked(d.getSession).mock.calls.length).toBe(calls)
      stop()
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the minute’s check', () => {
  it('an unchanged answer keeps the same state (nothing redraws)', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    await s.load()
    const before = s.get()
    d.getSession = vi.fn(async () => ({ ...pat }))
    await s.refresh(true)
    expect(s.get()).toBe(before)
  })
})

describe('fix round 1', () => {
  it('another user under the same cookie (another tab signed in): a full reload to the gate', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    await s.load()
    d.getSession = vi.fn(async () => ({
      ...pat,
      user: { ...pat.user, id: 'u2', displayName: 'Eden Editor' },
    }))
    await s.refresh(true)
    expect(d.reload).toHaveBeenCalledTimes(1)
  })
  it('the check keeps previousSignInAt and does not redraw for its absence', async () => {
    const withPrevious = { ...pat, previousSignInAt: '2026-12-14T10:00:00Z' }
    const { d } = deps({ signIn: vi.fn(async () => withPrevious) })
    const s = createSessionStore(d)
    s.signedOut()
    await s.signIn('pat', 'a long password')
    const before = s.get()
    await s.refresh(true)
    expect(s.get()).toBe(before)
  })
  it('a 401 of a request sent before this sign-in does not sign the new session out', async () => {
    const s = createSessionStore(deps().d)
    s.signedOut()
    await s.signIn('pat', 'a long password')
    s.refused(refusal(401, 'signed_out'), true)
    expect(s.get().state).toBe('signed-in')
    s.refused(refusal(401, 'signed_out'))
    expect(s.get()).toEqual({ state: 'signed-out', note: 'ended' })
  })
  it('signing out clears the previous user’s page (the status lines, the tab title)', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    await s.load()
    await s.signOut()
    expect(d.signedOutPage).toHaveBeenCalled()
  })
  it('the first read failing for another reason: signed out with the server’s sentence, to retry', async () => {
    const e = new APIError(503, 'The database is not reachable.')
    const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    await s.load()
    expect(s.get()).toEqual({
      state: 'signed-out',
      unreachable: 'The database is not reachable.',
    })
    d.getSession = vi.fn(async () => pat)
    await s.load()
    expect(s.get().state).toBe('signed-in')
  })
  it('refresh says whether it read the session', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    await s.load()
    expect(await s.refresh()).toBe(true)
    d.getSession = vi.fn(async () => Promise.reject(new Error('down')))
    expect(await s.refresh()).toBe(false)
  })
})

describe('M7 T6 review I2: a role that changes', () => {
  it('tells the role hooks when a read finds another role, raised or lowered; not for the same role', async () => {
    const editor: Session = {
      ...pat,
      user: { ...pat.user, role: 'editor' },
      can: ['plan', 'fix', 'record'],
    }
    const viewer: Session = {
      ...pat,
      user: { ...pat.user, role: 'viewer' },
      can: [],
    }
    const answers = [pat, pat, editor, viewer]
    const { d } = deps({
      getSession: vi.fn(async () => answers.shift() ?? viewer),
    })
    const s = createSessionStore(d)
    const heard: string[] = []
    s.onRoleChanged((session) => heard.push(session.user.role))
    await s.load()
    await s.refresh(true)
    expect(heard).toEqual([])
    await s.refresh(true)
    expect(heard).toEqual(['editor'])
    await s.refresh()
    expect(heard).toEqual(['editor', 'viewer'])
  })
})

it('final fix FR-21: the one role refusal writes one line; its caller leaves the line to the session', () => {
  const role = refusal(
    403,
    'role',
    'Only Editors and Admins record plans as installed.',
  )
  expect(sessionWritesIt(role)).toBe(true)
  // Every other failure is the caller's to write.
  expect(sessionWritesIt(refusal(403, 'csrf'))).toBe(false)
  expect(sessionWritesIt(refusal(409, 'last_admin'))).toBe(false)
  expect(sessionWritesIt(new Error('Network down'))).toBe(false)
})

describe('Guest Viewer: a server that lets guests read', () => {
  const guestRefusal = (code: string) => {
    const e = refusal(401, code)
    e.fields = { guest: true }
    return e
  }
  it('the first read answered 401 with guest: the guest frame, no sign-in page', async () => {
    const e = guestRefusal('signed_out')
    const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    await s.load()
    expect(s.get()).toEqual({ state: 'guest', signingIn: false })
  })
  it('a 401 without guest is still the sign-in page (GUEST_VIEW off)', async () => {
    const e = refusal(401, 'signed_out')
    const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    await s.load()
    expect(s.get()).toEqual({ state: 'signed-out' })
  })
  it('openSignIn and closeSignIn toggle the sign-in page over the guest frame', async () => {
    const e = guestRefusal('signed_out')
    const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    await s.load()
    s.openSignIn()
    expect(s.get()).toEqual({ state: 'guest', signingIn: true })
    s.closeSignIn()
    expect(s.get()).toEqual({ state: 'guest', signingIn: false })
  })
  it('signing in from the guest frame: signed in', async () => {
    const e = guestRefusal('signed_out')
    const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    await s.load()
    s.openSignIn()
    await s.signIn('pat', 'a long password')
    expect(s.get()).toEqual({ state: 'signed-in', session: pat })
  })
  it('signing out on a guest server: back to the guest frame, the last user’s page cleared, one line', async () => {
    const e = guestRefusal('signed_out')
    const { d, lines } = deps()
    const s = createSessionStore(d)
    await s.load()
    // Signed in, no 401 said whether guests may read: the store asks after the sign-out.
    d.getSession = vi.fn(async () => {
      s.refused(e) // the API's listener hears the probe's 401 first
      return Promise.reject(e)
    })
    await s.signOut()
    expect(s.get()).toEqual({
      state: 'guest',
      note: 'signed-out',
      signingIn: false,
    })
    expect(d.signedOutPage).toHaveBeenCalledTimes(1)
    expect(lines).toEqual([en.signIn.notes['signed-out']])
  })
  it('an expired cookie on a guest server: the note once, then a guest', async () => {
    const { d, lines } = deps()
    const s = createSessionStore(d)
    await s.load()
    s.refused(guestRefusal('session_expired'))
    expect(s.get()).toEqual({
      state: 'guest',
      note: 'expired',
      signingIn: false,
    })
    expect(d.signedOutPage).toHaveBeenCalledTimes(1)
    // Other requests refused in the same moment add no second line.
    s.refused(guestRefusal('signed_out'))
    expect(s.get()).toEqual({
      state: 'guest',
      note: 'expired',
      signingIn: false,
    })
    expect(lines).toEqual([en.signIn.notes.expired])
  })
  it('an expired cookie at the first read on a guest server: a guest with the note expired', async () => {
    const e = guestRefusal('session_expired')
    const { d, lines } = deps({
      getSession: vi.fn(async () => Promise.reject(e)),
    })
    const s = createSessionStore(d)
    await s.load()
    expect(s.get()).toEqual({
      state: 'guest',
      note: 'expired',
      signingIn: false,
    })
    expect(lines).toEqual([en.signIn.notes.expired])
  })
  it('a reset or a deactivation while signed in on a guest server: a guest with the note ended', async () => {
    const { d } = deps()
    const s = createSessionStore(d)
    await s.load()
    s.refused(guestRefusal('signed_out'))
    expect(s.get()).toEqual({ state: 'guest', note: 'ended', signingIn: false })
  })
  it('a wrong password on the guest’s sign-in page stays a guest on that page', async () => {
    const bad = refusal(401, 'bad_credentials')
    const e = guestRefusal('signed_out')
    const { d } = deps({
      getSession: vi.fn(async () => Promise.reject(e)),
      signIn: vi.fn(async () => Promise.reject(bad)),
    })
    const s = createSessionStore(d)
    await s.load()
    s.openSignIn()
    s.refused(bad)
    await expect(s.signIn('pat', 'wrong')).rejects.toBe(bad)
    expect(s.get()).toEqual({ state: 'guest', signingIn: true })
  })
  it('a guest can what a Viewer can, and nothing more', async () => {
    const e = guestRefusal('signed_out')
    const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
    const s = createSessionStore(d)
    await s.load()
    for (const ability of ['plan', 'fix', 'record', 'admin'] as const)
      expect(s.can(ability)).toBe(VIEWER_CAN.includes(ability))
    expect(s.can('plan')).toBe(false)
  })
})

it('Guest Viewer: signing out on a server without guests is the sign-in page, as before', async () => {
  const { d, lines } = deps()
  const s = createSessionStore(d)
  await s.load()
  const e = refusal(401, 'signed_out')
  d.getSession = vi.fn(async () => {
    s.refused(e)
    return Promise.reject(e)
  })
  await s.signOut()
  expect(s.get()).toEqual({ state: 'signed-out', note: 'signed-out' })
  expect(lines).toEqual([])
})

describe('Guest Viewer fix round 1', () => {
  const guestRefusal = (code: string) => {
    const e = refusal(401, code)
    e.fields = { guest: true }
    return e
  }
  it('I1: a guest tab runs the minute’s check; a session found (another tab signed in) reloads', async () => {
    vi.useFakeTimers()
    try {
      const e = guestRefusal('signed_out')
      const { d } = deps({ getSession: vi.fn(async () => Promise.reject(e)) })
      const s = createSessionStore(d, () => true)
      await s.load()
      const stop = s.startCheck(60_000)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(d.getSession).toHaveBeenLastCalledWith(true)
      expect(d.reload).not.toHaveBeenCalled()
      expect(s.get()).toEqual({ state: 'guest', signingIn: false })
      d.getSession = vi.fn(async () => pat)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(d.reload).toHaveBeenCalledTimes(1)
      stop()
    } finally {
      vi.useRealTimers()
    }
  })
  it('M3: once guests are learned, a 401 without the flag (a race) still leads to the guest', async () => {
    const { d } = deps({
      getSession: vi.fn(async () => Promise.reject(guestRefusal('signed_out'))),
    })
    const s = createSessionStore(d)
    await s.load()
    await s.signIn('pat', 'a long password')
    s.refused(refusal(401, 'signed_out'))
    expect(s.get()).toEqual({ state: 'guest', note: 'ended', signingIn: false })
  })
  it('M1: Back gives the focus back to the circle, once', async () => {
    const { d } = deps({
      getSession: vi.fn(async () => Promise.reject(guestRefusal('signed_out'))),
    })
    const s = createSessionStore(d)
    await s.load()
    expect(s.takeBackFocus()).toBe(false)
    s.openSignIn()
    s.closeSignIn()
    expect(s.takeBackFocus()).toBe(true)
    expect(s.takeBackFocus()).toBe(false)
  })
})
