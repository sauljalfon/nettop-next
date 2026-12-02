import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { contrast } from './contrast'

describe('contrast', () => {
  it('knows the extremes and accepts short hex', () => {
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5)
    expect(contrast('#000', '#fff')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5)
  })
  it('matches a known pair', () => {
    // #767676 on white is the classic 4.54:1.
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
  })
  it('is symmetric', () => {
    expect(contrast('#1c2b3a', '#ffffff')).toBeCloseTo(
      contrast('#ffffff', '#1c2b3a'),
      10,
    )
  })
  it('rejects junk', () => {
    expect(() => contrast('red', '#fff')).toThrow()
  })
})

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
  for (const m of css.matchAll(/([^{};]+)\{([^{}]*)\}/g))
    if (norm(m[1]) === norm(selector)) return m[2]
  throw new Error(`no block for ${selector}`)
}
function themeTokens(theme: 'light' | 'dark'): Record<string, string> {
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

// The demo's Look page "Checks" table: foreground, background, the ratio needed.
// A '#' value is a fixed colour (white text on a fill).
const CHECKS: [string, string, string, number][] = [
  ['Text on a card', '--text', '--surface', 4.5],
  ['Text on the page floor', '--text', '--surface-page', 4.5],
  ['Muted text on a card', '--text-muted', '--surface', 4.5],
  ['Muted text on a table head', '--text-muted', '--surface-sunk', 4.5],
  ['Faint text on a card', '--text-faint', '--surface', 4.5],
  ['Text on a selected row', '--text', '--surface-selected', 4.5],
  ['Muted text on a selected row', '--text-muted', '--surface-selected', 4.5],
  ['Field border on a card', '--border-field', '--surface', 3],
  ['Focus ring on the floor', '--focus', '--surface-page', 3],
  ['Focus ring on a card', '--focus', '--surface', 3],
  ['Primary button label', '--on-ink', '--g12', 4.5],
  ['Primary button against a card', '--g12', '--surface', 3],
  ['Tooltip and toast text', '--surface', '--g12', 4.5],
  ['Route text on a card', '--route-text', '--surface', 4.5],
  ['Route text on its soft', '--route-text', '--route-soft', 4.5],
  ['Route line on the floor', '--route', '--surface-page', 3],
  ['Warning text on its soft', '--warn-text', '--highlight-soft', 4.5],
  ['Warning text on a card', '--warn-text', '--surface', 4.5],
  ['Amber edge on a card', '--highlight-edge', '--surface', 3],
  ['Danger text on a card', '--danger', '--surface', 4.5],
  ['Danger text on its soft', '--danger', '--danger-soft', 4.5],
  ['White on the Delete button', '#ffffff', '--danger-solid', 4.5],
  ['Proposed text on its soft', '--proposed', '--proposed-soft', 4.5],
  ['Proposed text on a card', '--proposed', '--surface', 4.5],
  ['Text on the plan band', '--text', '--plan-band', 4.5],
  ['Warning text on the plan band', '--warn-text', '--plan-band', 4.5],
  ['Changes count on its badge', '--on-proposed', '--proposed', 4.5],
  ['Success text on a card', '--success', '--surface', 4.5],
  ['Success text on its soft', '--success', '--success-soft', 4.5],
  ['Steel rim against its well', '--hw-rim', '--hw-well', 3],
  ['Steel rim against the floor', '--hw-rim', '--surface-page', 3],
  ['Steel rim against a card', '--hw-rim', '--surface', 3],
  ['Tape label', '--tape-ink', '--tape', 4.5],
  ['Free socket on the plate', '--socket', '--steel-1', 3],
  ['Number on a free socket', '--socket-ink', '--socket', 4.5],
  ['Text on steel', '--steel-7', '--steel-1', 4.5],
  ['U numbers on steel', '--steel-6', '--steel-1', 4.5],
  ['White number on a route jack', '#ffffff', '--route-jack', 4.5],
  ['Proposed dash on steel', '--proposed-on-steel', '--steel-1', 3],
  ['Amber halo on steel', '--halo-on-steel', '--steel-1', 3],
]

// Not in the demo: the dark value of --mixed-networks (a line that carries several
// networks) must show on the dark floor and card. Light keeps Task 2's value, which
// is under 3:1 on the floor (2.6) and the card (2.96): reported, not changed here.
const MIXED: [string, string, string, number][] = [
  [
    'A line of several networks on the floor',
    '--mixed-networks',
    '--surface-page',
    3,
  ],
  ['A line of several networks on a card', '--mixed-networks', '--surface', 3],
]

describe.each(['light', 'dark'] as const)('%s theme contrast', (theme) => {
  const t = themeTokens(theme)
  const val = (v: string) => (v.startsWith('#') ? v : t[v])
  for (const [label, fg, bg, need] of theme === 'dark'
    ? [...CHECKS, ...MIXED]
    : CHECKS)
    it(`${label}: ${fg} on ${bg} (${need})`, () => {
      expect(
        contrast(val(fg), val(bg)),
        `${fg} on ${bg}`,
      ).toBeGreaterThanOrEqual(need)
    })
})
