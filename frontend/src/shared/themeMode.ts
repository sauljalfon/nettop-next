// The theme: Light, Dark or Auto (A2 task 3, M5d.3 task 2). The choice is kept in
// this browser; Auto (also what nothing stored, or anything else, means) follows
// the system, live. The inline script in index.html sets the first value before
// anything is drawn and must resolve the same way: change both together.

import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark'
export type ThemeChoice = Theme | 'auto'

export const STORAGE_KEY = 'nettop-theme'

const isChoice = (v: unknown): v is ThemeChoice =>
  v === 'light' || v === 'dark' || v === 'auto'

const parseChoice = (v: unknown): ThemeChoice => (isChoice(v) ? v : 'auto')

/** What a choice shows: Light and Dark as they are, Auto as the system is. */
export function resolveTheme(choice: ThemeChoice, systemDark: boolean): Theme {
  if (choice === 'auto') return systemDark ? 'dark' : 'light'
  return choice
}

// With storage blocked the choice lasts this visit.
let memory: ThemeChoice | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

export function readThemeChoice(): ThemeChoice {
  try {
    return parseChoice(localStorage.getItem(STORAGE_KEY))
  } catch {
    return memory ?? 'auto' // private window or blocked storage
  }
}

export function storeThemeChoice(choice: ThemeChoice): void {
  memory = choice
  try {
    localStorage.setItem(STORAGE_KEY, choice)
  } catch {
    /* the choice lasts this visit only */
  }
  notify()
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme)
}

export function currentTheme(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'dark'
    ? 'dark'
    : 'light'
}

function systemDark(): boolean {
  try {
    return matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

/** Applies a choice to the page. */
export function applyChoice(choice: ThemeChoice): void {
  applyTheme(resolveTheme(choice, systemDark()))
}

/** Stores a choice and applies it. */
export function chooseTheme(choice: ThemeChoice): void {
  storeThemeChoice(choice)
  applyChoice(choice)
}

/**
 * Follows the system's light or dark while the choice is Auto. Returns the
 * function that stops following.
 */
export function followSystem(onChange?: (theme: Theme) => void): () => void {
  let query: MediaQueryList
  try {
    query = matchMedia('(prefers-color-scheme: dark)')
  } catch {
    return () => {}
  }
  const listener = (event: { matches: boolean }) => {
    if (readThemeChoice() !== 'auto') return
    const theme = resolveTheme('auto', event.matches)
    applyTheme(theme)
    onChange?.(theme)
  }
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

/**
 * Calls `onChange` with the new choice when another tab of this browser changes
 * it (the `storage` event). Returns the function that stops listening.
 */
export function watchOtherTabs(
  onChange: (choice: ThemeChoice) => void,
): () => void {
  if (typeof window === 'undefined') return () => {}
  const listener = (event: { key: string | null; newValue: string | null }) => {
    if (event.key === STORAGE_KEY) onChange(parseChoice(event.newValue))
  }
  window.addEventListener('storage', listener)
  return () => window.removeEventListener('storage', listener)
}

/** Keeps the page in step with the system and with the other tabs; the app mounts it once. */
export function startThemeSync(): () => void {
  const stopSystem = followSystem()
  const stopTabs = watchOtherTabs((choice) => {
    memory = choice
    applyChoice(choice)
    notify()
  })
  return () => {
    stopSystem()
    stopTabs()
  }
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

export const useThemeChoice = (): ThemeChoice =>
  useSyncExternalStore(subscribe, readThemeChoice, () => 'auto' as const)

/**
 * Runs `capture` with the given elements in the light theme, whatever the page's
 * theme is, and puts them back afterwards (exports and print stay light: their
 * tokens resolve to the light values inside an element marked light).
 */
export async function inLightTheme<T>(
  elements: readonly HTMLElement[],
  capture: () => Promise<T>,
): Promise<T> {
  const before = elements.map((e) => e.getAttribute('data-theme'))
  elements.forEach((e) => e.setAttribute('data-theme', 'light'))
  try {
    return await capture()
  } finally {
    elements.forEach((e, i) => {
      if (before[i] === null) e.removeAttribute('data-theme')
      else e.setAttribute('data-theme', before[i]!)
    })
  }
}
