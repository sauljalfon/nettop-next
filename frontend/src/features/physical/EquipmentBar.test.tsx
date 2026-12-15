import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import EquipmentBar from './EquipmentBar'

describe('R5 the equipment page head', () => {
  const html = renderToStaticMarkup(
    <EquipmentBar
      crumbs={[
        { label: 'Sites', location: { level: 'sites' } },
        { label: 'EDGE-17', location: { level: 'sites' } },
      ]}
      canBack
      onBack={vi.fn()}
      onNavigate={vi.fn()}
      previous={{ id: 'panel-a', name: 'PANEL-A' }}
      next={{ id: 'ups-a03', name: 'UPS-A03' }}
      onOpen={vi.fn()}
      proposed={false}
      onSide={vi.fn()}
      facts={[{ label: 'ports', value: '24' }]}
      onEditDetails={vi.fn()}
      editOpener="details:edge-17"
      onOpenInventory={vi.fn()}
      menuItems={[]}
      menuOpenerKey="more:edge-17"
    />,
  )

  it('‹ › are icon buttons named with the neighbour, in their title too', () => {
    expect(html).toContain(
      'aria-label="Previous in this rack: PANEL-A" title="Previous in this rack: PANEL-A"',
    )
    expect(html).toContain(
      'aria-label="Next in this rack: UPS-A03" title="Next in this rack: UPS-A03"',
    )
    // The names are in the tooltip only, not written on the button.
    expect(html).not.toContain('>PANEL-A<')
    expect(html.match(/class="btn icon neighbour"/g)).toHaveLength(2)
  })

  it('the facts strip on the title line, then Edit details, Open in inventory and ⋯ in that order', () => {
    expect(html).toContain('<dl class="facts"')
    const edit = html.indexOf('Edit details')
    const inventory = html.indexOf('Open in inventory')
    const next = html.indexOf('Next in this rack')
    expect(next).toBeGreaterThan(-1)
    expect(edit).toBeGreaterThan(next)
    expect(inventory).toBeGreaterThan(edit)
    expect(html).toContain('data-opener="details:edge-17"')
  })
})
