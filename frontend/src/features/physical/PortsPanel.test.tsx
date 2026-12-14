import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import PortsPanel from './PortsPanel'
import type { PortRow } from './portsTable'

const row = (n: number, cabled: boolean): PortRow => ({
  endpointId: `sw:p${n}`,
  port: [{ name: String(n) }],
  state: cabled ? 'cabled' : 'free',
  cable: cabled ? `c${n}` : null,
  far: cabled
    ? { name: [{ name: 'PANEL-A' }], port: [{ name: `${n} front` }] }
    : null,
  networkId: cabled ? 'A' : null,
  up: n === 1,
})

describe('R7 the ports table', () => {
  const html = (selected?: string) =>
    renderToStaticMarkup(
      <PortsPanel
        rows={[row(1, true), row(2, false), row(3, false)]}
        passive={false}
        selected={selected}
        onChoose={vi.fn()}
        colors={new Map([['A', '#2f6fdb']])}
        networkNames={new Map([['A', 'Network A']])}
      />,
    )

  it('the head counts the rows; the chosen jack marks its row', () => {
    const h = html('sw:p2')
    expect(h).toContain('3 · 1 cabled · 2 free · a row chooses its jack')
    expect(h).toMatch(/<tr class="selected" data-endpoint-id="sw:p2"/)
    expect(h.match(/aria-pressed="true"/g)).toHaveLength(1)
  })

  it('one tab stop: the chosen row, else the first', () => {
    expect(html('sw:p3').match(/tabindex="0"/g)).toHaveLength(1)
    expect(html('sw:p3')).toMatch(/data-endpoint-id="sw:p3"[^]*?tabindex="0"/)
    expect(html()).toMatch(/data-endpoint-id="sw:p1"[^]*?tabindex="0"/)
  })

  it('a free row says — for its cable, far end and network; the ↑ mark on a port that reaches up', () => {
    const h = html()
    expect(h.match(/>—</g)).toHaveLength(6)
    expect(h.match(/ports-up/g)).toHaveLength(1)
  })

  it('the ↑ chip has a spoken name; the table scrolls in its own box; a cable label is isolated', () => {
    const h = html()
    expect(h).toContain(
      '<span aria-hidden="true">↑</span><span class="sr-only">reaches an AGG or BB</span>',
    )
    expect(h).toContain('<div class="ports-box"><table class="tbl">')
    expect(h).toContain('<bdi>c1</bdi>')
  })

  it('an unknown far end leaves no dangling "·"', () => {
    const r = {
      ...row(1, true),
      far: { name: [{ text: 'gone:p9' }], port: [] },
    }
    const h = renderToStaticMarkup(
      <PortsPanel
        rows={[r]}
        passive={false}
        onChoose={vi.fn()}
        colors={new Map()}
        networkNames={new Map()}
      />,
    )
    expect(h).toContain('<td><b>gone:p9</b></td>')
    expect(h).not.toContain('ports-muted')
  })

  it('no rows: nothing', () => {
    expect(
      renderToStaticMarkup(
        <PortsPanel
          rows={[]}
          passive
          onChoose={vi.fn()}
          colors={new Map()}
          networkNames={new Map()}
        />,
      ),
    ).toBe('')
  })
})
