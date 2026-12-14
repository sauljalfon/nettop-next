import { describe, expect, it } from 'vitest'
import { isCtrlK } from './FindHost'

const key = (k: string, code: string, more: object = { ctrlKey: true }) => ({
  key: k,
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...more,
})

describe('Ctrl K opens Find on any keyboard layout (D62 rule 14)', () => {
  it('matches the K key by its letter or its place', () => {
    expect(isCtrlK(key('k', 'KeyK'))).toBe(true)
    expect(isCtrlK(key('K', 'KeyK', { metaKey: true }))).toBe(true)
    // A Hebrew keyboard: the same key is "ל".
    expect(isCtrlK(key('ל', 'KeyK'))).toBe(true)
    expect(isCtrlK(key('ל', 'KeyK', { metaKey: true }))).toBe(true)
  })
  it('not without Ctrl or ⌘, not with Alt, not another key', () => {
    expect(isCtrlK(key('k', 'KeyK', {}))).toBe(false)
    expect(isCtrlK(key('k', 'KeyK', { ctrlKey: true, altKey: true }))).toBe(
      false,
    )
    expect(isCtrlK(key('j', 'KeyJ'))).toBe(false)
  })
  it('a Latin layout where K sits elsewhere: by its letter only', () => {
    // Colemak (E on the K key) and Dvorak (T on it): Ctrl+E and Ctrl+T stay theirs.
    expect(isCtrlK(key('e', 'KeyK'))).toBe(false)
    expect(isCtrlK(key('t', 'KeyK'))).toBe(false)
    // Dvorak's K is on the V key.
    expect(isCtrlK(key('k', 'KeyV'))).toBe(true)
  })
})
