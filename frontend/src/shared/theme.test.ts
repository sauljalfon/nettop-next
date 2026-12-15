import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Visual-pass rule test (D33): colours, fonts and sizes live in theme.css only.
// Each task of the visual pass converts CSS files and removes them from this list;
// the list can only shrink, and the item is done when it is empty.
const ALLOWLIST: string[] = []

const SRC = join(process.cwd(), 'src')
const THEME = 'src/shared/theme.css'

// The light token sheet (A2 task 2; D55 daylight values), plus fonts, type scale, radii and control heights.
const TOKENS: Record<string, string> = {
  '--g1': '#f0f1f2',
  '--g2': '#ecedef',
  '--g3': '#e9eaec',
  '--g4': '#e1e3e6',
  '--g5': '#d5d8db',
  '--g6': '#c3c7cc',
  '--g7': '#868b93',
  '--g8': '#7b8087',
  '--g9': '#6b7077',
  '--g10': '#51565d',
  '--g11': '#3d4147',
  '--g12': '#17191c',
  '--surface': '#fafafa',
  '--surface-selected': '#dfe3e9',
  '--surface-dim': '#ebecee',
  '--ink-hover': '#2a2e33',
  '--ink-pressed': '#0b0c0d',
  '--steel-0': '#9aa0a7',
  '--steel-1': '#cdd1d6',
  '--steel-2': '#dadde1',
  '--steel-3': '#b9bdc3',
  '--steel-4': '#a7acb3',
  '--steel-5': '#8e949c',
  '--steel-6': '#464b52',
  '--steel-7': '#33373c',
  '--steel-8': '#25282c',
  '--steel-hi': '#fafafa',
  '--hw-rim': '#6a6f76',
  '--tape': '#fafafa',
  '--tape-ink': '#17191c',
  '--socket': '#353a41',
  '--socket-ink': '#fafafa',
  '--route': '#16834a',
  '--route-text': '#0e6338',
  '--route-soft': '#dcefe3',
  '--route-jack': '#1e8750',
  '--link-light': '#4bf09a',
  '--link-ring': '#17191c',
  '--socket-rim': '#23272c',
  '--fault-light': '#b8312a',
  '--warn': '#b8430c',
  '--warn-edge': '#b8430c',
  '--warn-soft': '#f8e1d4',
  '--warn-text': '#8f3209',
  '--select': '#17191c',
  '--select-fill': '#fafafa',
  '--select-ink': '#17191c',
  '--jack-off': '#b4b9bf',
  '--danger': '#9d2620',
  '--danger-solid': '#9d2620',
  '--danger-hover': '#a22b25',
  '--danger-soft': '#f3dcda',
  '--proposed': '#7a4900',
  '--proposed-soft': '#f9efd8',
  '--on-proposed': '#ffffff',
  '--proposed-on-steel': '#7a4900',
  '--proposed-steel-bg': '#f5e7cc',
  '--plan-band': '#f5e7cc',
  '--plan-edge': '#b07200',
  '--success': '#0e6338',
  '--success-soft': '#e3f2e8',
  '--unresolved': '#9bacc0',
  '--focus-ring': 'var(--accent)',
  '--focus-on-steel': 'var(--accent)',
  '--accent': '#0a4f66',
  '--accent-strong': '#073a4b',
  '--accent-soft': '#dbecf2',
  '--on-accent': '#ffffff',
  '--on-fill': '#ffffff',
  '--mixed-networks': '#788498',
  '--shadow-1': '0 1px 2px #17191c14',
  '--shadow-2': '0 4px 12px -2px #17191c29',
  '--shadow-3': '0 16px 40px -12px #17191c47',
  '--scrim': '#17191c66',
  '--dots': 'var(--g6)',
  '--surface-page': 'var(--g3)',
  '--surface-sunk': 'var(--g1)',
  '--surface-hover': 'var(--g2)',
  '--surface-pressed': 'var(--g4)',
  '--border-subtle': 'var(--g4)',
  '--border': 'var(--g6)',
  '--border-strong': 'var(--g7)',
  '--border-field': 'var(--g9)',
  '--border-faint': 'var(--g4)',
  '--line-dim': 'var(--g6)',
  '--text': 'var(--g12)',
  '--text-muted': 'var(--g11)',
  '--text-faint': 'var(--g10)',
  '--text-disabled': 'var(--g8)',
  '--on-ink': 'var(--surface)',
  '--focus': 'var(--focus-ring)',
  '--sans':
    '"Saira Semi Condensed", "IBM Plex Sans Hebrew", "Segoe UI", Arial, sans-serif',
  '--mono': '"IBM Plex Mono", Consolas, ui-monospace, monospace',
  '--t-xs': '12px',
  '--t-sm': '13px',
  '--t-md': '14px',
  '--t-lg': '16px',
  '--t-xl': '20px',
  '--t-h': '15px',
  '--t-jack': '11px',
  '--t-jack-fit': 'clamp(11px, calc(var(--j) * 0.32), 16px)',
  '--type-page': '700 24px/30px var(--sans)',
  '--type-card': '600 16px/22px var(--sans)',
  '--type-section': '600 15px/20px var(--sans)',
  '--type-body': '400 14px/20px var(--sans)',
  '--type-dense': '400 13px/18px var(--sans)',
  '--type-label': '500 12px/16px var(--sans)',
  '--type-small': '400 12px/16px var(--sans)',
  '--type-code': '400 13px/18px var(--mono)',
  '--type-code-sm': '400 12px/16px var(--mono)',
  '--type-tape': '500 12px/16px var(--sans)',
  '--type-unit': '400 12px/16px var(--mono)',
  '--type-hw': '500 11px/14px var(--sans)',
  '--ls-body': '0.01em',
  '--ls-dense': '0.015em',
  '--ls-label': '0.025em',
  '--ls-tape': '0.02em',
  '--ls-hw': '0.03em',
  '--ls-meta': '0.06em',
  '--s-1': '2px',
  '--s-2': '4px',
  '--s-3': '8px',
  '--s-4': '12px',
  '--s-5': '16px',
  '--s-6': '24px',
  '--s-7': '32px',
  '--r-hw': '2px',
  '--r-sm': '4px',
  '--r-md': '6px',
  '--r-lg': '8px',
  '--r-xl': '12px',
  '--r-pill': '999px',
  '--h-control': '32px',
  '--h-control-lg': '36px',
  '--h-control-sm': '28px',
  '--h-control-xs': '24px',
  '--h-input': '34px',
  '--rack-w': '300px',
  '--rack-unit-min': '32px',
  '--rack-unit-max': '40px',
  '--rack-plate-dot': '5px',
  '--rack-plate-dot-sm': '4px',
  '--rack-w-only': '400px',
  '--card-w': '220px',
  '--card-w-max': '320px',
  '--rack-card-h': '300px',
  '--rack-place-min': '200px',
  '--card-name-h': '44px',
  '--row-s': '24px',
  '--row': '32px',
  '--row-l': '40px',
  '--row-xl': '48px',
  '--bar-h': '56px',
  '--strip-h': '44px',
  '--foot-h': '64px',
  '--form-w': '720px',
  '--review-side': '360px',
  '--chg-rest-min': '60px',
  '--note-h': '84px',
  '--select-w': '3px',
  '--net-bar': '4px',
  '--tree-card-h': '36px',
  '--tree-key-w': '300px',
  '--sep-h': '20px',
  '--proposed-edge': '3px',
}

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return cssFiles(p)
    return name.endsWith('.css') ? [p] : []
  })
}

