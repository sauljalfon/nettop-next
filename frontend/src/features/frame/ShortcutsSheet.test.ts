import { describe, expect, it } from 'vitest'
import { SHORTCUTS } from './ShortcutsSheet'

describe('SHORTCUTS', () => {
  it('lists the keys that exist, each once', () => {
    const keys = SHORTCUTS.map((s) => s.keys)
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys).toEqual(
      expect.arrayContaining(['Ctrl K or ⌘K', '/', '?', 'Esc', 'Alt+Enter']),
    )
    for (const s of SHORTCUTS) expect(s.what.length).toBeGreaterThan(3)
  })
})
