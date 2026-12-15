import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrast } from '../../shared/contrast'

// Map-6: a selection dims borders, fills and lines, never the text and never
// with opacity. The dimmed card's text is read from map.css and resolved through
// theme.css's light and dark blocks, the way the browser would.

const SRC = join(process.cwd(), 'src')
const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')
const themeCss = strip(readFileSync(join(SRC, 'shared/theme.css'), 'utf8'))
const mapCss = strip(readFileSync(join(SRC, 'features/map/map.css'), 'utf8'))

const norm = (x: string) => x.replace(/\s+/g, '').replace(/"/g, "'")
function block(css: string, selector: string): Map<string, string> {
  for (const m of css.matchAll(/([^{};]+)\{([^{}]*)\}/g))
    if (norm(m[1]) === norm(selector))
      return new Map(
        [...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((d) => [
          d[1],
          d[2].trim(),
        ]),
      )
  throw new Error(`no block ${selector}`)
}
const aliases = block(themeCss, ':root, [data-theme]')
const themes = {
  light: block(themeCss, ":root, [data-theme='light']"),
  dark: block(themeCss, "[data-theme='dark']"),
}

/** A value with its var(--…) chain resolved in one theme. */
function resolve(value: string, theme: keyof typeof themes): string {
  const m = /^var\((--[\w-]+)\)$/.exec(value.trim())
  if (!m) return value.trim()
  const next = themes[theme].get(m[1]) ?? aliases.get(m[1])
  if (next === undefined) throw new Error(`${m[1]} is not a token`)
  return resolve(next, theme)
}

/** Every declaration of map.css's rules whose selector list holds `selector`. */
function declarations(selector: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of mapCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1].split(',').map((s) => norm(s))
    if (!selectors.includes(norm(selector))) continue
    for (const d of m[2].matchAll(/([\w-]+)\s*:\s*([^;]+);/g))
      out.set(d[1], d[2].trim())
  }
  return out
}

describe('Map-6: dimming keeps the text', () => {
  it('a dimmed card or AGG: text --text-muted, fill --surface-dim, border --border-subtle, no shadow (D66 R11)', () => {
    for (const sel of ['.hcard[data-dim]', '.hframe-agg[data-dim]']) {
      const d = declarations(sel)
      expect(d.get('color'), sel).toBe('var(--text-muted)')
      expect(d.get('background'), sel).toBe('var(--surface-dim)')
    }
    for (const sel of ['.hcard[data-dim]', '.hframe[data-dim]']) {
      expect(declarations(sel).get('border-color'), sel).toBe(
        'var(--border-subtle)',
      )
      expect(declarations(sel).get('box-shadow'), sel).toBe('none')
    }
  })

  it('a dimmed card’s text is 4.5:1 or more on its fill, in both themes', () => {
    const d = declarations('.hcard[data-dim]')
    for (const theme of ['light', 'dark'] as const) {
      const fg = resolve(d.get('color')!, theme)
      const bg = resolve(d.get('background')!, theme)
      expect(
        contrast(fg, bg),
        `${theme}: ${fg} on ${bg}`,
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('the dimmed fill is quieter than a card and the dimmed border fainter than a card’s', () => {
    for (const theme of ['light', 'dark'] as const) {
      const page = resolve('var(--surface-page)', theme)
      const card = resolve('var(--surface)', theme)
      const dim = resolve('var(--surface-dim)', theme)
      // Nearer the canvas than a card is.
      expect(contrast(dim, page), theme).toBeLessThan(contrast(card, page))
      expect(
        contrast(resolve('var(--border-subtle)', theme), card),
        theme,
      ).toBeLessThan(contrast(resolve('var(--border)', theme), card))
      expect(
        contrast(resolve('var(--line-dim)', theme), page),
        theme,
      ).toBeLessThan(contrast(resolve('var(--border-strong)', theme), page))
    }
  })

  it('no rule of the tree uses opacity to dim, and a dimmed line takes --line-dim', () => {
    for (const m of mapCss.matchAll(/([^{}]+)\{([^{}]*)\}/g))
      if (/data-dim|dimmed|\.dim\b/.test(m[1]))
        expect(m[2], m[1].trim()).not.toMatch(/opacity/)
    expect(declarations('path.hline.dim').get('stroke')).toBe('var(--line-dim)')
  })

  it('Map-18: the open card’s quiet line is not italic', () => {
    expect(declarations('.hcard-rest').get('font-style')).toBeUndefined()
    expect(mapCss).not.toMatch(/italic/)
  })
})