// Blank out comments but keep line numbers.
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
}

// Lines inside `/* fixed-colors: paper output */ … /* end fixed-colors */`.
function exemptLines(text: string): Set<number> {
  const exempt = new Set<number>()
  let inside = false
  text.split('\n').forEach((line, i) => {
    if (line.includes('/* end fixed-colors */')) inside = false
    if (inside) exempt.add(i)
    if (line.includes('/* fixed-colors: paper output */')) inside = true
  })
  return exempt
}

type Violation = { line: number; rule: string }

const COLOR =
  /(^|[^\w&-])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![\w-])|\b(?:rgba?|hsla?)\(/
const FONT_SIZE = /font-size\s*:\s*([\d.]+)(px|rem|em)\b/g

function check(
  text: string,
  rules: { colors: boolean; sizes: boolean; caps: boolean },
): Violation[] {
  const exempt = exemptLines(text)
  const out: Violation[] = []
  stripComments(text)
    .split('\n')
    .forEach((line, i) => {
      if (exempt.has(i)) return
      if (rules.colors && COLOR.test(line)) {
        out.push({
          line: i + 1,
          rule: 'colour outside theme.css (use a var(--…) token)',
        })
      }
      if (rules.sizes) {
        for (const m of line.matchAll(FONT_SIZE)) {
          const px = Number(m[1]) * (m[2] === 'px' ? 1 : 16)
          if (px < 11)
            out.push({
              line: i + 1,
              rule: `font-size ${m[1]}${m[2]} is below 11px`,
            })
        }
      }
      if (rules.caps && /text-transform\s*:\s*uppercase/.test(line)) {
        out.push({ line: i + 1, rule: 'text-transform: uppercase' })
      }
    })
  return out
}

const all = cssFiles(SRC).map((p) => ({
  rel: relative(process.cwd(), p).split('\\').join('/'),
  path: p,
}))

describe('theme.css', () => {
  const themePath = join(process.cwd(), THEME)

  it('exists', () => {
    expect(existsSync(themePath), `${THEME} is missing`).toBe(true)
  })

  it('has no size or case violations', () => {
    if (!existsSync(themePath)) return expect.fail(`${THEME} is missing`)
    const v = check(readFileSync(themePath, 'utf8'), {
      colors: false,
      sizes: true,
      caps: true,
    })
    expect(v.map((x) => `${THEME}:${x.line} ${x.rule}`)).toEqual([])
  })

  it('defines every token with the plan value', () => {
    if (!existsSync(themePath)) return expect.fail(`${THEME} is missing`)
    const css = stripComments(readFileSync(themePath, 'utf8'))
    const found: Record<string, string> = {}
    // The light values live in the light block, the aliases and the rest in theirs.
    for (const body of [
      blockBody(css, LIGHT),
      blockBody(css, ALIASES),
      blockBody(css, ':root'),
    ])
      for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
        found[m[1]] = m[2]
          .trim()
          .replace(/'/g, '"')
          .replace(/\s+/g, ' ')
          .toLowerCase()
      }
    for (const [name, value] of Object.entries(TOKENS)) {
      expect(found[name], `${name} in ${THEME}`).toBe(
        value.replace(/\s+/g, ' ').toLowerCase(),
      )
    }
  })
})

// The light block, the dark block and the alias block (A2 task 3, research 4.6).
const LIGHT = ":root, [data-theme='light']"
const DARK = "[data-theme='dark']"
const ALIASES = ':root, [data-theme]'
const norm = (x: string) => x.replace(/\s+/g, '').replace(/"/g, "'")
// Every block with this selector, in order (the identity block repeats the theme selectors).
function blockBody(css: string, selector: string): string {
  const bodies = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)]
    .filter((m) => norm(m[1]) === norm(selector))
    .map((m) => m[2])
  if (bodies.length === 0) throw new Error(`no block for ${selector}`)
  return bodies.join('\n')
}
function declared(body: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
    out.set(m[1], m[2].trim())
  return out
}

