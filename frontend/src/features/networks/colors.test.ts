import { describe, expect, it } from 'vitest'
import { contrast } from '../../shared/contrast'
import { themeTokens } from '../../shared/themeTokens.testutil'
import {
  DEFAULT_COLORS,
  STATE_COLORS,
  checkColor,
  deltaE,
  nextColor,
} from './colors'

const nets = [
  { id: 'A', name: 'Network A', color: '#2f6fdb' },
  { id: 'B', name: 'Network B', color: '#9a4fc7' },
]

describe('C1 default colours', () => {
  it('pins the twelve, in order', () => {
    expect(DEFAULT_COLORS.map((c) => c.hex)).toEqual([
      '#2f6fdb',
      '#00a3a3',
      '#c33e94',
      '#7f5bdd',
      '#017ab0',
      '#a252b9',
      '#163f7d',
      '#cddc39',
      '#ee91ca',
      '#c39def',
      '#373ba7',
      '#7f1c51',
    ])
    expect(DEFAULT_COLORS.map((c) => c.name)).toEqual([
      'Blue',
      'Teal',
      'Magenta',
      'Violet',
      'Cerulean',
      'Orchid',
      'Navy',
      'Chartreuse',
      'Pink',
      'Lilac',
      'Indigo',
      'Wine',
    ])
  })
  it('nextColor is the first default nobody uses', () => {
    expect(nextColor([])).toBe('#2f6fdb')
    expect(nextColor(nets)).toBe('#00a3a3')
    expect(nextColor([{ color: '#2F6FDB' }, { color: '#9a4fc7' }])).toBe(
      '#00a3a3',
    )
  })
  it('wraps by count when all twelve are used', () => {
    const all = DEFAULT_COLORS.map((c) => ({ color: c.hex }))
    expect(nextColor(all)).toBe('#2f6fdb')
    expect(nextColor([...all, { color: '#000000' }])).toBe('#00a3a3')
  })
})

describe('D55 default colours against the states', () => {
  for (const d of DEFAULT_COLORS)
    it(`${d.name} is 10 or more from every state colour`, () => {
      for (const s of STATE_COLORS)
        expect(
          deltaE(d.hex, s.hex),
          `${d.name} ${d.hex} vs ${s.name} (${s.theme}) ${s.hex}`,
        ).toBeGreaterThanOrEqual(10)
    })
  // Navy, Pink and Wine moved (the owner, 2026-12-15) so the picker is quiet on its own presets.
  it('the picker warns about no preset (against the states)', () => {
    for (const d of DEFAULT_COLORS) {
      const c = checkColor(d.hex, undefined, [])
      expect(
        c.valid && c.warnings.filter((w) => w.startsWith('Looks like')),
        d.name,
      ).toEqual([])
    }
  })
  it('every pair of defaults is 8 or more apart', () => {
    for (const [i, a] of DEFAULT_COLORS.entries())
      for (const b of DEFAULT_COLORS.slice(i + 1))
        expect(
          deltaE(a.hex, b.hex),
          `${a.name} vs ${b.name}`,
        ).toBeGreaterThanOrEqual(8)
  })
})

describe('C1 deltaE', () => {
  it('is 0 for the same colour and small for near ones', () => {
    expect(deltaE('#2f6fdb', '#2f6fdb')).toBe(0)
    expect(deltaE('#2f6fdb', '#3a78d8')).toBeLessThan(8)
    expect(deltaE('#2f6fdb', '#c2542d')).toBeGreaterThan(20)
  })
})

