import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const why = { value: undefined as string | undefined }
vi.mock('../account/session', () => ({
  useWhyNot: () => why.value,
}))

const { default: NewDraftButton } = await import('./NewDraftButton')

describe('New draft in Changes by role (M7 T6, review I1)', () => {
  beforeEach(() => {
    why.value = undefined
  })
  it('a Planner: on', () => {
    const html = renderToStaticMarkup(<NewDraftButton onClick={() => {}} />)
    expect(html).not.toContain('aria-disabled')
    expect(html).not.toContain('why-line')
  })
  it('a Viewer: in its place, aria-disabled, the reason as title and line', () => {
    why.value = 'Viewers can look and trace; ask an Admin for Planner access.'
    const html = renderToStaticMarkup(<NewDraftButton onClick={() => {}} />)
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>New draft/)
    expect(html).toContain(`title="${why.value}"`)
    expect(html).toContain('why-line')
  })
})
