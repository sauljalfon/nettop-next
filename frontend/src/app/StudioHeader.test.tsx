import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import StudioHeader from './StudioHeader'

const render = (context: 'installed' | 'planned') =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <StudioHeader
        view="physical"
        onView={() => {}}
        networks={[]}
        networkId={undefined}
        mapNetworkId={undefined}
        pillNetworks={0}
        onNetworkChoice={() => {}}
        context={context}
        onMode={() => {}}
        selectedPlan={undefined}
        onSettings={() => {}}
        onAccountPage={() => {}}
        onModels={() => {}}
        onOpenDraft={() => {}}
        onRequested={() => {}}
        onNewDraft={() => {}}
      />
    </QueryClientProvider>,
  )

describe('StudioHeader: the switches are raised segments (D66 R2, B)', () => {
  it('the view switch is a .seg', () => {
    expect(render('installed')).toMatch(/<div class="seg view-switch"/)
  })
  it('M7 decision 13: Installed | Plan is one Plan menu button', () => {
    const installed = render('installed')
    expect(installed).not.toContain('context-switch')
    expect(installed).toMatch(
      /<button[^>]*class="plan-button"[^>]*data-context="installed"[^>]*aria-haspopup="menu"/,
    )
    expect(installed).toContain('>Installed<')
    expect(render('planned')).toMatch(
      /<button[^>]*class="plan-button in-plan"[^>]*data-context="planned"/,
    )
  })
})

describe('StudioHeader: the view switch carries Identity A (D66, the demo’s .seg.views)', () => {
  it('each view has its icon, hidden, and keeps its words', () => {
    const html = render('installed')
    const views = /<div class="seg view-switch"[^]*?<\/div>/.exec(html)![0]
    for (const word of ['Conceptual', 'Physical', 'Inventory'])
      expect(views).toMatch(
        new RegExp(
          `<button[^>]*><svg[^>]*aria-hidden="true"[^]*?</svg>${word}</button>`,
        ),
      )
  })
})
