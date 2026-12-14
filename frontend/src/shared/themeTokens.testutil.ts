import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// A theme's tokens, read from theme.css: the theme's own block plus the alias
// block, with var() aliases resolved against that theme's greys.
function themeCss(): string {
  return readFileSync(
    join(process.cwd(), 'src/shared/theme.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '')
}
function blockBody(css: string, selector: string): string {
  const norm = (x: string) => x.replace(/\s+/g, '').replace(/"/g, "'")
  // Every block with this selector, in order (the identity block repeats the theme selectors).
  const bodies = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
    .filter((m) => norm(m[1]) === norm(selector))
    .map((m) => m[2])
  if (bodies.length === 0) throw new Error(`no block for ${selector}`)
  return bodies.join('\n')
}
export function themeTokens(theme: 'light' | 'dark'): Record<string, string> {
  const css = themeCss()
  const raw: Record<string, string> = {}
  for (const sel of [
    theme === 'light' ? ":root, [data-theme='light']" : "[data-theme='dark']",
    ':root, [data-theme]',
  ])
    for (const m of blockBody(css, sel).matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
      raw[m[1]] = m[2].trim()
  const resolve = (name: string, depth = 0): string => {
    const v = raw[name]
    if (v === undefined) throw new Error(`${name} is not defined`)
    const m = /^var\((--[\w-]+)\)$/.exec(v)
    if (!m) return v
    if (depth > 5) throw new Error(`${name}: alias loop`)
    return resolve(m[1], depth + 1)
  }
  return new Proxy({} as Record<string, string>, {
    get: (_t, k: string) => resolve(k),
  })
}
