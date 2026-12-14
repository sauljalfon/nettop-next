import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { OutlineRow } from './outline'
import TreeList from './TreeList'

const row = (
  key: string,
  level: number,
  name: OutlineRow['name'],
  rest: Partial<OutlineRow> = {},
): OutlineRow => ({
  key,
  kind: 'card',
  level,
  name,
  marks: [],
  expandable: false,
  ids: [],
  proposed: false,
  ...rest,
})

const rows: OutlineRow[] = [
  row('BB1', 1, [{ name: 'BB1' }], { kind: 'top', expandable: true }),
  row(
    'frame:A3+A8',
    2,
    [{ name: 'AGG-03' }, { text: ' and ' }, { name: 'AGG-08' }],
    {
      kind: 'frame',
      expandable: true,
      parentKey: 'BB1',
      marks: ['no BB'],
    },
  ),
  row('A3+A8|n1', 3, [{ name: 'אולם-מזרחי' }], {
    expandable: true,
    parentKey: 'frame:A3+A8',
    proposed: true,
  }),
  row('S1', 4, [{ name: 'EDGE-17' }], {
    kind: 'switch',
    parentKey: 'A3+A8|n1',
    marks: ['no uplink'],
  }),
  row('frame:none', 1, [{ text: 'No AGG' }], { kind: 'frame' }),
]

function draw(props: Partial<Parameters<typeof TreeList>[0]> = {}) {
  return renderToStaticMarkup(
    <TreeList
      label="Network A as a list"
      rows={rows}
      isOpen={(r) => r.kind !== 'card'}
      onOpen={() => undefined}
      onSelect={() => undefined}
      selectedKeys={[]}
      {...props}
    />,
  )
}
const items = (html: string) =>
  [...html.matchAll(/<div[^>]*role="treeitem"[^>]*>/g)].map((m) => m[0])
const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`${name}="([^"]*)"`))?.[1]

describe('TreeList: the APG tree of the outline', () => {
  it('is one tree with a treeitem per shown row, each with its level', () => {
    const html = draw()
    expect(html).toContain('role="tree"')
    expect(html).toContain('aria-label="Network A as a list"')
    const all = items(html)
    // The card is closed: its switch is not shown.
    expect(all.map((t) => attr(t, 'data-row-key'))).toEqual([
      'BB1',
      'frame:A3+A8',
      'A3+A8|n1',
      'frame:none',
    ])
    expect(all.map((t) => attr(t, 'aria-level'))).toEqual(['1', '2', '3', '1'])
  })

  it('says open or closed only on a row that opens', () => {
    const all = items(draw())
    expect(all.map((t) => attr(t, 'aria-expanded'))).toEqual([
      'true',
      'true',
      'false',
      undefined,
    ])
  })

  it('has one tab stop: the selected row, else the first', () => {
    const tabs = (html: string) => items(html).map((t) => attr(t, 'tabindex'))
    expect(tabs(draw())).toEqual(['0', '-1', '-1', '-1'])
    const html = draw({ selectedKeys: ['A3+A8|n1'] })
    expect(tabs(html)).toEqual(['-1', '-1', '0', '-1'])
    expect(items(html).map((t) => attr(t, 'aria-selected'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ])
  })

  it('keeps the names as pieces in bdi and the marks in the tree’s words', () => {
    const html = draw({ isOpen: () => true })
    expect(html).toContain(
      '<bdi dir="auto" title="AGG-03" class="name-plain">AGG-03</bdi> and <bdi',
    )
    expect(html).toContain('>אולם-מזרחי</bdi>')
    expect(html).toContain('>no BB</span>')
    expect(html).toContain('>no uplink</span>')
    expect(html).toContain('No AGG')
    // A proposed row: its dashed underline and the demo's word.
    expect(items(html)[2]).toContain('data-proposed="true"')
    expect(html).toContain('<span class="tree-list-meta">proposed</span>')
    expect(html.match(/tree-list-meta/g)).toHaveLength(1)
  })

  it('a node row with other networks says so after its marks, the network’s name a piece', () => {
    const also = [
      [{ text: 'Also on ' }, { name: 'Network B' }, { text: ': 1 switch' }],
    ]
    const html = draw({
      isOpen: () => true,
      rows: rows.map((r) => (r.key === 'A3+A8|n1' ? { ...r, also } : r)),
    })
    expect(html).toMatch(
      /<span class="tree-list-meta tree-list-also">Also on <bdi[^>]*>Network B<\/bdi>: 1 switch<\/span>/,
    )
  })

  it('lights every copy of the selection', () => {
    const html = draw({ selectedKeys: ['BB1', 'frame:none'] })
    expect(items(html).map((t) => attr(t, 'aria-selected'))).toEqual([
      'true',
      'false',
      'false',
      'true',
    ])
    // One tab stop still: the first of them.
    expect(items(html).map((t) => attr(t, 'tabindex'))).toEqual([
      '0',
      '-1',
      '-1',
      '-1',
    ])
  })
})
