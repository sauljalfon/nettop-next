import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyTheme,
  followSystem,
  inLightTheme,
  readThemeChoice,
  resolveTheme,
  storeThemeChoice,
  watchOtherTabs,
} from './themeMode'

describe('resolveTheme', () => {
  it('Light and Dark are themselves, whatever the system is', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
  it('Auto follows the system', () => {
    expect(resolveTheme('auto', true)).toBe('dark')
    expect(resolveTheme('auto', false)).toBe('light')
  })
})

function fakeStorage(initial: Record<string, string> = {}) {
  const data = { ...initial }
  return {
    getItem: (k: string) => (k in data ? data[k] : null),
    setItem: (k: string, v: string) => {
      data[k] = v
    },
    removeItem: (k: string) => {
      delete data[k]
    },
  }
}

// The unit tests run in Node: a tiny element with attributes stands in for the DOM.
function fakeElement() {
  const attrs = new Map<string, string>()
  return {
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    removeAttribute: (k: string) => void attrs.delete(k),
    hasAttribute: (k: string) => attrs.has(k),
  }
}

describe('the browser wrappers', () => {
  let root = fakeElement()
  let listener: ((e: { matches: boolean }) => void) | null = null
  beforeEach(() => {
    listener = null
    vi.stubGlobal('localStorage', fakeStorage())
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: (_: string, fn: typeof listener) => {
        listener = fn
      },
      removeEventListener: () => {
        listener = null
      },
    }))
    root = fakeElement()
    vi.stubGlobal('document', { documentElement: root })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('stores and reads a choice; nothing or junk stored reads as auto', () => {
    expect(readThemeChoice()).toBe('auto')
    storeThemeChoice('dark')
    expect(readThemeChoice()).toBe('dark')
    storeThemeChoice('light')
    expect(readThemeChoice()).toBe('light')
    localStorage.setItem('nettop-theme', 'blue')
    expect(readThemeChoice()).toBe('auto')
  })

  it('a storage event from another tab calls onChange with its choice', () => {
    let fn:
      ((e: { key: string | null; newValue: string | null }) => void) | null =
      null
    vi.stubGlobal('window', {
      addEventListener: (_: string, f: typeof fn) => {
        fn = f
      },
      removeEventListener: () => {
        fn = null
      },
    })
    const seen: string[] = []
    const stop = watchOtherTabs((c) => seen.push(c))
    fn!({ key: 'nettop-theme', newValue: 'dark' })
    fn!({ key: 'other', newValue: 'light' })
    fn!({ key: 'nettop-theme', newValue: 'blue' })
    expect(seen).toEqual(['dark', 'auto'])
    stop()
    expect(fn).toBeNull()
  })

  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(() => storeThemeChoice('light')).not.toThrow()
    expect(readThemeChoice()).toBe('light') // lasts the visit
  })

  it('applyTheme sets the attribute', () => {
    applyTheme('dark')
    expect(root.getAttribute('data-theme')).toBe('dark')
  })

  it('followSystem applies a system change while the choice is auto', () => {
    const stop = followSystem()
    listener!({ matches: true })
    expect(root.getAttribute('data-theme')).toBe('dark')
    listener!({ matches: false })
    expect(root.getAttribute('data-theme')).toBe('light')
    stop()
    expect(listener).toBeNull()
  })

  it('followSystem does nothing once Light or Dark is chosen', () => {
    followSystem()
    storeThemeChoice('light')
    root.setAttribute('data-theme', 'light')
    listener!({ matches: true })
    expect(root.getAttribute('data-theme')).toBe('light')
  })
})

describe('inLightTheme (exports stay light)', () => {
  it('marks the elements light for the capture and restores them after, even on an error', async () => {
    const a = fakeElement() as unknown as HTMLElement
    const b = fakeElement() as unknown as HTMLElement
    b.setAttribute('data-theme', 'dark')
    const seen: (string | null)[] = []
    await inLightTheme([a, b], async () => {
      seen.push(a.getAttribute('data-theme'), b.getAttribute('data-theme'))
    })
    expect(seen).toEqual(['light', 'light'])
    expect(a.hasAttribute('data-theme')).toBe(false)
    expect(b.getAttribute('data-theme')).toBe('dark')
    await expect(
      inLightTheme([a], async () => {
        throw new Error('capture failed')
      }),
    ).rejects.toThrow('capture failed')
    expect(a.hasAttribute('data-theme')).toBe(false)
  })
})