describe('the dark theme (A2 task 3)', () => {
  const css = stripComments(readFileSync(join(SRC, 'shared/theme.css'), 'utf8'))
  const light = declared(blockBody(css, LIGHT))
  const dark = declared(blockBody(css, DARK))
  const aliases = declared(blockBody(css, ALIASES))

  it('every colour token of the light block is defined again in the dark block', () => {
    const missing = [...light.keys()].filter((k) => !dark.has(k))
    expect(missing).toEqual([])
    const extra = [...dark.keys()].filter((k) => !light.has(k))
    expect(extra).toEqual([])
  })

  it('the aliases are declared on :root and every themed element, in neither theme block', () => {
    expect(
      [...aliases.keys()].filter((k) => light.has(k) || dark.has(k)),
    ).toEqual([])
    for (const k of [
      '--surface-page',
      '--surface-sunk',
      '--border',
      '--text',
      '--text-muted',
      '--on-ink',
      '--focus',
      '--dots',
    ])
      expect(aliases.has(k), k).toBe(true)
    for (const [k, v] of aliases) expect(v, k).toMatch(/^var\(--[\w-]+\)$/)
  })

  it('color-scheme follows the theme', () => {
    expect(blockBody(css, LIGHT)).toMatch(/color-scheme:\s*light;/)
    expect(blockBody(css, DARK)).toMatch(/color-scheme:\s*dark;/)
  })

  it('takes the graphite values of direction C', () => {
    const want: Record<string, string> = {
      '--g1': '#20242a',
      '--g3': '#0f1114',
      '--g12': '#dce3e8',
      '--surface': '#181b1f',
      '--steel-1': '#08090b',
      '--tape': '#121417',
      '--route': '#3ddc84',
      '--route-jack': '#1e8750',
      '--danger': '#ff857c',
      '--warn': '#ff8a3d',
      '--warn-text': '#ffa968',
      '--proposed': '#f0b429',
      '--plan-band': '#352a10',
      '--success': '#3ddc84',
      '--select': '#ffffff',
      '--select-fill': '#dce3e8',
      '--select-ink': '#0f1114',
      '--jack-off': '#14171a',
      '--g6': '#373d45',
      '--g7': '#606872',
      '--g8': '#6b737c',
      '--g10': '#8a949d',
      '--g11': '#a3aeb8',
      '--socket': '#2c3239',
      '--socket-ink': '#dce3e8',
      '--link-light': '#3ddc84',
      '--link-ring': '#08090b',
      '--fault-light': '#ff5a4f',
      '--focus-ring': 'var(--accent)',
      '--focus-on-steel': 'var(--accent)',
      '--accent': '#6cc9e0',
      '--accent-strong': '#a0dfee',
      '--accent-soft': '#11323d',
      '--on-accent': '#04262f',
      '--surface-dim': '#14171a',
    }
    for (const [k, v] of Object.entries(want)) expect(dark.get(k), k).toBe(v)
  })

  it('the steel frame: plates, cabinets and mini racks take the rim; faces, racks and plates have depth, no well (D66)', () => {
    const feature = (f: string) =>
      stripComments(readFileSync(join(SRC, 'features', f), 'utf8'))
    const all = [
      'physical/physical.css',
      'paths/pathBar.css',
      'planning/addbox.css',
    ]
      .map(feature)
      .join('\n')
    const bodiesOf = (sel: string) =>
      [
        ...all.matchAll(
          new RegExp(
            `(?:^|[}\\s])${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`,
            'g',
          ),
        ),
      ]
        .map((m) => m[1])
        .join('\n')
    for (const sel of ['.faceplate', '.rack-cabinet', '.mini-rack', '.pn'])
      expect(bodiesOf(sel), sel).toContain('var(--hw-rim)')
    // A face and a rack lift off the page; a path plate a little.
    for (const sel of ['.faceplate', '.rack-cabinet'])
      expect(bodiesOf(sel), sel).toContain('var(--shadow-2)')
    expect(bodiesOf('.pn'), '.pn').toContain('var(--shadow-1)')
    // The well is gone: a face sits on a panel.
    expect(bodiesOf('.face-card'), '.face-card').toContain('var(--shadow-1)')
    expect(
      scriptAndStyleFiles()
        .filter((f) => !f.rel.endsWith('shared/theme.test.ts'))
        .filter((f) => /--hw-well(?![\w-])/.test(f.text))
        .map((f) => f.rel),
    ).toEqual([])
  })
})

