import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

// Visual-pass rule test (D33): colours, fonts and sizes live in theme.css only.
// Each task of the visual pass converts CSS files and removes them from this list;
// the list can only shrink, and the item is done when it is empty.
const ALLOWLIST: string[] = []

const SRC = join(process.cwd(), 'src')
const THEME = 'src/shared/theme.css'

// The demo's light token sheet (A2 task 2), plus fonts, type scale, radii and control heights.
const TOKENS: Record<string, string> = {
  '--g1': '#f9fbfc',
  '--g2': '#f4f7f9',
  '--g3': '#eff2f4',
  '--g4': '#e7eaef',
  '--g5': '#dee3e8',
  '--g6': '#d1d7dd',
  '--g7': '#bdc5cd',
  '--g8': '#a7afb9',
  '--g9': '#87919c',
  '--g10': '#6c7782',
  '--g11': '#57626f',
  '--g12': '#1c2b3a',
  '--surface': '#ffffff',
  '--surface-selected': '#e8eef5',
  '--ink-hover': '#2b3d50',
  '--ink-pressed': '#13202c',
  '--steel-0': '#11171e',
  '--steel-1': '#1f2731',
  '--steel-2': '#2a3440',
  '--steel-3': '#36414d',
  '--steel-4': '#4b5765',
  '--steel-5': '#7d8a98',
  '--steel-6': '#8d9aa8',
  '--steel-7': '#a8b4c0',
  '--steel-8': '#c3ccd6',
  '--steel-hi': '#e9edf1',
  '--hw-well': '#ffffff',
  '--hw-rim': '#36414d',
  '--tape': '#fbfbf8',
  '--tape-ink': '#15202b',
  '--socket': '#ffffff',
  '--socket-ink': '#2a3440',
  '--route': '#0b8272',
  '--route-text': '#0b7666',
  '--route-soft': '#e2f3f0',
  '--route-jack': '#0b8272',
  '--highlight': '#d99a0b',
  '--highlight-edge': '#c98701',
  '--highlight-soft': '#fdf3dc',
  '--warn-text': '#7a5200',
  '--halo-on-steel': '#f2b134',
  '--danger': '#b4361f',
  '--danger-solid': '#b4361f',
  '--danger-hover': '#9e2f1b',
  '--danger-soft': '#fbeae6',
  '--proposed': '#8a6100',
  '--proposed-soft': '#fff6dd',
  '--on-proposed': '#ffffff',
  '--proposed-on-steel': '#e3b84d',
  '--proposed-steel-bg': '#3d3a2e',
  '--plan-band': '#fcf4de',
  '--plan-edge': '#ead6a0',
  '--success': '#276f3c',
  '--success-soft': '#e6f4ea',
  '--unresolved': '#9bacc0',
  '--focus-on-steel': '#ffffff',
  '--on-fill': '#ffffff',
  '--mixed-networks': '#7d8a9e',
  '--shadow-1': '0 1px 2px #1c2b3a14',
  '--shadow-2': '0 4px 12px -2px #1c2b3a29',
  '--shadow-3': '0 16px 40px -12px #1c2b3a47',
  '--scrim': '#1c2b3a66',
  '--dots': 'var(--g6)',
  '--surface-page': 'var(--g3)',
  '--surface-sunk': 'var(--g1)',
  '--surface-hover': 'var(--g2)',
  '--surface-pressed': 'var(--g4)',
  '--border-subtle': 'var(--g4)',
  '--border': 'var(--g6)',
  '--border-strong': 'var(--g7)',
  '--border-field': 'var(--g9)',
  '--text': 'var(--g12)',
  '--text-muted': 'var(--g11)',
  '--text-faint': 'var(--g10)',
  '--text-disabled': 'var(--g8)',
  '--on-ink': 'var(--surface)',
  '--focus': 'var(--g12)',
  '--sans':
    '"IBM Plex Sans", "IBM Plex Sans Hebrew", "Segoe UI", Arial, sans-serif',
  '--mono': '"IBM Plex Mono", Consolas, ui-monospace, monospace',
  '--t-xs': '12px',
  '--t-sm': '13px',
  '--t-md': '14px',
  '--t-lg': '16px',
  '--t-xl': '20px',
  '--t-jack': '11px',
  '--t-jack-fit': 'clamp(11px, calc(var(--j) * 0.32), 16px)',
  '--type-page': '600 20px/28px var(--sans)',
  '--type-card': '600 16px/22px var(--sans)',
  '--type-section': '600 14px/20px var(--sans)',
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
  '--h-input': '34px',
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
function blockBody(css: string, selector: string): string {
  for (const m of css.matchAll(/([^{};]+)\{([^{}]*)\}/g))
    if (norm(m[1]) === norm(selector)) return m[2]
  throw new Error(`no block for ${selector}`)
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

  it('takes the demo dark values', () => {
    const want: Record<string, string> = {
      '--g1': '#151a20',
      '--g3': '#0e1216',
      '--g12': '#e7ecf1',
      '--surface': '#181e25',
      '--surface-selected': '#22324a',
      '--steel-0': '#090c10',
      '--hw-well': '#0a0d11',
      '--hw-rim': '#64717f',
      '--tape': '#e6e8e2',
      '--socket': '#c9d1d9',
      '--route': '#2fb39b',
      '--route-text': '#5fd0bb',
      '--route-jack': '#0b8272',
      '--danger': '#ff7a59',
      '--danger-solid': '#c8432b',
      '--warn-text': '#f2c766',
      '--success': '#9ee6a8',
      '--plan-band': '#26220f',
    }
    for (const [k, v] of Object.entries(want)) expect(dark.get(k), k).toBe(v)
  })

  it('the steel frame: plates, cabinets and mini racks take the rim, and the well sits behind them', () => {
    const feature = (f: string) =>
      readFileSync(join(SRC, 'features', f), 'utf8')
    const all = [
      'physical/physical.css',
      'paths/pathBar.css',
      'planning/addbox.css',
    ]
      .map(feature)
      .join('\n')
    expect(all).toMatch(/var\(--hw-rim\)/)
    expect(all).toMatch(/var\(--hw-well\)/)
    for (const sel of ['.faceplate', '.rack-cabinet', '.mini-rack']) {
      const bodies = [
        ...all.matchAll(
          new RegExp(`${sel.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g'),
        ),
      ].map((m) => m[1])
      expect(bodies.join('\n'), sel).toContain('var(--hw-rim)')
    }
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

// The spacing and radius scales (A2b, research 5.2). In CSS files under src/,
// padding, margin, gap, inset and border-radius take only scale tokens.
// Each A2b task removes its files from this list; the item is done when it is empty.
const SPACING_ALLOWLIST: string[] = [
  'src/features/trace/trace.css',
  'src/features/pathfinding/picker.css',
  'src/features/physical/physical.css',
  'src/features/planning/addbox.css',
  'src/features/planning/editing.css',
  'src/features/planning/changes.css',
  'src/features/planning/planning.css',
  'src/features/paths/paths.css',
  'src/features/paths/pathBar.css',
  'src/features/models/models.css',
  'src/features/map/map.css',
  'src/features/inventory/inventory.css',
  'src/features/patching/patching.css',
  'src/features/patching/location-picker.css',
]

// Named size tokens (besides --s-* and --r-*) that a spacing value may use.
const SIZE_TOKENS = [
  '--rail-w',
  '--work-gap',
  '--h-control',
  '--h-control-lg',
  '--h-input',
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
  it('lists only CSS files that exist', () => {
    const rels = new Set(all.map((f) => f.rel))
    for (const a of SPACING_ALLOWLIST)
      expect(rels.has(a), `${a} is allowlisted but missing`).toBe(true)
  })

  for (const f of all) {
    const allowed = SPACING_ALLOWLIST.includes(f.rel)
    it(`${f.rel}${allowed ? ' (allowlisted)' : ''}`, () => {
      const v = spacingViolations(readFileSync(f.path, 'utf8'))
      if (allowed) {
        expect(
          v.length,
          `${f.rel} already passes: remove it from SPACING_ALLOWLIST`,
        ).toBeGreaterThan(0)
      } else {
        expect(v.map((x) => f.rel + x)).toEqual([])
      }
    })
  }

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
