import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import {
  batchText,
  hiddenSelected,
  selectAllMatching,
  selectionLine,
} from './selection'

/** D64 call 6: Select all N matching, the hidden count and the batch bar. */
const rows = (n: number, prefix = 'r') =>
  Array.from({ length: n }, (_, i) => ({ key: `${prefix}${i}` }))
const keys = (rs: readonly { key: string }[]) => rs.map((r) => r.key)

describe('selectAllMatching', () => {
  it('selects every matching row up to the bulk limit of 500', () => {
    const r = selectAllMatching(rows(412))
    expect(r).toEqual({ ok: true, keys: keys(rows(412)) })
    expect(selectAllMatching(rows(500)).ok).toBe(true)
  })

  it('refuses above 500 and says why, in words', () => {
    const r = selectAllMatching(rows(612))
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(piecesText(r.reason)).toBe(
      '612 match; a batch is up to 500. Narrow the filters.',
    )
  })

  it('takes another limit', () => {
    expect(selectAllMatching(rows(3), 2).ok).toBe(false)
  })
})

describe('hiddenSelected', () => {
  it('counts the ticked rows the filters hide', () => {
    const selected = new Set(['a', 'b', 'c', 'd'])
    expect(hiddenSelected(selected, new Set(['a', 'x']))).toBe(3)
    expect(hiddenSelected(selected, new Set(['a', 'b', 'c', 'd']))).toBe(0)
  })

  it('leaves out keys of rows that no longer exist at all', () => {
    const selected = new Set(['a', 'b', 'gone'])
    expect(
      hiddenSelected(selected, new Set(['a']), new Set(['a', 'b', 'c'])),
    ).toBe(1)
  })
})

describe('selectionLine (the line above the table)', () => {
  const page = keys(rows(50))
  const matching = rows(412)

  it('says nothing until every row on the page is ticked', () => {
    expect(
      selectionLine({ page, matching, selected: new Set(page.slice(1)) }),
    ).toBeNull()
  })

  it('offers Select all N matching once the page is ticked', () => {
    const line = selectionLine({ page, matching, selected: new Set(page) })!
    expect(piecesText(line.text)).toBe('All 50 on this page are selected.')
    expect(line.action).toEqual({
      kind: 'all',
      label: 'Select all 412 matching',
    })
  })

  it('keeps the link off above 500, with the reason as its words', () => {
    const line = selectionLine({
      page,
      matching: rows(612),
      selected: new Set(page),
    })!
    expect(line.action).toEqual({
      kind: 'all',
      label: '612 match; a batch is up to 500. Narrow the filters.',
      disabled: true,
    })
  })

  it('says when all matching are selected, with Clear', () => {
    const line = selectionLine({
      page,
      matching,
      selected: new Set(keys(matching)),
    })!
    expect(piecesText(line.text)).toBe('All 412 matching are selected.')
    expect(line.action).toEqual({ kind: 'clear', label: 'Clear selection' })
  })

  it('says nothing when the page already lists every match (one page, or grouped)', () => {
    const one = keys(rows(12))
    expect(
      selectionLine({ page: one, matching: rows(12), selected: new Set(one) }),
    ).toBeNull()
  })

  it('a filter change never grows the selection: a wider result is not "all selected"', () => {
    // 412 were selected; the filter is widened to 462 matches.
    const selected = new Set(keys(matching))
    const wider = [...matching, ...rows(50, 'w')]
    const line = selectionLine({ page, matching: wider, selected })!
    expect(piecesText(line.text)).toBe('All 50 on this page are selected.')
    expect(line.action?.label).toBe('Select all 462 matching')
    expect(selected.size).toBe(412)
  })
})

describe('batchText (the batch bar)', () => {
  it('reads "2 selected" and adds the hidden count when there is one', () => {
    expect(batchText(2, 0)).toEqual({ count: '2 selected' })
    expect(batchText(2, 3)).toEqual({
      count: '2 selected',
      hidden: '(3 more hidden by filters)',
    })
    expect(batchText(1234, 1).count).toBe('1,234 selected')
  })
})