// D66 R10: chosen is ink (--select), keyboard focus is blue, green is the route.
describe('selection, focus and route are three things (D66)', () => {
  const rules = (rel: string) =>
    [
      ...stripComments(readFileSync(join(process.cwd(), rel), 'utf8')).matchAll(
        /([^{};]+)\{([^{}]*)\}/g,
      ),
    ].map((m) => ({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] }))
  const featureCss = all.filter((f) => f.rel !== THEME).map((f) => f.rel)

  it('--select-on-steel is retired everywhere', () => {
    expect(
      scriptAndStyleFiles()
        .filter((f) => !f.rel.endsWith('shared/theme.test.ts'))
        .filter((f) => /--select-on-steel(?![\w-])/.test(f.text))
        .map((f) => f.rel),
    ).toEqual([])
  })

  it('the blue focus tokens draw only focus (and two marks later tasks own)', () => {
    // Task 4 redraws the far-end ring; the mini racks' textures are not a mark.
    // Task 2 fix round 1: nothing but focus may use them (the accent never reaches hardware).
    const LATER: string[] = []
    const found = featureCss.flatMap((rel) =>
      rules(rel)
        .filter((r) => /var\(--focus(?:-ring|-on-steel)?\)/.test(r.body))
        .filter((r) => !/:focus/.test(r.sel) && !LATER.includes(r.sel))
        .map((r) => `${rel}: ${r.sel}`),
    )
    expect(found).toEqual([])
  })

  it('a chosen thing is marked with --select, never the route or the focus blue', () => {
    const CHOSEN: [string, string][] = [
      [
        'src/features/physical/physical.css',
        ".rack-block[data-selected='true']",
      ],
      ['src/features/physical/physical.css', ".room-rack[aria-current='page']"],
      [
        'src/features/physical/physical.css',
        ".connects-line[aria-pressed='true']",
      ],
      ['src/features/map/map.css', '.hcard[data-selected]'],
      ['src/features/map/map.css', '.hframe-agg[data-selected]'],
      [
        'src/features/physical/physical.css',
        '.faceplate .face-cell.jack.is-selected',
      ],
      ['src/features/planning/addbox.css', '.library-item.picked'],
      ['src/features/map/map.css', ".tree-list-row[aria-selected='true']"],
      ['src/features/map/map.css', '.hd-switch.selected > button'],
      [
        'src/features/inventory/inventory.css',
        '.inv-scroll tr.selected td.inv-check',
      ],
      [
        'src/features/inventory/inventory.css',
        ".inv-menu button[aria-current='page']",
      ],
      ['src/features/paths/pathBar.css', '.pn.here'],
      ['src/features/paths/pathBar.css', '.pn-jacks .pj.sel'],
      ['src/features/patching/patching.css', '.face-cell.tone-preview'],
    ]
    for (const [rel, sel] of CHOSEN) {
      const body = rules(rel)
        .filter((r) => r.sel === sel)
        .map((r) => r.body)
        .join('\n')
      expect(body, `${rel}: ${sel}`).toMatch(/var\(--select\)/)
      expect(body, `${rel}: ${sel}`).not.toMatch(
        /var\(--(?:route|focus|focus-ring|focus-on-steel)\)/,
      )
    }
  })

  // Task 1 review, finding 1: a chosen thing drawn with an outline keeps the focus ring visible.
  it('every chosen outline has a focus counterpart', () => {
    const missing: string[] = []
    for (const rel of featureCss) {
      const rs = rules(rel)
      const sels = new Set(
        rs.flatMap((r) => r.sel.split(',').map((x) => x.trim())),
      )
      for (const r of rs)
        if (/outline\s*:[^;]*var\(--select\)/.test(r.body))
          for (const sel of r.sel.split(',').map((x) => x.trim()))
            if (
              !/:focus|:not\(:focus-visible\)/.test(sel) &&
              !sels.has(`${sel}:focus-visible`)
            )
              missing.push(`${rel}: ${sel}`)
    }
    expect(missing).toEqual([])
  })

  // Task 1 review, findings 2, 3, 6 and FD-05.
  it('a chosen tree card keeps its proposed dashes and route border', () => {
    const map = rules('src/features/map/map.css')
    const chosen = map.find((r) => r.sel === '.hcard[data-selected]')!
    expect(chosen.body).not.toMatch(/(^|[;\s])border\s*:/)
    const reset = map.find((r) =>
      r.sel.startsWith('.hcard[data-selected][data-lit]'),
    )!
    expect(reset.sel).toContain(':not(.proposed)')
    expect(reset.sel).toContain(':not(.on-route)')
  })
  it('the chosen key keeps a state hatch, its arrow and its plate ring', () => {
    const phys = rules('src/features/physical/physical.css')
    const key = phys.find(
      (r) => r.sel === '.faceplate .face-cell.jack.is-selected',
    )!
    expect(key.body).not.toMatch(/(^|[;\s])background\s*:/)
    expect(key.body).toMatch(/background-color:\s*var\(--select-fill\)/)
    expect(key.body).toMatch(/0 0 0 2px var\(--steel-1\)/)
    expect(key.body).toMatch(/var\(--select-ink\)/)
    const arrow = phys.find(
      (r) => r.sel === '.face-cell.is-selected .uplink-arrow',
    )!
    expect(arrow.body).toMatch(/color:\s*var\(--select-ink\)/)
  })

  it('a chosen segment is raised, not an ink pill', () => {
    const seg = rules(THEME).find((r) =>
      r.sel.includes(".seg button[aria-pressed='true']"),
    )!
    expect(seg.body).toMatch(/background:\s*var\(--surface\)/)
    expect(seg.body).toMatch(/color:\s*var\(--text\)/)
    expect(seg.body).toMatch(/var\(--shadow-1\)/)
    expect(seg.body).not.toMatch(/var\(--g12\)/)
    // The header's switches are .seg (Task 14); the view switch adds only Identity A's accent.
    const header = rules('src/app/styles.css').filter(
      (r) =>
        /(view|context)-switch/.test(r.sel) &&
        /\.active|aria-pressed/.test(r.sel),
    )
    expect(header.map((r) => r.sel)).toEqual([
      ".view-switch button[aria-pressed='true']",
      ".view-switch button[aria-pressed='true'] svg",
    ])
    // Identity A (the demo's .seg.views): the chosen view is raised and underlined in the accent.
    expect(header[0].body).toMatch(
      /var\(--shadow-1\),\s*0 0 0 1px var\(--border\),\s*inset 0 -2px 0 var\(--accent\)/,
    )
    expect(header[0].body).not.toMatch(/var\(--g12\)/)
    expect(header[1].body).toMatch(/color:\s*var\(--accent\)/)
  })
})

