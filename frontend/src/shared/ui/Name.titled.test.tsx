import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Name from './Name'
import Pieces from './Pieces'

describe('Name titled', () => {
  it('keeps its tooltip by default and drops it with titled={false}', () => {
    expect(renderToStaticMarkup(<Name text="A" />)).toContain('title="A"')
    expect(
      renderToStaticMarkup(<Name text="A" titled={false} />),
    ).not.toContain('title=')
    expect(
      renderToStaticMarkup(<Pieces pieces={[{ name: 'A' }]} titled={false} />),
    ).not.toContain('title=')
  })
})
