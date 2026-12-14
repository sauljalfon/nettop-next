import type { TextPiece } from '../../shared/textPieces'
import { BULK_MAX } from './bulkEdit'

/**
 * Select all N matching, the rows a filter hides and the batch bar's words
 * (D64 call 6). The selection is a set of row keys: a filter change never adds
 * a key, so a wider result never grows it; a narrower one leaves keys hidden,
 * and the batch bar says how many.
 */

const count = (n: number) => n.toLocaleString('en')

/** Why Select all N matching is off: more rows match than one batch takes. */
const tooMany = (n: number, max: number) =>
  `${count(n)} match; a batch is up to ${count(max)}. Narrow the filters.`

/** Every matching row's key, or why not: a batch is up to `max` rows. */
export function selectAllMatching(
  rows: readonly { key: string }[],
  max = BULK_MAX,
): { ok: true; keys: string[] } | { ok: false; reason: TextPiece[] } {
  if (rows.length > max)
    return { ok: false, reason: [{ text: tooMany(rows.length, max) }] }
  return { ok: true, keys: rows.map((r) => r.key) }
}

/**
 * How many ticked rows the filters hide: selected keys not among `shown`.
 * With `exists`, a key whose row is gone altogether is not counted.
 */
export function hiddenSelected(
  selected: ReadonlySet<string>,
  shown: ReadonlySet<string>,
  exists?: ReadonlySet<string>,
): number {
  let n = 0
  for (const key of selected)
    if (!shown.has(key) && (!exists || exists.has(key))) n++
  return n
}

export interface SelectionLine {
  text: TextPiece[]
  /** Select all N matching (off above the limit, its words the reason), or Clear selection. */
  action?: { kind: 'all' | 'clear'; label: string; disabled?: true }
}

/**
 * The line above the table once every row of the page is ticked. Nothing when
 * the page already lists every match (one page, or grouped).
 */
export function selectionLine({
  page,
  matching,
  selected,
  max = BULK_MAX,
}: {
  page: readonly string[]
  matching: readonly { key: string }[]
  selected: ReadonlySet<string>
  max?: number
}): SelectionLine | null {
  const n = matching.length
  if (page.length === 0 || n <= page.length) return null
  if (matching.every((r) => selected.has(r.key)))
    return {
      text: [{ text: `All ${count(n)} matching are selected.` }],
      action: { kind: 'clear', label: 'Clear selection' },
    }
  if (!page.every((k) => selected.has(k))) return null
  return {
    text: [{ text: `All ${count(page.length)} on this page are selected.` }],
    action:
      n > max
        ? { kind: 'all', label: tooMany(n, max), disabled: true }
        : { kind: 'all', label: `Select all ${count(n)} matching` },
  }
}

/** The batch bar's words: "2 selected", and "(3 more hidden by filters)" when some are. */
export function batchText(
  selected: number,
  hidden: number,
): { count: string; hidden?: string } {
  return {
    count: `${count(selected)} selected`,
    ...(hidden > 0
      ? { hidden: `(${count(hidden)} more hidden by filters)` }
      : {}),
  }
}
