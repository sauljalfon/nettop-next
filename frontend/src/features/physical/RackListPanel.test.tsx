import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import RackListPanel from './RackListPanel'
import type { RackListRow } from './rackList'

const rows: RackListRow[] = [
  {
    equipmentId: 'EDGE-22',
    unit: 'U39',
    name: 'EDGE-22',
    kind: 'switch',
    type: [{ text: 'Switch' }],
    ports: { used: 12, total: 48 },
    networkIds: ['A'],
  },
  {
    equipmentId: 'UPS-A03',
    unit: 'U1–2',
    name: 'UPS-A03',
    kind: 'rack_item',
    type: [{ text: 'UPS' }],
    ports: null,
    networkIds: [],
  },
]

describe('R6 the rack’s list', () => {
  const html = (list = rows) =>
    renderToStaticMarkup(
      <RackListPanel
        rows={list}
        hint="Click a unit to see it here. Double-click a unit to open its page."
        colors={new Map([['A', '#2f6fdb']])}
        networkNames={new Map([['A', 'Network A']])}
        onChoose={vi.fn()}
      />,
    )

  it('the head, the columns, the meter and its count, the dashes', () => {
    const h = html()
    expect(h).toContain('In this rack')
    expect(h).toContain('2 items, top unit first · a row chooses its unit')
    expect(
      [...h.matchAll(/<th scope="col"[^>]*>([^<]+)<\/th>/g)].map((m) => m[1]),
    ).toEqual(['Unit', 'Name', 'Type', 'Ports used', 'Network'])
    // Identity A: the kind's icon before the type.
    expect(h).toContain('rack-list-kind')
    expect(h).toContain('width:25%')
    expect(h).toContain('12 of 48')
    expect(h).toContain('Network A')
    // The UPS: no ports, no network.
    expect(h.match(/ports-faint/g)).toHaveLength(2)
    expect(h).toContain(
      'Click a unit to see it here. Double-click a unit to open its page.',
    )
  })

  it('one tab stop, on the first row', () => {
    const h = html()
    expect(h.match(/tabindex="0"/g)).toHaveLength(1)
    expect(h).toMatch(/data-unit-id="EDGE-22"[^]*?tabindex="0"/)
  })

  it('an empty rack: the head and the hint only', () => {
    const h = html([])
    expect(h).not.toContain('<table')
    expect(h).not.toContain('items,')
  })
})
