import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Plan, Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import ChangesDrawer from './ChangesDrawer'
import InstalledChanges from './InstalledChanges'

const installed: Snapshot = acceptanceSnapshot()
const draft: Plan = {
  id: 'plan-1',
  name: 'Devices S2G17',
  baseRevision: installed.revision,
  revision: '1',
  status: 'draft',
  equipment: [
    {
      id: 'eq-1',
      name: 'EDGE-18',
      kind: 'switch',
      role: 'access',
      networkId: 'A',
      rackId: 'rack-a03',
      unit: 6,
      height: 1,
    },
  ],
  subpanels: [],
  endpoints: [],
  links: [],
  allowed: {
    edit: true,
    rebase: true,
    request: false,
    withdraw: false,
    sendBack: false,
    record: true,
    delete: true,
    takeOver: false,
    reasons: {},
  },
}
const stale: Plan = { ...draft, id: 'plan-2', baseRevision: 'old' }
const recorded: Plan = {
  ...draft,
  id: 'plan-3',
  name: 'Done',
  status: 'recorded',
  recordedAt: '2026-12-01T10:00:00Z',
  recordedBy: 'D. Levi',
  recordNote: 'Fitted',
}
const noop = vi.fn(async () => {})

/** The markup between an element's opening tag (found by `marker`) and its matching close. */
function inside(html: string, marker: string) {
  const start = html.indexOf(marker)
  expect(start).toBeGreaterThanOrEqual(0)
  const open = html.lastIndexOf('<', start)
  const tag = /^<(\w+)/.exec(html.slice(open))![1]
  let depth = 0
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g')
  re.lastIndex = open
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1
    if (depth === 0) return html.slice(open, m.index + m[0].length)
  }
  throw new Error('unclosed')
}

describe('4c R9: the Changes drawer', () => {
  const html = renderToStaticMarkup(
    <ChangesDrawer
      context="planned"
      plans={[draft]}
      installed={installed}
      selected={draft}
      onSelectPlan={vi.fn()}
      onOpenPlan={vi.fn()}
      onCreated={noop}
      onSaved={noop}
      onReview={vi.fn()}
      onDeleted={noop}
      onGo={vi.fn()}
      notify={vi.fn()}
    />,
  )

  it('pins Record as installed… and Delete draft… in a foot outside the scrolling list', () => {
    const foot = inside(html, 'data-testid="changes-foot"')
    expect(foot).toContain('>Record as installed…</button>')
    expect(foot).toMatch(/aria-label="Delete draft…"[^>]*title="Delete draft…"/)
    const scroll = inside(html, 'class="chg-groups"')
    expect(scroll).not.toContain('Record as installed')
    expect(scroll).not.toContain('Delete draft')
    expect(scroll).toContain('data-testid="change-line"')
    // The count and Fold all sit above the list, not in it.
    expect(scroll).not.toContain('data-testid="changes-head"')
    expect(scroll).not.toContain('data-testid="fold-all"')
  })

  it('a line is the name, then the rest whole in its tooltip, and a 24 px Undo', () => {
    const row = inside(html, 'data-testid="change-line"')
    expect(row).toContain('EDGE-18')
    expect(row).toContain('class="rest" title="access switch · Rack A03 U6"')
    expect(row).toMatch(
      /aria-label="Undo this change"[^>]*title="Undo this change"/,
    )
    // Undo is described by its line, so each says which change it undoes.
    const id = /class="what" id="([^"]+)"/.exec(row)![1]
    expect(row).toContain(`aria-describedby="${id}"`)
  })

  it('a stale draft keeps the foot too', () => {
    const s = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <ChangesDrawer
          context="planned"
          plans={[stale]}
          installed={installed}
          selected={stale}
          onSelectPlan={vi.fn()}
          onOpenPlan={vi.fn()}
          onCreated={noop}
          onSaved={noop}
          onReview={vi.fn()}
          onDeleted={noop}
          onGo={vi.fn()}
          notify={vi.fn()}
        />
      </QueryClientProvider>,
    )
    const foot = inside(s, 'data-testid="changes-foot"')
    expect(foot).toContain('Record as installed…')
    expect(foot).toContain('Delete draft…')
  })
})

describe('4c R9: Installed’s drafts and recorded plans', () => {
  const html = renderToStaticMarkup(
    <InstalledChanges
      plans={[draft, stale, recorded]}
      installed={installed}
      onOpenPlan={vi.fn()}
      onCreated={noop}
      onDeleted={noop}
    />,
  )

  it('a draft row: its name, its count, Open in Plan and a ⋯ menu', () => {
    const row = inside(html, 'data-plan-id="plan-1"')
    expect(row).toContain('Devices S2G17')
    expect(row).toContain('1 change')
    expect(row).toContain('aria-label="Open Devices S2G17 in Plan"')
    expect(row).toContain('aria-label="More actions"')
    expect(row).not.toContain('Installed changed')
  })

  it('a stale draft row says Installed changed', () => {
    expect(inside(html, 'data-plan-id="plan-2"')).toContain('Installed changed')
  })

  it('a recorded plan is one row, its changes behind a disclosure', () => {
    const row = inside(html, 'data-plan-id="plan-3"')
    expect(row).toContain('D. Levi')
    expect(row).toContain('aria-expanded="false"')
    expect(row).not.toContain('More actions')
  })
})
