import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import DetailsEditor from './DetailsEditor'

const render = (page?: boolean) =>
  renderToStaticMarkup(
    <DetailsEditor
      title={[{ text: 'Fix details of ' }, { name: 'BB-01' }]}
      fields={[
        { key: 'name', label: 'Name', kind: 'text', name: true } as never,
      ]}
      before={{ name: 'BB-01' }}
      withNote={false}
      hint=""
      saveLabel="Save fix"
      openerKey="k"
      onSave={async () => {}}
      onClose={() => {}}
      page={page}
    />,
  )

describe('DetailsEditor on a page (D66 E)', () => {
  it('is a form page; in the dock it is not', () => {
    expect(render(true)).toMatch(/<form[^>]*class="[^"]*\bform-page\b/)
    expect(render(false)).not.toContain('form-page')
  })
  it('its fields keep the container-query grid (the wide fields span below 320 px too)', () => {
    expect(render(true)).toContain('class="details-fields"')
  })
})
