import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Icon, {
  BrandMark,
  ICON_NAMES,
  StatusIcon,
  kindIcon,
  type IconName,
} from './Icon'

// D66's identity (call 9): one icon set. The plan's 24 names, then the icons
// already on screen that the 24 do not cover (kept, so no screen loses one).
const PLAN_NAMES: IconName[] = [
  'add',
  'explore',
  'details',
  'changes',
  'settings',
  'close',
  'back',
  'previous',
  'next',
  'undo',
  'delete',
  'edit',
  'more',
  'refresh',
  'download',
  'columns',
  'show-on-map',
  'find-up',
  'save-view',
  'warning',
  'switch',
  'panel',
  'hdf',
  'rack',
]

const svgOf = (html: string) => /^<svg[^>]*>/.exec(html)?.[0] ?? ''

describe('Icon', () => {
  it('has the plan’s 24 names', () => {
    for (const name of PLAN_NAMES) expect(ICON_NAMES, name).toContain(name)
  })

  it('has each name once', () => {
    expect(new Set(ICON_NAMES).size).toBe(ICON_NAMES.length)
  })

  for (const name of ICON_NAMES)
    it(`draws ${name}: hidden, currentColor, 1.75 round strokes on the 24 grid`, () => {
      const html = renderToStaticMarkup(<Icon name={name} />)
      const svg = svgOf(html)
      expect(svg).toContain('aria-hidden="true"')
      expect(svg).toContain('stroke="currentColor"')
      expect(svg).toContain('stroke-width="1.75"')
      expect(svg).toContain('stroke-linecap="round"')
      expect(svg).toContain('stroke-linejoin="round"')
      expect(svg).toContain('viewBox="0 0 24 24"')
      expect(svg).toContain('width="16"')
      expect(svg).toContain('height="16"')
      expect(html).not.toMatch(/url\(|href=|xlink/)
    })

  it('takes the sizes 16, 18 and 20', () => {
    for (const size of [16, 18, 20] as const) {
      const svg = svgOf(renderToStaticMarkup(<Icon name="add" size={size} />))
      expect(svg).toContain(`width="${size}"`)
      expect(svg).toContain(`height="${size}"`)
    }
  })

  it('keeps the stroke at 1.75 at every size (a lucide icon does not scale it away)', () => {
    for (const name of ['close', 'switch'] as const)
      expect(
        svgOf(renderToStaticMarkup(<Icon name={name} size={20} />)),
      ).toContain('stroke-width="1.75"')
  })

  it('passes a class name on', () => {
    expect(
      svgOf(renderToStaticMarkup(<Icon name="close" className="grip" />)),
    ).toMatch(/class="[^"]*grip/)
  })
})

describe('kindIcon', () => {
  it('draws a kind from the stored kind', () => {
    expect(kindIcon('switch')).toBe('switch')
    expect(kindIcon('panel')).toBe('panel')
    expect(kindIcon('hdf')).toBe('hdf')
    expect(kindIcon('rack_item')).toBe('rack-item')
    expect(kindIcon(undefined)).toBeUndefined()
  })
})

describe('BrandMark and StatusIcon', () => {
  it('the brand mark is hidden and drawn in currentColor', () => {
    const svg = svgOf(renderToStaticMarkup(<BrandMark />))
    expect(svg).toContain('aria-hidden="true"')
    expect(svg).toContain('stroke="currentColor"')
  })
  it('a status shape is hidden', () => {
    for (const s of ['active', 'faulty', 'testing', 'unknown'])
      expect(svgOf(renderToStaticMarkup(<StatusIcon status={s} />))).toContain(
        'aria-hidden="true"',
      )
  })
})

describe('one icon set (D66)', () => {
  const SRC = join(process.cwd(), 'src')
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const p = join(dir, name)
      if (statSync(p).isDirectory()) return walk(p)
      return /\.(tsx?)$/.test(name) ? [p] : []
    })
  const files = walk(SRC).map((p) => ({
    rel: relative(process.cwd(), p).split('\\').join('/'),
    text: readFileSync(p, 'utf8'),
  }))

  it('no file but Icon.tsx imports lucide-react', () => {
    expect(
      files
        .filter((f) => f.rel !== 'src/shared/ui/Icon.tsx')
        .filter((f) => /from\s+['"]lucide-react['"]/.test(f.text))
        .map((f) => f.rel),
    ).toEqual([])
  })

  it('inventory/icons.tsx is gone', () => {
    expect(
      files.some((f) => f.rel === 'src/features/inventory/icons.tsx'),
    ).toBe(false)
  })
})
