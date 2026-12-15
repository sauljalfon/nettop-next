import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Equipment } from '../../shared/types'
import PlacementEditor from './PlacementEditor'

const equipment = {
  id: 'e1',
  name: 'SW-01',
  kind: 'switch',
  rackId: 'r1',
  unit: 4,
  height: 1,
} as unknown as Equipment

describe('PlacementEditor: a form with a width (D66, 3.8; defect 3)', () => {
  const html = renderToStaticMarkup(
    <PlacementEditor
      snapshot={{ equipment: [equipment], racks: [] }}
      equipment={equipment}
      tree={[]}
      racks={[]}
      pending={false}
      onMove={() => {}}
      onClose={() => {}}
    />,
  )
  it('is a form page: a panel of --form-w', () => {
    expect(html).toMatch(/<form class="[^"]*\bform-page\b/)
  })
  it('the unit is a one-number field, 96 px', () => {
    expect(html).toMatch(
      /<input[^>]*class="field-num"[^>]*type="number"|<input[^>]*type="number"[^>]*class="field-num"/,
    )
  })
  it('its fields sit in the field grid', () => {
    expect(html).toContain('class="field-grid"')
  })
})
