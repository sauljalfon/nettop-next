import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import ViewBoundary, { ViewError } from './ViewBoundary'

function Broken(): never {
  throw new Error('render failed')
}

/** Runs the boundary as React does when a child throws (no DOM here): catch, state, render. */
function caught(onError?: () => void) {
  const boundary = new ViewBoundary({
    shell: 'view-shell',
    onError,
    children: <Broken />,
  })
  let thrown: unknown
  try {
    renderToStaticMarkup(<>{boundary.render()}</>)
  } catch (e) {
    thrown = e
  }
  boundary.state = ViewBoundary.getDerivedStateFromError(thrown as Error)
  boundary.componentDidCatch(thrown as Error)
  return { thrown, html: renderToStaticMarkup(<>{boundary.render()}</>) }
}

describe('ViewBoundary', () => {
  it('shows its view while nothing failed', () => {
    expect(
      renderToStaticMarkup(
        <ViewBoundary shell="trace-page">
          <p>view</p>
        </ViewBoundary>,
      ),
    ).toBe('<p>view</p>')
  })
  it('a child that throws: the fixed message, the raw error in the console, onError told', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onError = vi.fn()
    const { thrown, html } = caught(onError)
    expect(thrown).toEqual(new Error('render failed'))
    expect(html).toContain('Cannot show this view')
    expect(html).not.toContain('render failed')
    expect(log).toHaveBeenCalledWith(thrown)
    expect(onError).toHaveBeenCalledOnce()
    log.mockRestore()
  })
})

describe('ViewError', () => {
  it("says so in the workspace's words, inside the view's shell, with Reload", () => {
    expect(renderToStaticMarkup(<ViewError shell="trace-page" />)).toBe(
      '<div class="trace-page"><div class="workspace-message" role="alert">' +
        '<h2>Cannot show this view</h2><p>Reload the page to try again.</p>' +
        '<button type="button" class="btn">Reload</button></div></div>',
    )
  })
})
