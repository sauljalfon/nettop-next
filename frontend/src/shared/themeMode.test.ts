import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyTheme,
  followSystem,
  inLightTheme,
  initialTheme,
  readStoredTheme,
  storeTheme,
} from './themeMode'

describe('initialTheme', () => {
  it('a stored choice wins over the system', () => {
    expect(initialTheme('light', true)).toBe('light')
    expect(initialTheme('dark', false)).toBe('dark')
  })
  it('otherwise the system decides', () => {
    expect(initialTheme(null, true)).toBe('dark')
    expect(initialTheme(null, false)).toBe('light')
  })
  it('junk stored values are ignored', () => {
    expect(initialTheme('purple', true)).toBe('dark')
    expect(initialTheme('', false)).toBe('light')
    expect(initialTheme('DARK', false)).toBe('light')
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

  it('stores and reads a choice, and ignores junk', () => {
    expect(readStoredTheme()).toBeNull()
    storeTheme('dark')
    expect(readStoredTheme()).toBe('dark')
    localStorage.setItem('nettop-theme', 'blue')
    expect(readStoredTheme()).toBeNull()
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
    expect(readStoredTheme()).toBeNull()
    expect(() => storeTheme('light')).not.toThrow()
  })

  it('applyTheme sets the attribute', () => {
    applyTheme('dark')
    expect(root.getAttribute('data-theme')).toBe('dark')
  })

  it('followSystem applies a system change while nothing is stored', () => {
    const stop = followSystem()
    listener!({ matches: true })
    expect(root.getAttribute('data-theme')).toBe('dark')
    listener!({ matches: false })
    expect(root.getAttribute('data-theme')).toBe('light')
    stop()
    expect(listener).toBeNull()
  })

  it('followSystem does nothing once a choice is stored', () => {
    followSystem()
    storeTheme('light')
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