// D66, 4c Task 15: the sweep for leftovers, and the pages without a demo (Trace, Device
// models, Manage networks, History) take the same pieces.
describe('the sweep: no old selection or pill is left (D66, 4c Task 15)', () => {
  const rules = (rel: string) =>
    [
      ...stripComments(readFileSync(join(process.cwd(), rel), 'utf8')).matchAll(
        /([^{};]+)\{([^{}]*)\}/g,
      ),
    ].map((m) => ({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] }))
  const featureCss = all.filter((f) => f.rel !== THEME).map((f) => f.rel)
  const bodyOf = (rel: string, sel: string) =>
    rules(rel)
      .filter((r) => r.sel === sel)
      .map((r) => r.body)
      .join('\n')

  it('no feature CSS draws with the focus blue outside a :focus rule, or names the well or --select-on-steel', () => {
    const found = featureCss.flatMap((rel) =>
      rules(rel)
        .filter((r) => /var\(--focus-(?:ring|on-steel)\)/.test(r.body))
        .filter((r) => !/:focus/.test(r.sel))
        .map((r) => `${rel}: ${r.sel}`),
    )
    expect(found).toEqual([])
    expect(
      featureCss.filter((rel) =>
        /--(?:hw-well|select-on-steel)(?![\w-])/.test(
          readFileSync(join(process.cwd(), rel), 'utf8'),
        ),
      ),
    ).toEqual([])
  })

  it('an ink fill is the one action: no feature rule fills with --g12 but a tooltip or a badge', () => {
    // Not a choice and not a pill: a dark tooltip, and the pair count's badge on a jack.
    const ALLOWED = [
      'src/features/physical/physical.css: .site-tooltip',
      'src/features/patching/patching.css: .face-cell .pair-badge',
    ]
    const found = featureCss.flatMap((rel) =>
      rules(rel)
        // Any background value that paints --g12 or --text, wherever the word sits in it.
        .filter((r) =>
          /(?:^|[;\s])background(?:-color)?\s*:[^;]*var\(--(?:g12|text)\)/.test(
            r.body,
          ),
        )
        .map((r) => `${rel}: ${r.sel}`),
    )
    expect(found.filter((x) => !ALLOWED.includes(x))).toEqual([])
    // Every exception is still a live rule that fills with ink: once its task redraws
    // it (Task 8 for the strip counts), this fails and the entry must go.
    expect(ALLOWED.filter((a) => !found.includes(a))).toEqual([])
  })

  it('a chosen row on Trace, Device models, Find and Explore is the ink mark (A)', () => {
    const CHOSEN: [string, string][] = [
      [
        'src/features/trace/trace.css',
        ".trace-page .dlist > button[aria-pressed='true']",
      ],
      ['src/features/models/models.css', ".model-item[aria-current='true']"],
      ['src/features/find/find.css', ".find-option[aria-selected='true']"],
      ['src/app/styles.css', '.tree-equipment.active'],
    ]
    for (const [rel, sel] of CHOSEN) {
      const body = bodyOf(rel, sel)
      expect(body, `${rel}: ${sel}`).toMatch(
        /background:\s*var\(--surface-selected\)/,
      )
      expect(body, `${rel}: ${sel}`).toMatch(
        /box-shadow:\s*inset var\(--select-w\) 0 0 var\(--select\)/,
      )
      expect(body, `${rel}: ${sel}`).not.toMatch(
        /var\(--(?:route|route-soft|g12|focus|focus-ring)\)/,
      )
      expect(body, `${rel}: ${sel}`).not.toMatch(/inset[^;]*var\(--text\)/)
    }
    // The route the page is on (All routes) is chosen too: ink, not green.
    expect(
      bodyOf(
        'src/features/trace/trace.css',
        ".tp-pic-route[aria-current='true'] .lbl b",
      ),
    ).not.toMatch(/var\(--route/)
  })

  it("Trace's Picture only, when on, is a raised segment (B), not an ink pill", () => {
    const body = bodyOf(
      'src/features/trace/trace.css',
      ".tp-zoom button[aria-pressed='true']",
    )
    expect(body).toMatch(/background:\s*var\(--surface\)/)
    expect(body).toMatch(/color:\s*var\(--text\)/)
    expect(body).toMatch(/font-weight:\s*600/)
    expect(body).toMatch(/var\(--shadow-1\)/)
    expect(body).not.toMatch(/var\(--(?:g12|on-ink)\)/)
    expect(bodyOf('src/features/trace/trace.css', '.tp-zoom')).toMatch(
      /background:\s*var\(--surface-sunk\)/,
    )
  })

  it("defect 10: under a place frame the rack's name has its own line above the first plate", () => {
    const rack = bodyOf(
      'src/features/trace/trace.css',
      '.trace-line .pcell .rack',
    )
    expect(rack).toMatch(/font:\s*var\(--type-small\)/)
    expect(rack).toMatch(/color:\s*var\(--text-muted\)/)
    expect(rack).toMatch(/margin:\s*0 0 4px 2px/)
    expect(rack).toMatch(/white-space:\s*nowrap/)
    // The row holds the line (16px) and its margin (4px): the plate starts below it.
    expect(
      bodyOf('src/features/trace/trace.css', '.trace-line .pcell'),
    ).toMatch(/grid-template-rows:\s*20px var\(--plate\)/)
    // Cut at 300 px, whole in the tooltip.
    expect(
      bodyOf('src/features/trace/trace.css', '.trace-line .pcell'),
    ).toMatch(/--rack-cut:\s*300px/)
    expect(
      bodyOf(
        'src/features/trace/trace.css',
        '.trace-line .pcell .rack .place-path',
      ),
    ).toMatch(/max-width:\s*var\(--rack-cut\)/)
  })

  it('the model preview is a face on a panel, not in a well (D)', () => {
    const look = bodyOf('src/features/models/models.css', '.model-look')
    expect(look).not.toMatch(/var\(--surface-sunk\)/)
  })

  it('rows are --row high: the model list, Manage networks and History', () => {
    for (const [rel, sel] of [
      ['src/features/models/models.css', '.model-item'],
      ['src/features/networks/networks.css', '.network-table td'],
      ['src/features/details/details.css', '.history-list li'],
    ] as const)
      expect(bodyOf(rel, sel), `${rel}: ${sel}`).toMatch(
        /(?:min-)?height:\s*var\(--row\)/,
      )
    // History is a list of rows, not a stack of cards.
    expect(
      bodyOf('src/features/details/details.css', '.history-list li'),
    ).not.toMatch(/border-radius/)
  })

  it('no opacity dims text on the walk sheet: the separator takes --text-faint', () => {
    const sep = bodyOf('src/features/paths/paths.css', '.walk-sep')
    expect(sep).not.toMatch(/opacity/)
    expect(sep).toMatch(/color:\s*var\(--text-faint\)/)
  })
})

