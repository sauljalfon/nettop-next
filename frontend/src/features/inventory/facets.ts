import type { TextPiece } from '../../shared/textPieces'
import { hasNetworkPill, type InventoryList } from './columns'
import { filterRows, matchValues, valueOptions, type Query } from './query'
import type { InventoryRow } from './rows'

/** One value of a picker: its text and how many rows it keeps. */
export interface Facet {
  value: string
  label: TextPiece[]
  count: number
}

/** A value's words: a name as its own piece, the empty value in words. */
const labelOf = (value: string, text: string): TextPiece[] =>
  value === '' ? [{ text }] : [{ name: text }]

/**
 * Each value of one column with its count of rows under every other filter,
 * the search and the header's network; the column's own filter is left out (so
 * the picker shows what each value would keep), and so is the header's network
 * when the column is Network itself. Every value of the list is listed: those
 * with no row are last; within each part the table's order, the empty value last.
 */
export function facetCounts(
  rows: readonly InventoryRow[],
  list: InventoryList,
  query: Pick<Query, 'search' | 'filters'>,
  column: string,
  networkId?: string,
): Facet[] {
  const { [column]: _own, ...filters } = query.filters
  if (
    networkId !== undefined &&
    column !== 'net' &&
    hasNetworkPill(list) &&
    !filters.net?.length
  )
    filters.net = [networkId]
  const counts = new Map<string, number>()
  for (const row of filterRows(rows, list, query.search, filters))
    for (const v of new Set(matchValues(row, column)))
      counts.set(v, (counts.get(v) ?? 0) + 1)
  const all = valueOptions(rows, list, column).map((o) => ({
    value: o.value,
    label: labelOf(o.value, o.text),
    count: counts.get(o.value) ?? 0,
  }))
  return [...all.filter((f) => f.count > 0), ...all.filter((f) => !f.count)]
}

/**
 * A pill's words: "Site: Main Campus", with "+1" for each further value; the
 * label alone while a new pill's picker is open with nothing chosen.
 */
export function pillText(
  label: string,
  values: readonly { value: string; text: string }[],
): TextPiece[] {
  if (values.length === 0) return [{ text: label }]
  const [first] = values
  const pieces: TextPiece[] = [
    { text: `${label}: ` },
    ...labelOf(first.value, first.text),
  ]
  if (values.length > 1) pieces.push({ text: ` +${values.length - 1}` })
  return pieces
}

/**
 * The query a list shows when it is opened under the header's network, as the
 * session does (D37): the header's network replaces the list's own; with none,
 * only a choice of several networks stays.
 */
function underHeader(
  query: Query,
  networkId: string | undefined,
): Pick<Query, 'search' | 'filters'> {
  const { net, ...rest } = query.filters
  const filters =
    networkId !== undefined
      ? { ...rest, net: [networkId] }
      : (net?.length ?? 0) > 1
        ? query.filters
        : rest
  return { search: query.search, filters }
}

/**
 * The list menu's counts: each list's rows under its own filters and the
 * header's network ("Counts follow Network A and the filters."). The list shown
 * is counted as it is, so its count is the "Showing … of N" total.
 */
export function menuCounts(
  rowsOf: (list: InventoryList) => readonly InventoryRow[],
  lists: Record<InventoryList, Query>,
  current: InventoryList,
  networkId: string | undefined,
): Record<InventoryList, number> {
  const out = {} as Record<InventoryList, number>
  for (const list of Object.keys(lists) as InventoryList[]) {
    const q =
      list === current ? lists[list] : underHeader(lists[list], networkId)
    out[list] = filterRows(rowsOf(list), list, q.search, q.filters).length
  }
  return out
}
