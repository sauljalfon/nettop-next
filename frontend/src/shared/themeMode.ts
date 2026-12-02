// The theme: Light or Dark (A2 task 3). A choice stored in this browser wins;
// until one is made the page follows the system, live. The inline script in
// index.html sets the first value before anything is drawn and must agree with
// `initialTheme` and STORAGE_KEY here: change both together.

export type Theme = 'light' | 'dark'

export const STORAGE_KEY = 'nettop-theme'

const isTheme = (v: unknown): v is Theme => v === 'light' || v === 'dark'

/** The stored choice if it is one of the two themes, otherwise the system's. */
export function initialTheme(
  stored: string | null,
  systemDark: boolean,
): Theme {
  if (isTheme(stored)) return stored
  return systemDark ? 'dark' : 'light'
}

export function readStoredTheme(): Theme | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return isTheme(v) ? v : null
  } catch {
    return null // private window or blocked storage: no remembered choice
  }
}

export function storeTheme(theme: Theme): void {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    /* the choice lasts this visit only */
  }
}

export function applyTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme)
}

export function currentTheme(): Theme {
  return document.documentElement.getAttribute('data-theme') === 'dark'
    ? 'dark'
    : 'light'
}

/**
 * Follows the system's light or dark while nothing is stored. Returns the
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
    if (readStoredTheme()) return
    const theme = initialTheme(null, event.matches)
    applyTheme(theme)
    onChange?.(theme)
  }
  query.addEventListener('change', listener)
  return () => query.removeEventListener('change', listener)
}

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
