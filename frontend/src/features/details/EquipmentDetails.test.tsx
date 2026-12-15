import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Equipment } from '../../shared/types'

const why = { value: undefined as string | undefined }
vi.mock('../account/session', () => ({
  useWhyNot: (need: string) => (need === 'fix' ? why.value : undefined),
}))

const { default: EquipmentDetails } = await import('./EquipmentDetails')

const edge = {
  id: 'e1',
  name: 'EDGE-17',
  kind: 'switch',
  details: { serialNumber: 'FOC1' },
} as unknown as Equipment

const render = (editorOnly = false) =>
  renderToStaticMarkup(
    <EquipmentDetails
      equipment={edge}
      mode="fix"
      onFixed={async () => {}}
      editorOnly={editorOnly}
    />,
  )

describe('EquipmentDetails by role (M7 T6)', () => {
  beforeEach(() => {
    why.value = undefined
  })
  it('a Planner on Installed: Edit details is on', () => {
    const html = render()
    expect(html).toContain('Edit details')
    expect(html).not.toContain('aria-disabled')
    expect(html).not.toContain('why-line')
  })
  it('a Viewer: Edit details stays, aria-disabled, with the tooltip and the lock line', () => {
    why.value = 'Viewers can look and trace; ask an Admin for Planner access.'
    const html = render()
    expect(html).toMatch(/<button[^>]*aria-disabled="true"[^>]*>Edit details/)
    expect(html).toContain(`title="${why.value}"`)
    expect(html).toContain('why-line')
    expect(html).toContain(why.value)
  })
  it('a Viewer with the editor asked for (the page’s head): the reason, not the form', () => {
    why.value = 'Viewers can look and trace; ask an Admin for Planner access.'
    const html = render(true)
    expect(html).not.toContain('details-form')
    expect(html).toContain(why.value)
  })
  it('the fix form says the direct fix hint', () => {
    expect(render(true)).toContain(
      'A direct fix: it changes Installed now, no draft needed. History names you.',
    )
  })
})
