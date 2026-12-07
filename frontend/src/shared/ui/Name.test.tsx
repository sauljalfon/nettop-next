import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Name from './Name'

const HEBREW = 'אולם-מזרחי 3'

describe('Name variants (D55)', () => {
  it('is plain bold text by default: a bdi, dir auto, class name-plain, no chip', () => {
    const html = renderToStaticMarkup(<Name text={HEBREW} />)
    expect(html).toMatch(/^<bdi /)
    expect(html).toContain('dir="auto"')
    expect(html).toContain('class="name-plain"')
    expect(html).not.toContain('chip')
  })
  it('keeps the cutting class beside name-plain', () => {
    const html = renderToStaticMarkup(
      <Name text={HEBREW} className="name-cut" />,
    )
    expect(html).toContain('class="name-plain name-cut"')
  })
  it('renders the chip variant as a chip name, not plain', () => {
    const html = renderToStaticMarkup(<Name text={HEBREW} variant="chip" />)
    expect(html).toContain('dir="auto"')
    expect(html).toContain('class="name-chip"')
    expect(html).not.toContain('name-plain')
  })
})