// D66's identity (call 7): the accent is chrome in a few named places, never data or a state.
describe('the accent stays in its places (D66)', () => {
  const ALLOWED = [
    'src/shared/theme.css: .meter > i',
    "src/shared/theme.css: input[type='checkbox'], input[type='radio']",
    'src/shared/theme.css: .page-head .crumb-link',
    'src/shared/theme.css: .page-head .crumb-link:hover',
    'src/app/styles.css: .brand-mark',
    'src/app/styles.css: .tool-rail .active',
    'src/app/styles.css: .tool-rail .active svg',
    "src/app/styles.css: .view-switch button[aria-pressed='true']",
    "src/app/styles.css: .view-switch button[aria-pressed='true'] svg",
    'src/app/styles.css: .text-button',
    'src/app/styles.css: .text-button:hover',
    'src/features/inspector/inspector.css: .meter-bar span',
    'src/features/inspector/inspector.css: .location-link',
    'src/features/inspector/inspector.css: .location-link:hover',
    'src/features/physical/physical.css: .link-button',
    'src/features/physical/physical.css: .link-button:hover',
  ]
  it('only the allowed rules use --accent*', () => {
    const found = all.flatMap((f) =>
      [
        ...stripComments(readFileSync(f.path, 'utf8')).matchAll(
          /([^{};]+)\{([^{}]*)\}/g,
        ),
      ]
        .map((m) => ({ sel: m[1].trim().replace(/\s+/g, ' '), body: m[2] }))
        // The theme blocks define tokens (focus takes the accent); they draw nothing.
        .filter((r) => !/^(?::root|\[data-theme)/.test(r.sel))
        .filter((r) => /var\(--(?:on-)?accent(?:-[\w-]+)?\)/.test(r.body))
        .map((r) => `${f.rel}: ${r.sel}`),
    )
    expect(found.filter((x) => !ALLOWED.includes(x))).toEqual([])
  })
  it('every tick takes the accent: no other accent-color', () => {
    const found = all.flatMap((f) =>
      [
        ...stripComments(readFileSync(f.path, 'utf8')).matchAll(
          /accent-color\s*:\s*([^;}]+)/g,
        ),
      ]
        .map((m) => m[1].trim())
        .filter((v) => v !== 'var(--accent)')
        .map((v) => `${f.rel}: ${v}`),
    )
    expect(found).toEqual([])
  })
  it('no script or spec writes an accent hex', () => {
    const hexes = /#(?:0a4f66|073a4b|dbecf2|6cc9e0|a0dfee|11323d|04262f)\b/i
    expect(
      scriptAndStyleFiles()
        .filter((f) => !/shared\/(theme\.css|theme\.test\.ts)$/.test(f.rel))
        .filter((f) => hexes.test(f.text))
        .map((f) => f.rel),
    ).toEqual([])
  })
})

describe('the light theme is daylight (D55)', () => {
  const css = stripComments(readFileSync(join(SRC, 'shared/theme.css'), 'utf8'))
  const light = declared(blockBody(css, LIGHT))
  const lum = (hex: string) => {
    const h = hex.replace('#', '')
    return [0, 2, 4]
      .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
  }
  it('has no pure white except as text on a fill', () => {
    const white = [...light]
      .filter(([, v]) => /^#(?:ffffff|fff)$/i.test(v))
      .map(([k]) => k)
      .filter((k) => !['--on-fill', '--on-proposed', '--on-accent'].includes(k))
    expect(white).toEqual([])
  })
  it('never draws a black panel: plates and wells are lighter than --g9', () => {
    for (const k of ['--steel-1', '--steel-2'])
      expect(lum(light.get(k)!), k).toBeGreaterThan(lum(light.get('--g9')!))
  })
  it('has the amber split: the old amber names are gone, the new ones exist', () => {
    const dark = declared(blockBody(css, DARK))
    for (const k of [
      '--warn',
      '--warn-edge',
      '--warn-soft',
      '--select',
      '--link-light',
      '--fault-light',
      '--link-ring',
      '--socket-rim',
      '--focus-ring',
    ]) {
      expect(light.has(k), `${k} in light`).toBe(true)
      expect(dark.has(k), `${k} in dark`).toBe(true)
    }
  })
  it('no stylesheet, script or spec mentions --highlight or --halo-on-steel', () => {
    const re = /--(?:highlight(?:-edge|-soft)?|halo-on-steel)(?![\w-])/
    const found = scriptAndStyleFiles()
      .filter((f) => !f.rel.endsWith('shared/theme.test.ts'))
      .filter((f) => re.test(f.text))
      .map((f) => f.rel)
    expect(found).toEqual([])
  })
})

describe('CSS rules (D33)', () => {
  it('lists only CSS files that exist', () => {
    const rels = new Set(all.map((f) => f.rel))
    for (const a of ALLOWLIST)
      expect(rels.has(a), `${a} is allowlisted but missing`).toBe(true)
  })

  for (const f of all.filter((f) => f.rel !== THEME)) {
    const allowed = ALLOWLIST.includes(f.rel)
    it(`${f.rel}${allowed ? ' (allowlisted)' : ''}`, () => {
      const v = check(readFileSync(f.path, 'utf8'), {
        colors: true,
        sizes: true,
        caps: true,
      })
      if (allowed) {
        expect(
          v.length,
          `${f.rel} already passes all rules: remove it from the allowlist`,
        ).toBeGreaterThan(0)
      } else {
        expect(v.map((x) => `${f.rel}:${x.line} ${x.rule}`)).toEqual([])
      }
    })
  }
})

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) return sourceFiles(p)
    return /\.(css|tsx)$/.test(name) ? [p] : []
  })
}
const sources = sourceFiles(SRC).map((p) => ({
  rel: relative(process.cwd(), p).split('\\').join('/'),
  text: readFileSync(p, 'utf8'),
}))

function scriptAndStyleFiles() {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) return walk(p)
      return /\.(css|tsx?)$/.test(name) ? [p] : []
    })
  return walk(SRC).map((p) => ({
    rel: relative(process.cwd(), p).split('\\').join('/'),
    text: readFileSync(p, 'utf8'),
  }))
}

