import { describe, expect, it, vi } from 'vitest'
import {
  adoptAccountSettings,
  applyAccountSettings,
  chooseSetting,
  type SettingsTargets,
} from './accountSettings'
import type { AccountSettings, Session } from '../../shared/types'

function targets(saveAnswer?: () => Promise<AccountSettings>) {
  const state = { theme: 'auto' as string, numbering: 'pairs' as string }
  const saved: AccountSettings[] = []
  const lines: [string, string][] = []
  const t: SettingsTargets = {
    theme: {
      read: () => state.theme as never,
      choose: (c) => {
        state.theme = c
      },
    },
    numbering: {
      read: () => state.numbering as never,
      choose: (n) => {
        state.numbering = n
      },
    },
    account: () => true,
    save: (s) => {
      saved.push(s)
      return saveAnswer ? saveAnswer() : Promise.resolve(s)
    },
    status: (pieces, tone) =>
      lines.push([
        pieces.map((p) => ('text' in p ? p.text : p.name)).join(''),
        tone,
      ]),
  }
  return { t, state, saved, lines }
}

const session = (settings: AccountSettings): Session => ({
  user: {
    id: 'u',
    username: 'pat',
    displayName: 'Pat Planner',
    role: 'planner',
    mustChangePassword: false,
  },
  settings,
  can: ['plan'],
})

describe('applyAccountSettings', () => {
  it('sets the theme and the numbering the account keeps, and leaves the rest', () => {
    const { t, state } = targets()
    applyAccountSettings({ theme: 'dark', numbering: 'pigtails' }, t)
    expect(state).toEqual({ theme: 'dark', numbering: 'pigtails' })
    applyAccountSettings({ theme: 'light' }, t)
    expect(state).toEqual({ theme: 'light', numbering: 'pigtails' })
    // The language is kept by the server; part 8's row will use it.
    applyAccountSettings({ language: 'he' }, t)
    expect(state).toEqual({ theme: 'light', numbering: 'pigtails' })
  })
})

describe('adoptAccountSettings', () => {
  it('applies an account that has settings, and saves nothing', async () => {
    const { t, state, saved } = targets()
    await adoptAccountSettings(session({ theme: 'dark' }), t)
    expect(state.theme).toBe('dark')
    expect(saved).toEqual([])
  })
  it('an account with none gets this browser’s choices, once', async () => {
    const { t, state, saved } = targets()
    state.theme = 'dark'
    await adoptAccountSettings(session({}), t)
    expect(saved).toEqual([{ theme: 'dark', numbering: 'pairs' }])
    expect(state).toEqual({ theme: 'dark', numbering: 'pairs' })
  })
  it('a failed upload changes nothing on screen', async () => {
    const { t, state } = targets(() => Promise.reject(new Error('down')))
    await adoptAccountSettings(session({}), t)
    expect(state.theme).toBe('auto')
  })
})

describe('chooseSetting', () => {
  it('applies at once, saves the one field, and says so', async () => {
    const { t, state, saved, lines } = targets()
    const done = chooseSetting('theme', 'dark', t)
    expect(state.theme).toBe('dark')
    await done
    expect(saved).toEqual([{ theme: 'dark' }])
    expect(lines).toEqual([['Saved to your account: Theme', 'ok']])
    await chooseSetting('numbering', 'pigtails', t)
    expect(lines[1]).toEqual(['Saved to your account: HDFs and panels', 'ok'])
  })
  it('a failed save puts the choice back and writes the message', async () => {
    const { t, state, lines } = targets(() =>
      Promise.reject(new Error('Sign in to go on.')),
    )
    await chooseSetting('theme', 'dark', t)
    expect(state.theme).toBe('auto')
    expect(lines).toEqual([['Sign in to go on.', 'bad']])
  })
  it('a failure of an older choice never undoes a newer one', async () => {
    let fail: (e: Error) => void = () => {}
    const { t, state } = targets()
    const first = vi.fn(
      () => new Promise<AccountSettings>((_, reject) => (fail = reject)),
    )
    t.save = first
    const older = chooseSetting('theme', 'dark', t)
    t.save = (s) => Promise.resolve(s)
    const newer = chooseSetting('theme', 'light', t)
    await Promise.resolve()
    fail(new Error('late'))
    await Promise.all([older, newer])
    expect(state.theme).toBe('light')
  })
  it('saves are sent one after the other, so the last choice is the account’s', async () => {
    const { t } = targets()
    const order: string[] = []
    let release: () => void = () => {}
    t.save = (s) => {
      order.push(`start ${s.theme}`)
      return new Promise((resolve) => {
        const done = () => {
          order.push(`end ${s.theme}`)
          resolve(s)
        }
        if (s.theme === 'dark') release = done
        else done()
      })
    }
    const first = chooseSetting('theme', 'dark', t)
    const second = chooseSetting('theme', 'light', t)
    await new Promise((r) => setTimeout(r, 0))
    expect(order).toEqual(['start dark'])
    release()
    await Promise.all([first, second])
    expect(order).toEqual([
      'start dark',
      'end dark',
      'start light',
      'end light',
    ])
  })
})

describe('Guest Viewer: a guest’s choice', () => {
  it('is applied and kept in this browser only: no account write, no line', async () => {
    const { t, state, saved, lines } = targets()
    await chooseSetting('theme', 'dark', { ...t, account: () => false })
    expect(state.theme).toBe('dark')
    expect(saved).toEqual([])
    expect(lines).toEqual([])
  })
})
