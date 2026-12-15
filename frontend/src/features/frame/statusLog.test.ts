import { describe, expect, it } from 'vitest'
import { pushEntry, statusLog, type StatusEntry } from './statusLog'

const entry = (n: number): StatusEntry => ({
  pieces: [{ text: `m${n}` }],
  tone: 'ok',
  at: n,
})

describe('pushEntry', () => {
  it('puts the newest first', () => {
    const log = pushEntry(pushEntry([], entry(1)), entry(2))
    expect(log.map((e) => e.at)).toEqual([2, 1])
  })
  it('drops the oldest at the 11th push', () => {
    let log: StatusEntry[] = []
    for (let i = 1; i <= 11; i++) log = pushEntry(log, entry(i))
    expect(log).toHaveLength(10)
    expect(log[0].at).toBe(11)
    expect(log[9].at).toBe(2)
  })
  it('writes a line said twice at once only once (M7 T5 M10: the role refusal)', () => {
    const said = (at: number): StatusEntry => ({
      pieces: [{ text: 'Viewers can look and trace.' }],
      tone: 'bad',
      at,
    })
    const log = pushEntry(pushEntry([entry(1)], said(1000)), said(1500))
    expect(log).toHaveLength(2)
    expect(log[0].at).toBe(1500)
    // Later, or in another tone, it is a new line.
    expect(pushEntry(log, said(5000))).toHaveLength(3)
    expect(pushEntry(log, { ...said(1600), tone: 'ok' })).toHaveLength(3)
  })
  it('folds only refusals: two same ok lines at once are two events (review M1)', () => {
    const saved = (at: number): StatusEntry => ({
      pieces: [{ text: 'Saved to your account: Theme' }],
      tone: 'ok',
      at,
    })
    expect(pushEntry(pushEntry([], saved(1000)), saved(1200))).toHaveLength(2)
  })
  it('does not change the log it was given', () => {
    const log = [entry(1)]
    pushEntry(log, entry(2))
    expect(log).toHaveLength(1)
  })
})

describe('the session store', () => {
  it('keeps pieces, tells subscribers and defaults to ok', () => {
    let calls = 0
    const off = statusLog.subscribe(() => calls++)
    statusLog.push([{ name: 'אולם' }])
    off()
    expect(calls).toBe(1)
    expect(statusLog.entries()[0].tone).toBe('ok')
    expect(statusLog.entries()[0].pieces).toEqual([{ name: 'אולם' }])
    statusLog.push([{ text: 'x' }], 'bad')
    expect(statusLog.entries()[0].tone).toBe('bad')
    expect(calls).toBe(1)
  })
})
