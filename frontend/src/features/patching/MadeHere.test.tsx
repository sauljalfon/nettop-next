import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import MadeHere, { type MadeRow, type PreviewRow } from './MadeHere'

const made: MadeRow[] = [
  {
    key: 'c1',
    from: 'Port 9',
    to: '9 · Front',
    label: 'cable-p101',
    ends: ['a:9', 'b:9'],
  },
  {
    key: 'c2',
    from: 'Port 10',
    to: '10 · Front',
    label: 'cable-p102',
    ends: ['a:10', 'b:10'],
  },
]
const previews: PreviewRow[] = [
  {
    key: 'p1',
    n: 1,
    from: 'Port 11',
    to: '11 · Front',
    ends: ['a:11', 'b:11'],
  },
  {
    key: 'p2',
    n: 2,
    from: 'Port 12',
    to: '12 · Front',
    ends: ['a:12', 'b:12'],
    problem: [{ name: 'PANEL-A' }, { text: ' 12 · Front is already cabled' }],
  },
]
const props = {
  made,
  previews: [] as PreviewRow[],
  range: false,
  canUndo: true,
  onUndo: () => undefined,
  onPoint: () => undefined,
}
const rows = (html: string) =>
  [...html.matchAll(/<tr[^>]*data-row="([^"]+)"/g)].map((m) => m[1])

/** Every element in a tree that MadeHere returns (it uses no hooks, so it can be called). */
function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements)
  if (!isValidElement(node)) return []
  const el = node as ReactElement<Record<string, unknown>>
  return [el, ...elements(el.props.children as ReactNode)]
}

describe('R1 Made here: a table under the faces', () => {
  it('lists the cables made here newest first, with the caption count', () => {
    const html = renderToStaticMarkup(<MadeHere {...props} />)
    expect(html).toContain('Made here (2)')
    expect(rows(html)).toEqual(['c2', 'c1'])
    expect(html).toContain('cable-p102')
    expect(html).toContain(
      'Saved to the plan at once; each is also in Changes. Point at a row to see its two jacks.',
    )
  })

  it('puts the Range preview rows before the made rows, a blocked one with its reason', () => {
    const html = renderToStaticMarkup(
      <MadeHere {...props} range previews={previews} />,
    )
    expect(rows(html)).toEqual(['p1', 'p2', 'c2', 'c1'])
    expect(html).toContain(
      'Dashed rows are a preview: nothing is saved until Connect. Saved to the plan at once',
    )
    expect(html).toMatch(/data-row="p1"[^>]*>.*?⇢.*?preview<\/td>/)
    expect(html).toMatch(/data-row="p2"[^>]*data-blocked="true"/)
    expect(html).toContain('is already cabled')
    // Each preview row says its pair number, as the jacks' badges do.
    expect(html).toMatch(
      /data-row="p2"[^>]*><td><span class="pair-n">2\. <\/span>Port 12/,
    )
  })

  it('says Nothing yet. when there is nothing', () => {
    const html = renderToStaticMarkup(<MadeHere {...props} made={[]} />)
    expect(html).toContain('Made here (0)')
    expect(html).toContain('Nothing yet.')
  })

  it('a row’s Undo calls the undo action with that row', () => {
    const onUndo = vi.fn()
    const tree = MadeHere({ ...props, onUndo })
    const undo = elements(tree).filter(
      (e) => e.type === 'button' && e.props['data-undo'] !== undefined,
    )
    expect(undo.map((b) => b.props['data-undo'])).toEqual(['c2', 'c1'])
    expect(undo[1].props['aria-label']).toBe('Undo Port 9 → 9 · Front')
    ;(undo[1].props.onClick as () => void)()
    expect(onUndo).toHaveBeenCalledWith('c1')
  })

  it('pointing at a row names its two jacks; leaving clears them', () => {
    const onPoint = vi.fn()
    const tree = MadeHere({ ...props, onPoint })
    const row = elements(tree).find((e) => e.props['data-row'] === 'c1')!
    ;(row.props.onMouseEnter as () => void)()
    expect(onPoint).toHaveBeenLastCalledWith(['a:9', 'b:9'])
    ;(row.props.onMouseLeave as () => void)()
    expect(onPoint).toHaveBeenLastCalledWith(undefined)
  })

  it('focusing into a row (its Undo) lights its two jacks; leaving it clears them', () => {
    const onPoint = vi.fn()
    const tree = MadeHere({ ...props, onPoint })
    const row = elements(tree).find((e) => e.props['data-row'] === 'c2')!
    ;(row.props.onFocus as () => void)()
    expect(onPoint).toHaveBeenLastCalledWith(['a:10', 'b:10'])
    ;(row.props.onBlur as () => void)()
    expect(onPoint).toHaveBeenLastCalledWith(undefined)
  })
})
