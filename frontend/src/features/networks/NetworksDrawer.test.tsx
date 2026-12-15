import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '../../shared/types'

const why = { value: undefined as string | undefined }
vi.mock('../account/session', () => ({
  useWhyNot: (need: string) => (need === 'networks' ? why.value : undefined),
}))

const { default: NetworksDrawer } = await import('./NetworksDrawer')

const snapshot = {
  networks: [
    { id: 'n1', name: 'Office', color: '#2a7' },
    { id: 'n2', name: 'Voice', color: '#a72' },
  ],
  equipment: [],
  endpoints: [],
  links: [],
} as unknown as Snapshot

const render = () =>
  renderToStaticMarkup(
    <NetworksDrawer snapshot={snapshot} onChanged={async () => {}} />,
  )

describe('NetworksDrawer by role (M7 T6)', () => {
  beforeEach(() => {
    why.value = undefined
  })
  it('an Admin renames, recolours, removes and adds', () => {
    const html = render()
    expect(html).toContain('Rename Office')
    expect(html).toContain('Change the colour of Office')
    expect(html).toContain('Remove…')
    expect(html).not.toContain('why-line')
  })
  it('anyone else reads the networks, without the actions, and the line says why', () => {
    why.value = 'Only Admins create, rename, recolour and remove networks.'
    const html = render()
    expect(html).toContain('Office')
    expect(html).toContain('Voice')
    expect(html).not.toContain('Rename ')
    expect(html).not.toContain('Change the colour of')
    expect(html).not.toContain('Remove…')
    expect(html).not.toContain('click a swatch')
    expect(html).not.toContain('New network')
    expect(html).toContain('why-line')
    expect(html).toContain(why.value)
  })
})
