import type { Page } from './fixtures'

/**
 * A theme token as the page computes it, so a spec never copies a hex: the
 * token resolved on a probe in the document (in the given theme, or the
 * page's own), as `rgb(r, g, b)`, the form `toHaveCSS` and
 * `getComputedStyle` report.
 */
export function tokenColor(
  page: Page,
  name: string,
  theme?: 'light' | 'dark',
): Promise<string> {
  return page.evaluate(
    ([n, t]) => {
      const probe = document.createElement('span')
      if (t) probe.setAttribute('data-theme', t)
      probe.style.color = `var(${n})`
      document.body.appendChild(probe)
      const value = getComputedStyle(probe).color
      probe.remove()
      return value
    },
    [name, theme ?? ''] as const,
  )
}

/** The token's declared text (a hex) in a theme, as the stylesheet holds it. */
export function tokenValue(
  page: Page,
  name: string,
  theme: 'light' | 'dark',
): Promise<string> {
  return page.evaluate(
    ([n, t]) => {
      const probe = document.createElement('span')
      probe.setAttribute('data-theme', t)
      document.body.appendChild(probe)
      const value = getComputedStyle(probe).getPropertyValue(n).trim()
      probe.remove()
      return value
    },
    [name, theme] as const,
  )
}