describe('C1 STATE_COLORS match theme.css', () => {
  const TOKENS: Record<string, string> = {
    route: '--route',
    warn: '--warn',
    proposed: '--proposed',
    danger: '--danger',
    'fault light': '--fault-light',
    success: '--success',
    unresolved: '--unresolved',
    'free socket': '--socket',
    ink: '--g12',
    'route (on a jack)': '--route-jack',
    'plan edge': '--plan-edge',
    'link light': '--link-light',
  }
  for (const theme of ['light', 'dark'] as const) {
    it(`${theme}: every state colour equals its token`, () => {
      const t = themeTokens(theme)
      for (const [name, token] of Object.entries(TOKENS)) {
        const rows = STATE_COLORS.filter(
          (s) => s.name === name && (s.theme === theme || s.theme === 'both'),
        )
        expect(rows, `${name} in ${theme}`).toHaveLength(1)
        expect(rows[0].hex.toLowerCase()).toBe(t[token].toLowerCase())
      }
    })
  }
  it('a colour equal in both themes appears once as both', () => {
    for (const name of Object.keys(TOKENS)) {
      const rows = STATE_COLORS.filter((s) => s.name === name)
      if (rows.some((r) => r.theme === 'both')) expect(rows).toHaveLength(1)
      else expect(rows.map((r) => r.theme).sort()).toEqual(['dark', 'light'])
    }
  })
})

describe('C1 checkColor', () => {
  it('rejects junk', () => {
    expect(checkColor('#zzz', undefined, nets)).toEqual({ valid: false })
  })
  it('warns about a near network', () => {
    const c = checkColor('#3a78d8', undefined, nets)
    if (!c.valid) throw new Error('invalid')
    expect(c.nearestNetwork?.name).toBe('Network A')
    expect(
      c.warnings.some((w) => w.startsWith('Very close to Network A (ΔE ')),
    ).toBe(true)
    expect(c.warnings.find((w) => w.startsWith('Very close'))).toMatch(
      /\(ΔE \d\.\d, under 8\)\.$/,
    )
  })
  it('does not warn about itself', () => {
    const c = checkColor('#2f6fdb', 'A', nets)
    if (!c.valid) throw new Error('invalid')
    expect(c.warnings.some((w) => w.includes('Very close'))).toBe(false)
    expect(c.nearestNetwork?.name).toBe('Network B')
  })
  it('has no nearestNetwork with no other network', () => {
    const c = checkColor('#2f6fdb', 'A', [nets[0]])
    if (!c.valid) throw new Error('invalid')
    expect(c.nearestNetwork).toBeUndefined()
  })
  it('warns about the route colour', () => {
    const c = checkColor('#16834b', undefined, nets)
    if (!c.valid) throw new Error('invalid')
    const w = c.warnings.find((x) =>
      x.startsWith('Looks like the route colour'),
    )
    expect(w).toMatch(
      /\(as drawn in (light|dark)\) \(ΔE \d+\.\d, under 10\); people may read it as that state\.$/,
    )
  })
  it('warns about unresolved, with no theme part for both', () => {
    const c = checkColor('#a6b4c6', undefined, nets)
    if (!c.valid) throw new Error('invalid')
    const w = c.warnings.find((x) =>
      x.startsWith('Looks like the unresolved colour'),
    )
    expect(w).toMatch(
      /^Looks like the unresolved colour \(ΔE \d+\.\d, under 10\); people may read it as that state\.$/,
    )
  })
  it('gives numbers and contrasts', () => {
    const c = checkColor('#e9c46a', undefined, nets)
    if (!c.valid) throw new Error('invalid')
    expect(c.number).toBe('#1c2b3a')
    expect(c.numberContrast).toBeCloseTo(contrast('#e9c46a', '#1c2b3a'), 5)
    // the worse of the two steel plates, read from theme.css (never a copied hex)
    const plates = (['light', 'dark'] as const).map(
      (t) => themeTokens(t)['--steel-1'],
    )
    expect(plates).toEqual(['#cdd1d6', '#08090b'])
    expect(c.steelContrast).toBeCloseTo(
      Math.min(...plates.map((p) => contrast('#e9c46a', p))),
      5,
    )
    expect(c.warnings.some((w) => w.startsWith('Jack numbers'))).toBe(false)
  })
  it('warns when no number colour reaches 4.5', () => {
    const c = checkColor('#808080', undefined, nets)
    if (!c.valid) throw new Error('invalid')
    expect(c.warnings.find((w) => w.startsWith('Jack numbers'))).toMatch(
      /^Jack numbers will be hard to read on it \(best is (white|ink) at \d\.\d:1, under 4\.5\)\.$/,
    )
  })
  it('accepts upper case', () => {
    expect(checkColor('#2F6FDB', undefined, []).valid).toBe(true)
  })
})
