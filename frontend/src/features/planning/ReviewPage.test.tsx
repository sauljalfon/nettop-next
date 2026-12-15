import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Plan, Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import ReviewPage from './ReviewPage'
import { planSummary } from './summary'

const installed: Snapshot = acceptanceSnapshot()
const plan: Plan = {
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

describe('4c R9: Review is a page', () => {
  const html = renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <ReviewPage
        plan={plan}
        lines={planSummary(plan, installed)}
        installedRevision={installed.revision}
        onBack={vi.fn()}
        onRecorded={noop}
        onGo={vi.fn()}
        onSaved={noop}
        notify={vi.fn()}
      />
    </QueryClientProvider>,
  )

  it('heads the page: Back, Changes › Review, the title and the facts', () => {
    const head = inside(html, '<header class="page-head"')
    expect(head).toContain('Back')
    expect(head).toContain('Changes')
    expect(head).toContain('aria-current="page">Review<')
    expect(head).toMatch(
      /<h1[^>]*>Record “.*Devices S2G17.*” as installed<\/h1>/,
    )
    expect(head).toContain('base = installed revision')
  })

  it('the right column holds Record and is not inside the scrolling list', () => {
    const side = inside(html, 'data-testid="review-side"')
    expect(side).toContain('Record 1 change as installed')
    expect(side).toContain('Only record what is physically done.')
    expect(side).toContain('Back to the draft')
    const left = inside(html, 'data-testid="review-left"')
    expect(left).not.toContain('Record 1 change')
    expect(left).toContain('data-testid="review-list"')
    expect(left).not.toContain('Undo this change')
  })
})

describe('M7 Task 7: Review names the accounts', () => {
  const pat = { id: 'u-pat', displayName: 'Pat Planner' }
  const render = (over: Partial<Plan>) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <ReviewPage
          plan={{ ...plan, ...over }}
          lines={planSummary(plan, installed)}
          installedRevision={installed.revision}
          onBack={vi.fn()}
          onRecorded={noop}
          onGo={vi.fn()}
          onSaved={noop}
          notify={vi.fn()}
        />
      </QueryClientProvider>,
    )
  const allowed = {
    edit: false,
    rebase: true,
    request: false,
    withdraw: false,
    sendBack: true,
    record: true,
    delete: false,
    takeOver: false,
    reasons: {},
  }

  it('Recorded by is the account: no field to type, "Your account."', () => {
    const side = inside(render({ allowed }), 'data-testid="review-side"')
    expect(side).toContain('Recorded by')
    expect(side).toContain('Your account.')
    expect(side).not.toMatch(/<input[^>]*type="text"/)
  })

  it('a requested draft: who asked, when and the note; both are kept; Send back…', () => {
    const html = render({
      createdBy: pat,
      requestedBy: pat,
      approval: {
        state: 'requested',
        requestedAt: '2026-12-15T10:42:00Z',
        requestNote: 'Please record.',
      },
      allowed,
    })
    const who = inside(html, 'data-testid="review-requester"')
    expect(who).toContain('Requested by')
    expect(who).toContain('Pat Planner')
    expect(who).toContain('When')
    expect(who).toContain('Please record.')
    const side = inside(html, 'data-testid="review-side"')
    expect(side).toContain('requested it; both are kept.')
    expect(side).toContain('Send back…')
  })

  it('a role the server refuses Record shows its sentence, and Record stays off', () => {
    const html = render({
      allowed: {
        ...allowed,
        record: false,
        sendBack: false,
        reasons: {
          record: {
            code: 'role',
            message: 'Only Editors and Admins record plans as installed.',
          },
        },
      },
    })
    expect(html).toContain('Only Editors and Admins record plans as installed.')
    expect(html).not.toContain('Send back…')
  })
})
