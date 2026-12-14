import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import PageHead from './PageHead'

/** Every element of a rendered tree (PageHead has no hooks, so it can be called). */
function walk(node: ReactNode, out: ReactElement<Record<string, any>>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => walk(n, out))
  else if (isValidElement(node)) {
    const el = node as ReactElement<Record<string, any>>
    out.push(el)
    walk(el.props.children, out)
  }
  return out
}

describe('PageHead', () => {
  const crumbs = [
    { pieces: [{ text: 'Sites' }], onClick: vi.fn() },
    { pieces: [{ name: 'בניין הנדסה' }], onClick: vi.fn() },
    { pieces: [{ text: 'Rack ' }, { name: 'A03' }] },
  ]
  const html = renderToStaticMarkup(
    <PageHead
      crumbs={crumbs}
      back={{ label: 'Back', onClick: vi.fn() }}
      title="Rack A03"
      meta="42U · front elevation"
      actions={<button>Print sheet</button>}
      testId="head"
    />,
  )

  it('renders one header with the crumbs, one h1, the meta and the actions', () => {
    expect(html).toMatch(/^<header class="page-head" data-testid="head">/)
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html).toContain('<h1 class="page-title">Rack A03</h1>')
    expect(html).toContain('<p class="page-meta">42U · front elevation</p>')
    expect(html).toContain('<div class="page-actions"><button>Print sheet')
    expect(html).toContain('<nav class="crumbs"')
    expect(html).toContain('Back')
  })

  it('marks only the last crumb as the current page; names stay in bdi', () => {
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toMatch(/aria-current="page"[^>]*>Rack <bdi[^>]*>A03<\/bdi>/)
    expect(html).toContain(
      '<bdi dir="auto" title="בניין הנדסה" class="name-plain">',
    )
  })

  it('makes the crumbs with an onClick buttons that call it, and the back button too', () => {
    const onBack = vi.fn()
    const click = vi.fn()
    const tree = PageHead({
      crumbs: [
        { pieces: [{ text: 'Sites' }], onClick: click },
        { pieces: [{ text: 'Here' }] },
      ],
      back: { label: 'Back', onClick: onBack },
      title: 'Here',
    })
    const buttons = walk(tree).filter((e) => e.type === 'button')
    expect(buttons).toHaveLength(2)
    buttons.forEach((b) => b.props.onClick())
    expect(onBack).toHaveBeenCalledOnce()
    expect(click).toHaveBeenCalledOnce()
  })

  it('leaves out what is not given', () => {
    const bare = renderToStaticMarkup(<PageHead title="Inventory" />)
    expect(bare).not.toContain('page-meta')
    expect(bare).not.toContain('page-actions')
    expect(bare).not.toContain('<nav')
    expect(bare.match(/<h1/g)).toHaveLength(1)
  })

  it('shows a disabled back button', () => {
    const h = renderToStaticMarkup(
      <PageHead
        back={{ label: 'Back', onClick: vi.fn(), disabled: true }}
        title="Sites"
      />,
    )
    expect(h).toMatch(/<button[^>]*disabled/)
  })

  it("draws a facts strip on the title's line, after the title, and clamps the title", () => {
    const h = renderToStaticMarkup(
      <PageHead
        title="SW-ACC-01"
        facts={<dl className="facts" />}
        actions={<button>Open</button>}
      />,
    )
    expect(h).toContain('<div class="page-row has-facts">')
    expect(h).toMatch(
      /<h1 class="page-title clamp2">SW-ACC-01<\/h1><dl class="facts"><\/dl><div class="page-actions">/,
    )
  })

  it('without facts the row and the title are as before', () => {
    const h = renderToStaticMarkup(<PageHead title="Sites" meta="3 sites" />)
    expect(h).toContain('<div class="page-row">')
    expect(h).toContain('<h1 class="page-title">Sites</h1>')
  })
})
