import type { Column } from './columns'
import type { Query } from './query'
import type { InventoryRow } from './rows'

/**
 * The columns with no value in any of `rows` (the list under the current
 * filters), which are hidden by default (D66 R8). Never the first column (the
 * name), and never one the sort, a pill or the grouping uses: Place uses Site,
 * Node and Rack. With no row listed nothing is judged empty.
 */
export function emptyColumns(
  rows: readonly InventoryRow[],
  columns: readonly Column[],
  query: Pick<Query, 'sort' | 'filters' | 'group'>,
): string[] {
  if (rows.length === 0) return []
  const used = new Set<string>([query.sort.key])
  for (const [key, values] of Object.entries(query.filters))
    if (values.length > 0) used.add(key)
  if (query.group) used.add(query.group)
  const keysOf = (c: Column) => c.sortKeys ?? [c.key]
  const has = (key: string) =>
    rows.some((r) => (r.values[key] ?? '').trim() !== '')
  return columns
    .filter(
      (c) =>
        !c.first &&
        !used.has(c.key) &&
        !keysOf(c).some((k) => used.has(k)) &&
        !keysOf(c).some(has),
    )
    .map((c) => c.key)
}

const andList = (words: readonly string[]) =>
  words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`

/**
 * The line under the table: "3 empty columns hidden. Show", or, shown, "Model,
 * Serial number and Status have no value in this list. Hide empty columns".
 * Nothing when no column is empty. Column labels are words, not names.
 */
export function emptyNote(
  labels: readonly string[],
  shown: boolean,
): { text: string; action: string } | undefined {
  const n = labels.length
  if (n === 0) return undefined
  if (shown)
    return {
      text: `${andList(labels)} ${n === 1 ? 'has' : 'have'} no value in this list.`,
      action: 'Hide empty columns',
    }
  return {
    text: `${n.toLocaleString('en')} empty column${n === 1 ? '' : 's'} hidden.`,
    action: 'Show',
  }
}
