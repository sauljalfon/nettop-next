import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot, SwitchModel } from '../../shared/types'

const why = { value: undefined as string | undefined }
vi.mock('../account/session', () => ({
  useWhyNot: (need: string) => (need === 'models' ? why.value : undefined),
}))
const model = {
  id: 'm1',
  name: 'Catalyst 9200-24',
  manufacturer: 'Cisco',
  height: 1,
  portGroups: [],
} as unknown as SwitchModel
vi.mock('./useSwitchModels', () => ({
  useSwitchModels: () => ({
    models: [model],
    loading: false,
    create: async () => model,
    update: async () => model,
    remove: async () => {},
  }),
}))

const { default: ModelsPage } = await import('./ModelsPage')

const render = (startNew = false) =>
  renderToStaticMarkup(
    <ModelsPage
      installed={{ equipment: [] } as unknown as Snapshot}
      inPlan={false}
      startNew={startNew}
      onBack={() => {}}
      onFixed={async () => {}}
    />,
  )

describe('ModelsPage by role (M7 T6)', () => {
  beforeEach(() => {
    why.value = undefined
  })
  it('an Admin makes and edits models', () => {
    const html = render()
    expect(html).toContain('+ New model')
    expect(html).toContain('Save model')
    expect(html).not.toContain('why-line')
  })
  it('anyone else reads them: no New model, no Save or Delete, the demo’s line', () => {
    why.value =
      'Only Admins add and edit device models. Everyone can add from them in a draft.'
    const html = render(true)
    expect(html).not.toContain('New model')
    expect(html).not.toContain('Save model')
    expect(html).not.toContain('Delete…')
    expect(html).toMatch(/<fieldset[^>]*disabled/)
    expect(html).toContain('Catalyst 9200-24')
    expect(html).toContain(why.value)
  })
})
