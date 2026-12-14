import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18next from './setup'
import {
  chooseLanguage,
  dirOf,
  LANGUAGE_KEY,
  readLanguage,
  startLanguageSync,
} from './language'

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

// The unit tests run in Node: a tiny element with attributes stands in for <html>.
function fakeElement() {
  const attrs = new Map<string, string>()
  return {
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
  }
}

describe('the language store (D62: English until עברית is chosen)', () => {
  let root = fakeElement()
  beforeEach(() => {
    vi.stubGlobal('localStorage', fakeStorage())
    root = fakeElement()
    vi.stubGlobal('document', { documentElement: root })
  })
  afterEach(async () => {
    chooseLanguage('en')
    vi.unstubAllGlobals()
    await i18next.changeLanguage('en')
  })

  it('is English with nothing stored', () => {
    expect(readLanguage()).toBe('en')
  })

  it('reads a stored עברית, and anything else as English', () => {
    localStorage.setItem(LANGUAGE_KEY, 'he')
    expect(readLanguage()).toBe('he')
    localStorage.setItem(LANGUAGE_KEY, 'fr')
    expect(readLanguage()).toBe('en')
  })

  it('the direction of each language', () => {
    expect(dirOf('en')).toBe('ltr')
    expect(dirOf('he')).toBe('rtl')
  })

  it('choosing stores it, sets <html lang dir> and changes i18next, without a reload', () => {
    chooseLanguage('he')
    expect(localStorage.getItem(LANGUAGE_KEY)).toBe('he')
    expect(root.getAttribute('lang')).toBe('he')
    expect(root.getAttribute('dir')).toBe('rtl')
    expect(i18next.language).toBe('he')
    chooseLanguage('en')
    expect(root.getAttribute('lang')).toBe('en')
    expect(root.getAttribute('dir')).toBe('ltr')
    expect(i18next.language).toBe('en')
  })

  it('with storage blocked the choice lasts the visit', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(() => chooseLanguage('he')).not.toThrow()
    expect(readLanguage()).toBe('he')
    chooseLanguage('en')
    expect(readLanguage()).toBe('en')
  })

  it('another tab choosing a language is followed (the storage event)', () => {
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
    const stop = startLanguageSync()
    // The other tab wrote the shared storage, then the event arrives here.
    localStorage.setItem(LANGUAGE_KEY, 'he')
    fn!({ key: LANGUAGE_KEY, newValue: 'he' })
    expect(root.getAttribute('dir')).toBe('rtl')
    expect(i18next.language).toBe('he')
    expect(readLanguage()).toBe('he')
    fn!({ key: 'nettop-theme', newValue: 'dark' })
    expect(i18next.language).toBe('he')
    localStorage.setItem(LANGUAGE_KEY, 'xx')
    fn!({ key: LANGUAGE_KEY, newValue: 'xx' })
    expect(root.getAttribute('lang')).toBe('en')
    expect(i18next.language).toBe('en')
    stop()
    expect(fn).toBeNull()
  })
})
