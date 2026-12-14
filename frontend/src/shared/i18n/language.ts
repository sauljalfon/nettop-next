// The language: English or עברית (D56, D62). The choice is kept in this
// browser (until M7 moves it to the account, D60); English until עברית is
// chosen. The inline script in index.html sets <html lang dir> before anything
// is drawn and must read the same way: change both together.

// The package's default instance, the one setup.ts starts (importing setup here
// would be a cycle: setup reads the stored language from this module).
import i18next from 'i18next'
import { useSyncExternalStore } from 'react'

export type Language = 'en' | 'he'

export const LANGUAGE_KEY = 'nettop-language'

const parse = (v: unknown): Language => (v === 'he' ? 'he' : 'en')

/** The direction a language reads in. */
export const dirOf = (l: Language): 'ltr' | 'rtl' =>
  l === 'he' ? 'rtl' : 'ltr'

// With storage blocked the choice lasts this visit.
let memory: Language | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function readLanguage(): Language {
  try {
    return parse(localStorage.getItem(LANGUAGE_KEY))
  } catch {
    return memory ?? 'en' // private window, blocked storage, or no browser
  }
}

/** Sets <html lang dir> and the words, in place: nothing reloads. */
function applyLanguage(l: Language): void {
  try {
    document.documentElement.setAttribute('lang', l)
    document.documentElement.setAttribute('dir', dirOf(l))
  } catch {
    /* no document (unit tests in Node) */
  }
  if (i18next.language !== l) void i18next.changeLanguage(l)
}

/** Stores a choice and applies it. */
export function chooseLanguage(l: Language): void {
  memory = l
  try {
    localStorage.setItem(LANGUAGE_KEY, l)
  } catch {
    /* the choice lasts this visit only */
  }
  applyLanguage(l)
  notify()
}

/**
 * Keeps the page in step with the other tabs of this browser (the `storage`
 * event); the app starts it once. Returns the function that stops it.
 */
export function startLanguageSync(): () => void {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: { key: string | null; newValue: string | null }) => {
    if (event.key !== LANGUAGE_KEY) return
    const l = parse(event.newValue)
    memory = l
    applyLanguage(l)
    notify()
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export const useLanguage = (): Language =>
  useSyncExternalStore(subscribe, readLanguage, () => 'en' as const)
