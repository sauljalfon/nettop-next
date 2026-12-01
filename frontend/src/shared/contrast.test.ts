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

// The light theme's tokens, read from theme.css with var() aliases resolved.
function lightTokens(): Record<string, string> {
  const css = readFileSync(
    join(process.cwd(), 'src/shared/theme.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '')
  const raw: Record<string, string> = {}
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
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

describe('light theme contrast', () => {
  const t = lightTokens()
  const atLeast = (fg: string, bg: string, min: number) =>
    expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(min)

  it('text on the surface and on the page is readable (4.5)', () => {
    for (const fg of ['--text', '--text-muted', '--text-faint'])
      atLeast(fg, '--surface', 4.5)
    for (const fg of ['--text', '--text-muted'])
      atLeast(fg, '--surface-page', 4.5)
  })
  it('a field border is visible (3)', () => {
    atLeast('--border-field', '--surface', 3)
  })
  it('white on the route colour is readable (4.5)', () => {
    expect(contrast('#ffffff', t['--route'])).toBeGreaterThanOrEqual(4.5)
  })
  it('the highlight edge is visible on the surface (3)', () => {
    atLeast('--highlight-edge', '--surface', 3)
  })
  it('warning text on the soft highlight is readable (4.5)', () => {
    atLeast('--warn-text', '--highlight-soft', 4.5)
  })
  it('danger text on the surface is readable (4.5)', () => {
    atLeast('--danger', '--surface', 4.5)
  })
})