describe('legacy names are gone (D33)', () => {
  it('no file uses --purple, --line, --muted or --green, and none defines them', () => {
    const ALIAS = /--(?:purple|line|muted|green)(?![\w-])/
    const found = sources.flatMap((f) =>
      f.text
        .split('\n')
        .map((line, i) => (ALIAS.test(line) ? `${f.rel}:${i + 1}` : ''))
        .filter(Boolean),
    )
    expect(found).toEqual([])
  })

  it('no TSX class is `button` or `outline-button`, and no CSS defines them', () => {
    const LEGACY = new Set(['button', 'outline-button'])
    const tsx = sources
      .filter((f) => f.rel.endsWith('.tsx'))
      .flatMap((f) => {
        const hits: string[] = []
        for (const m of f.text.matchAll(
          /className=(?:"([^"]*)"|\{([^}]*)\})/g,
        )) {
          const literals =
            m[1] !== undefined
              ? [m[1]]
              : [...m[2].matchAll(/(["'`])((?:(?!\1).)*)\1/g)].map((x) => x[2])
          for (const text of literals)
            for (const word of text.split(/\s+/))
              if (LEGACY.has(word)) hits.push(`${f.rel}: ${m[0].slice(0, 60)}`)
        }
        return hits
      })
    const css = sources
      .filter((f) => f.rel.endsWith('.css'))
      .flatMap((f) =>
        stripComments(f.text)
          .split('\n')
          .map((line, i) =>
            /\.(?:outline-)?button(?![\w-])/.test(line)
              ? `${f.rel}:${i + 1}`
              : '',
          )
          .filter(Boolean),
      )
    expect([...tsx, ...css]).toEqual([])
  })
})

describe('the type scale (A2)', () => {
  const all = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) return all(p)
      return /\.(css|ts|tsx)$/.test(name) && name !== 'theme.test.ts' ? [p] : []
    })
  const files = all(SRC).map((p) => ({
    rel: relative(process.cwd(), p).split('\\').join('/'),
    text: readFileSync(p, 'utf8'),
  }))
  const css = files.filter((f) => f.rel.endsWith('.css'))

  it('--t-2xl and --t-min are gone everywhere in src/', () => {
    const found = files.flatMap((f) =>
      f.text
        .split('\n')
        .map((line, i) =>
          /--t-(?:2xl|min)(?![\w-])/.test(line) ? `${f.rel}:${i + 1}` : '',
        )
        .filter(Boolean),
    )
    expect(found).toEqual([])
  })

  it('font-weight is only 400, 500 or 600', () => {
    const found = css.flatMap((f) =>
      stripComments(f.text)
        .split('\n')
        .flatMap((line, i) => {
          const out: string[] = []
          for (const m of line.matchAll(/font-weight\s*:\s*([^;}]+)/g))
            if (!/^(400|500|600)\b/.test(m[1].trim()))
              out.push(`${f.rel}:${i + 1} font-weight: ${m[1].trim()}`)
          return out
        }),
    )
    expect(found).toEqual([])
  })

  // D66's identity (call 8): the heading step. 700 is the page title's alone.
  it('the type roles weigh 400, 500 or 600, and 700 only in --type-page', () => {
    const roles = [
      ...stripComments(
        readFileSync(join(process.cwd(), THEME), 'utf8'),
      ).matchAll(/(--type-[\w-]+)\s*:\s*(\d+)\s/g),
    ].map((m) => [m[1], m[2]])
    expect(roles.length).toBeGreaterThan(10)
    for (const [name, weight] of roles)
      expect(weight, name).toBe(
        name === '--type-page'
          ? '700'
          : ['400', '500', '600'].includes(weight)
            ? weight
            : '400|500|600',
      )
  })

  // D66 identity: the page title is 24px through its own role; --t-xl stays 20px for the
  // headings and glyphs that used it (Task 2 fix round 1), and section heads are 15px.
  it('the text sizes are 12, 13, 14, 15, 16 and 20; 24 is the page title alone', () => {
    const root = blockBody(
      stripComments(readFileSync(join(process.cwd(), THEME), 'utf8')),
      ':root',
    )
    const sizes = [...root.matchAll(/--t-(?:xs|sm|md|h|lg|xl)\s*:\s*(\d+)px/g)]
      .map((m) => Number(m[1]))
      .sort((a, b) => a - b)
    expect(sizes).toEqual([12, 13, 14, 15, 16, 20])
    const roles = [
      ...root.matchAll(/(--type-[\w-]+)\s*:\s*\d+\s+(\d+)px/g),
    ].map((m) => [m[1], Number(m[2])] as const)
    for (const [name, px] of roles)
      if (name === '--type-page') expect(px, name).toBe(24)
      else if (name === '--type-hw')
        expect(px, name).toBe(11) // hardware labels
      else expect([12, 13, 14, 15, 16], name).toContain(px)
  })

  it('--t-jack is used only in rules whose selector mentions jack', () => {
    const found = css
      .filter((f) => f.rel !== THEME)
      .flatMap((f) =>
        [...stripComments(f.text).matchAll(/([^{};]+)\{([^{}]*)\}/g)]
          .filter(
            (m) => /var\(--t-jack(?![\w-])/.test(m[2]) && !/jack/i.test(m[1]),
          )
          .map((m) => `${f.rel}: ${m[1].trim()}`),
      )
    expect(found).toEqual([])
  })
})

const OLD_NAMES = [
  '--floor',
  '--paper',
  '--paper-sunk',
  '--ink',
  '--ink-soft',
  '--rule',
  '--rule-soft',
  '--rule-strong',
  '--steel',
  '--steel-line',
  '--steel-edge',
  '--steel-grid',
  '--steel-hover',
  '--steel-ink-soft',
  '--steel-port',
  '--steel-free',
  '--steel-ink',
  '--steel-ink-strong',
  '--steel-rail',
  '--amber',
  '--amber-soft',
  '--amber-halo',
  '--amber-ink',
  '--env-ink',
  '--warn-ink',
  '--env-border',
  '--jack-free',
  '--shadow-pop',
  '--shadow-drawer',
]

describe('old colour names are gone (A2)', () => {
  it('no CSS, TS or TSX file under src uses one', () => {
    const re = new RegExp(`(?:${OLD_NAMES.join('|')})(?![\\w-])`)
    const found = scriptAndStyleFiles()
      .filter((f) => !f.rel.endsWith('shared/theme.test.ts'))
      .flatMap((f) =>
        f.text
          .split('\n')
          .map((line, i) =>
            re.test(line) ? `${f.rel}:${i + 1} ${line.trim()}` : '',
          )
          .filter(Boolean),
      )
    expect(found).toEqual([])
  })
})

