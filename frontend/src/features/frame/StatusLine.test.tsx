import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import StatusLine from './StatusLine'
import { statusLog } from './statusLog'

const render = (plan?: { id: string; name: string; revision: string }) =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <StatusLine
        plan={plan}
        changes={3}
        stale={false}
        revision="acceptance-1"
        refreshError={false}
        onRetry={() => {}}
      />
    </QueryClientProvider>,
  )

describe('StatusLine (defect 7)', () => {
  it('a long saved message keeps its whole text in the tooltip', () => {
    statusLog.push([
      { text: 'Saved in plan ' },
      { name: 'Expansion of the east building, second floor riser' },
      { text: ': 12 changes, the cables of both racks moved to the new HDF' },
    ])
    const html = render()
    expect(html).toContain(
      'title="Saved in plan Expansion of the east building, second floor riser: 12 changes, the cables of both racks moved to the new HDF"',
    )
    // The name inside has no tooltip of its own, so the whole message shows over it too.
    expect(html).not.toContain(
      'title="Expansion of the east building, second floor riser"',
    )
  })

  it('the message takes the free width: no spacer cell after the items', () => {
    const html = render({ id: 'p', name: 'Expansion', revision: 'r' })
    expect(html).not.toContain('status-fill')
    expect(html).toContain('class="status-message"')
  })
})

describe('StatusLine at a narrow width', () => {
  const css = readFileSync(
    join(process.cwd(), 'src/features/frame/statusline.css'),
    'utf8',
  )
  it('the message keeps a floor; the revision cell gives way and the plan’s name is cut', () => {
    const narrow =
      /@media \(max-width: 900px\) \{([^]*?)\n\}/.exec(css)?.[1] ?? ''
    expect(narrow).toMatch(/\.status-message \{[^}]*min-width: 33%/)
    expect(narrow).toMatch(/\.status-rev \{[^}]*display: none/)
    expect(narrow).toMatch(/\.status-plan \{[^}]*flex: 0 1 auto/)
  })
  it('the cells it hides are marked', () => {
    const html = render({ id: 'p', name: 'Expansion', revision: 'r' })
    expect(html).toContain('status-item status-rev')
    expect(html).toContain('status-item status-plan')
  })
})

describe('M7 the plan part says the draft’s approval state', () => {
  const at = (approval?: { state: 'requested' | 'sent_back' }) =>
    renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <StatusLine
          plan={{ id: 'p', name: 'Expansion', revision: 'r', approval }}
          changes={3}
          stale={false}
          revision="acceptance-1"
          refreshError={false}
          onRetry={() => {}}
        />
      </QueryClientProvider>,
    )
  it('Waiting for approval, Sent back, or nothing', () => {
    expect(at({ state: 'requested' })).toMatch(
      /data-testid="status-approval"[^>]*>Waiting for approval</,
    )
    expect(at({ state: 'sent_back' })).toMatch(
      /class="status-item status-warn"[^>]*data-testid="status-approval"[^>]*>Sent back</,
    )
    expect(at()).not.toContain('status-approval')
  })
  it('a sent-back line in the log is warn', () => {
    statusLog.push([{ text: 'Sent back by ' }, { name: 'Eden' }], 'warn')
    expect(at()).toMatch(/class="status-last status-warn"/)
  })
})
