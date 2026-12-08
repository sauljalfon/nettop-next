import { describe, expect, it } from 'vitest'
import { contrast } from './contrast'
import { themeTokens } from './themeTokens.testutil'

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
  ['Warning text on its soft', '--warn-text', '--warn-soft', 4.5],
  ['Warning text on a card', '--warn-text', '--surface', 4.5],
  ['Warning edge on a card', '--warn-edge', '--surface', 3],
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
  ["Free socket's edge on the plate", '--socket-rim', '--steel-1', 3],
  ['Number on a free socket', '--socket-ink', '--socket', 4.5],
  ['Text on steel', '--steel-7', '--steel-1', 4.5],
  ['U numbers on steel', '--steel-6', '--steel-1', 4.5],
  ['White number on a route jack', '#ffffff', '--route-jack', 4.5],
  ['Proposed dash on steel', '--proposed-on-steel', '--steel-1', 3],
  ['Chosen mark on steel', '--select-on-steel', '--steel-1', 3],
  ['Proposed text on the plan band', '--proposed', '--plan-band', 4.5],
  ['Plan edge on a card', '--plan-edge', '--surface', 3],
  ['Plan edge on the plan band (T2)', '--plan-edge', '--plan-band', 3],
  ['Selected segment against its neighbour (T1)', '--g12', '--surface-sunk', 3],
  ['Selected segment label', '--on-ink', '--g12', 4.5],
  ['Plan button label on the plan band', '--proposed', '--plan-band', 4.5],
  ['Status line text on its row', '--text-muted', '--surface', 4.5],
  ['A conflict count on its row', '--danger', '--surface', 4.5],
  ['Link light inside its ring', '--link-light', '--link-ring', 3],
  ['Fault light on the plate', '--fault-light', '--steel-1', 3],
]

// Not in the demo: --mixed-networks (a line that carries several networks) must show
// at 3:1 on the floor and on a card, in both themes (light #7d8a9e since A2 task 4).
const MIXED: [string, string, string, number][] = [
  [
    'A line of several networks on the floor',
    '--mixed-networks',
    '--surface-page',
    3,
  ],
  ['A line of several networks on a card', '--mixed-networks', '--surface', 3],
]

// D55: light text is at 7:1 or more on the card and on the page.
describe('light text is 7:1 (D55)', () => {
  const t = themeTokens('light')
  for (const bg of ['--surface', '--surface-page'])
    it(`--text on ${bg}`, () => {
      expect(contrast(t['--text'], t[bg])).toBeGreaterThanOrEqual(7)
    })
})

describe.each(['light', 'dark'] as const)('%s theme contrast', (theme) => {
  const t = themeTokens(theme)
  const val = (v: string) => (v.startsWith('#') ? v : t[v])
  for (const [label, fg, bg, need] of [...CHECKS, ...MIXED])
    it(`${label}: ${fg} on ${bg} (${need})`, () => {
      expect(
        contrast(val(fg), val(bg)),
        `${fg} on ${bg}`,
      ).toBeGreaterThanOrEqual(need)
    })
})