describe('disabled is drawn with colour (A2, research 5.4)', () => {
  it('no rule for :disabled or [aria-disabled] sets opacity', () => {
    const found: string[] = []
    for (const f of sources.filter((f) => f.rel.endsWith('.css'))) {
      const css = stripComments(f.text)
      for (const m of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
        if (
          /:disabled|aria-disabled/.test(m[1]) &&
          /(^|[;\s])opacity\s*:/.test(m[2])
        )
          found.push(`${f.rel}: ${m[1].trim().replace(/\s+/g, ' ')}`)
      }
    }
    expect(found).toEqual([])
  })
})

// The spacing and radius scales (A2b, research 5.2). In every CSS file under src/,
// padding, margin, gap, inset and border-radius take only scale tokens.
// Named size tokens (besides --s-* and --r-*) that a spacing value may use.
const SIZE_TOKENS = [
  '--rail-w',
  '--status-h',
  '--edge-w',
  '--work-gap',
  '--site-inset',
  '--h-control',
  '--h-control-lg',
  '--h-control-sm',
  '--h-control-xs',
  '--h-input',
  '--trace-bar-clear',
  '--row-s',
  '--row',
  '--row-l',
  '--row-xl',
  '--bar-h',
  '--strip-h',
  '--foot-h',
  '--form-w',
  '--review-side',
  '--chg-rest-min',
  '--note-h',
  '--select-w',
  '--net-bar',
  '--ports-max',
  '--sep-h',
  '--proposed-edge',
]

// Lines inside `/* hardware geometry */ … /* end hardware geometry */`.
function hardwareLines(text: string): Set<number> {
  const exempt = new Set<number>()
  let inside = false
  text.split('\n').forEach((line, i) => {
    if (line.includes('/* end hardware geometry */')) inside = false
    if (inside) exempt.add(i)
    if (line.includes('/* hardware geometry */')) inside = true
  })
  return exempt
}

const SPACING_PROP =
  /(?:^|[;{\s])((?:padding|margin|inset)(?:-[\w-]+)?|gap|row-gap|column-gap|border(?:-[a-z]+)*-radius)\s*:\s*([^;}]+)/g

function spacingBad(value: string): boolean {
  let v = value.replace(/!important/g, '')
  v = v.replace(/var\(\s*(--[\w-]+)\s*\)/g, (m, name: string) =>
    /^--(?:s|r)-[\w-]+$/.test(name) || SIZE_TOKENS.includes(name) ? ' ' : m,
  )
  v = v.replace(/\b(?:calc|min|max|clamp|auto|inherit|initial|unset)\b/g, ' ')
  v = v.replace(/(^|[\s(,*/+-])50%/g, '$1 ')
  return !/^[\s()*+/,.\d-]*$/.test(v)
}

function spacingViolations(text: string): string[] {
  const exempt = hardwareLines(text)
  const out: string[] = []
  stripComments(text)
    .split('\n')
    .forEach((line, i) => {
      if (exempt.has(i)) return
      for (const m of line.matchAll(SPACING_PROP))
        if (spacingBad(m[2])) out.push(`:${i + 1} ${m[1]}: ${m[2].trim()}`)
    })
  return out
}

describe('the spacing and radius scales (A2b)', () => {
  for (const f of all)
    it(f.rel, () => {
      const v = spacingViolations(readFileSync(f.path, 'utf8'))
      expect(v.map((x) => f.rel + x)).toEqual([])
    })

  it('the checker accepts tokens and rejects raw values', () => {
    const bad = (css: string) => spacingViolations(css).length > 0
    expect(bad('a{padding: var(--s-2) var(--s-3)}')).toBe(false)
    expect(bad('a{margin: 0 auto}')).toBe(false)
    expect(bad('a{margin-left: calc(-1 * var(--s-2))}')).toBe(false)
    expect(bad('a{padding: max(var(--s-3), calc(var(--s-2) + 1px))}')).toBe(
      true,
    )
    expect(bad('a{border-radius: 50%}')).toBe(false)
    expect(bad('a{border-radius: var(--r-md) var(--r-md) 0 0}')).toBe(false)
    expect(bad('a{padding: 6px 10px}')).toBe(true)
    expect(bad('a{gap: 0.5em}')).toBe(true)
    expect(bad('a{border-radius: 999px}')).toBe(true)
    expect(bad('a{border-top-left-radius: 3px}')).toBe(true)
    expect(bad('a{inset: 0 auto 0 48px}')).toBe(true)
    expect(bad('a{box-shadow: inset 3px 0 0 var(--route)}')).toBe(false)
    expect(
      bad(
        'a{\n/* hardware geometry */\npadding: 3px;\n/* end hardware geometry */\n}',
      ),
    ).toBe(false)
  })
})

describe('the font (D55)', () => {
  const css = stripComments(readFileSync(join(SRC, 'shared/theme.css'), 'utf8'))

  it('--sans starts with Saira Semi Condensed and Plex Sans Hebrew is second', () => {
    const m = css.match(/--sans:\s*([^;]+);/)
    const families = m![1].split(',').map((f) => f.trim().replace(/['"]/g, ''))
    expect(families[0]).toBe('Saira Semi Condensed')
    expect(families[1]).toBe('IBM Plex Sans Hebrew')
  })

  it('imports Saira at 400, 500, 600 and 700 and no Plex Sans Latin file', () => {
    for (const w of [400, 500, 600, 700])
      expect(css).toContain(
        `@import '@fontsource/saira-semi-condensed/${w}.css';`,
      )
    expect(css).not.toMatch(/@fontsource\/ibm-plex-sans\//)
    expect(css).toContain('@fontsource/ibm-plex-sans-hebrew/400.css')
    expect(css).toContain('@fontsource/ibm-plex-mono/400.css')
  })

  it('body sets tabular figures', () => {
    const body = css.match(/\nbody\s*\{([^}]*)\}/)
    expect(body![1]).toMatch(/font-variant-numeric:\s*tabular-nums/)
  })
})
