import { describe, expect, it, vi } from 'vitest'
import { APIError } from '../../shared/api'
import type { Session } from '../../shared/types'
import {
  createSessionStore,
  sessionWritesIt,
  type SessionDeps,
} from './session'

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
