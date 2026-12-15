import { describe, expect, it } from 'vitest'
import { contrast } from './contrast'
import { themeTokens } from './themeTokens.testutil'
import { DEFAULT_COLORS } from '../features/networks/colors'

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
  ['Steel rim against the floor', '--hw-rim', '--surface-page', 3],
  ['Steel rim against a card', '--hw-rim', '--surface', 3],
  ['Tape label', '--tape-ink', '--tape', 4.5],
  ["Free socket's edge on the plate", '--socket-rim', '--steel-1', 3],
  ['Number on a free socket', '--socket-ink', '--socket', 4.5],
  ['Text on steel', '--steel-7', '--steel-1', 4.5],
  ['U numbers on steel', '--steel-6', '--steel-1', 4.5],
  ['White number on a route jack', '#ffffff', '--route-jack', 4.5],
  ['Proposed dash on steel', '--proposed-on-steel', '--steel-1', 3],
  ['Chosen mark on steel', '--select', '--steel-1', 3],
  ['Proposed text on the plan band', '--proposed', '--plan-band', 4.5],
  ['Plan edge on a card', '--plan-edge', '--surface', 3],
  ['Plan edge on the plan band (T2)', '--plan-edge', '--plan-band', 3],
  ['Selected segment label (raised, D66)', '--text', '--surface', 4.5],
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

// D66 (the second look, §4): coloured text at 7:1, the hardware and the one ink
// selection. A '#' value is a fixed colour: #2f6fdb is Network A, the bluest fill
// a chosen jack sits on or beside.
const NET_A = '#2f6fdb'
const SECOND_LOOK: Record<
  'light' | 'dark',
  [string, string, string, number][]
> = {
  light: [
    ['Faint text on a card', '--text-faint', '--surface', 7],
    ['Muted text on a card', '--text-muted', '--surface', 7],
    ['Danger text on a card', '--danger', '--surface', 7],
    ['Route text on a card', '--route-text', '--surface', 7],
    ['Proposed text on a card', '--proposed', '--surface', 7],
    ['Warning text on a card', '--warn-text', '--surface', 7],
    ['A control that is off', '--text-disabled', '--surface', 3],
    ['A strong border', '--border-strong', '--surface', 3],
    ['Number on a free socket', '--socket-ink', '--socket', 7],
    ['Text on steel', '--steel-7', '--steel-1', 7],
    ['A socket on the plate', '--socket', '--steel-1', 3],
    // R6, D40: a free port dot is a ring (its state not told by colour alone), on a block and a muted block.
    ['A free port dot’s ring on a block', '--steel-6', '--steel-3', 3],
    ['A free port dot’s ring on a muted block', '--steel-6', '--steel-2', 3],
    ['The chosen edge beside Network A', '--select', NET_A, 3],
    ['The chosen key beside a socket', '--select-fill', '--socket', 3],
    ['The chosen key beside Network A', '--select-fill', NET_A, 3],
    ['The number on the chosen key', '--select-ink', '--select-fill', 7],
    [
      'A jack that cannot be chosen beside a socket',
      '--jack-off',
      '--socket',
      3,
    ], // Patching's jack states (D66 R1, Task 4).
    [
      'The next To and made-here number',
      '--proposed',
      '--proposed-steel-bg',
      4.5,
    ],
    [
      'The number on a jack that cannot be chosen',
      '--steel-7',
      '--jack-off',
      4.5,
    ],
  ],
  dark: [
    ['Muted text on a card', '--text-muted', '--surface', 7],
    ['Danger text on a card', '--danger', '--surface', 7],
    ['A strong border', '--border-strong', '--surface', 3],
    ['A control that is off', '--text-disabled', '--surface', 3],
    ['Number on a free socket', '--socket-ink', '--socket', 7],
    ['The chosen edge beside Network A', '--select', NET_A, 3],
    ['The number on the chosen key', '--select-ink', '--select-fill', 7],
    ['A free port dot’s ring on a block', '--steel-6', '--steel-3', 3],
    ['A free port dot’s ring on a muted block', '--steel-6', '--steel-2', 3],
    // The report's choice: dark faint text is 5.60, for labels only.
    ['Faint text on a card (labels only)', '--text-faint', '--surface', 5.5], // Patching's jack states (D66 R1, Task 4).
    [
      'The next To and made-here number',
      '--proposed',
      '--proposed-steel-bg',
      4.5,
    ],
    [
      'The number on a jack that cannot be chosen',
      '--steel-7',
      '--jack-off',
      4.5,
    ],
  ],
}

describe.each(['light', 'dark'] as const)(
  '%s theme: the second look (D66)',
  (theme) => {
    const t = themeTokens(theme)
    const val = (v: string) => (v.startsWith('#') ? v : t[v])
    for (const [label, fg, bg, need] of SECOND_LOOK[theme])
      it(`${label}: ${fg} on ${bg} (${need})`, () => {
        expect(
          contrast(val(fg), val(bg)),
          `${fg} on ${bg}`,
        ).toBeGreaterThanOrEqual(need)
      })
  },
)

// D66's identity (the owner's amendment): one accent, A Petrol. The rules the pick
// must pass, in both themes; keyboard focus takes the accent (the owner, 2026-12-14).
const ACCENT: [string, string, string, number][] = [
  ['Accent on a card', '--accent', '--surface', 4.5],
  ['Accent on the page floor', '--accent', '--surface-page', 3],
  ['Text on the accent', '--on-accent', '--accent', 4.5],
  ['Strong accent text on a card', '--accent-strong', '--surface', 7],
  ['Accent icon on the soft accent', '--accent', '--accent-soft', 3],
  ['Focus ring by the steel plate', '--focus-on-steel', '--steel-1', 3],
]

describe.each(['light', 'dark'] as const)(
  '%s theme: the accent (D66)',
  (theme) => {
    const t = themeTokens(theme)
    for (const [label, fg, bg, need] of ACCENT)
      it(`${label}: ${fg} on ${bg} (${need})`, () => {
        expect(contrast(t[fg], t[bg]), `${fg} on ${bg}`).toBeGreaterThanOrEqual(
          need,
        )
      })
    it('keyboard focus is the accent', () => {
      expect(t['--focus']).toBe(t['--accent'])
    })
  },
)

// Task 1 review, finding 6: the chosen jack stands out beside every default network
// colour, in both themes. Round its ink edge lies a 2px ring of the plate (--steel-1),
// so a neighbour meets either the edge or the ring; on the key, a 1px --select-ink line
// lies between the network bar and the key's fill.
describe.each(['light', 'dark'] as const)(
  '%s theme: the chosen jack beside every default network colour',
  (theme) => {
    const t = themeTokens(theme)
    it('the ink edge reads on its plate ring', () => {
      expect(contrast(t['--select'], t['--steel-1'])).toBeGreaterThanOrEqual(3)
    })
    for (const { name, hex } of DEFAULT_COLORS) {
      it(`${name}: the edge or the ring stands apart from the neighbour`, () => {
        expect(
          Math.max(contrast(t['--select'], hex), contrast(t['--steel-1'], hex)),
        ).toBeGreaterThanOrEqual(3)
      })
      it(`${name}: the bar stands apart from the key (its ink line or the fill)`, () => {
        expect(
          Math.max(
            contrast(t['--select-ink'], hex),
            contrast(t['--select-fill'], hex),
          ),
        ).toBeGreaterThanOrEqual(3)
      })
    }
  },
)
