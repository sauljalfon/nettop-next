import type { TextPiece } from '../../shared/textPieces'
import {
  GROUPS,
  PILLS,
  COLUMNS,
  columnOf,
  defaultSort,
  hasNetworkPill,
  sortable,
  type InventoryList,
} from './columns'
import type { Sort } from './query'

/** A list with its search, pills, sort, group and hidden columns, under a name. */
export interface SavedView {
  name: string
  list: InventoryList
  search: string
  filters: Record<string, string[]>
  sort: Sort
  group?: string
  hidden: string[]
}

/** The one localStorage key the views live under. */
export const VIEWS_KEY = 'net-top-next.inventory-views'
const LISTS = Object.keys(COLUMNS) as InventoryList[]

const isStrings = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string')

/** A stored entry of the right shape, else undefined. */
function parse(raw: unknown): SavedView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const v = raw as Record<string, unknown>
  const sort = v.sort as Partial<Sort> | undefined
  const filters = v.filters as Record<string, unknown> | undefined
  if (
    typeof v.name !== 'string' ||
    !v.name.trim() ||
    !LISTS.includes(v.list as InventoryList) ||
    typeof v.search !== 'string' ||
    !filters ||
    typeof filters !== 'object' ||
    !Object.values(filters).every(isStrings) ||
    typeof sort?.key !== 'string' ||
    (sort.dir !== 1 && sort.dir !== -1) ||
    !isStrings(v.hidden) ||
    (v.group !== undefined && typeof v.group !== 'string')
  )
    return undefined
  return {
    name: v.name,
    list: v.list as InventoryList,
    search: v.search,
    filters: filters as Record<string, string[]>,
    sort: { key: sort.key, dir: sort.dir },
    ...(v.group === undefined ? {} : { group: v.group }),
    hidden: v.hidden,
  }
}

export interface SavedViews {
  /** The views in the order saved; the same array until something changes. */
  list(): readonly SavedView[]
  /** Replaces a view of the same name. Returns why it could not save, if so. */
  save(view: SavedView): string | undefined
  /** Update "X": the named view takes this view's list, filters, sort, group and columns, in its place. */
  update(name: string, view: SavedView): string | undefined
  remove(name: string): void
  subscribe(listener: () => void): () => void
}

/**
 * The views kept in this browser. Every storage read and write is guarded: when
 * the storage is blocked or full the views live for the session only.
 */
export function createSavedViews(
  getStorage: () => Storage = () => localStorage,
): SavedViews {
  let views: readonly SavedView[] = (() => {
    try {
      const data: unknown = JSON.parse(getStorage().getItem(VIEWS_KEY) ?? '[]')
      return Array.isArray(data)
        ? data.flatMap((x) => {
            const v = parse(x)
            return v ? [v] : []
          })
        : []
    } catch {
      return []
    }
  })()
  const listeners = new Set<() => void>()
  const set = (next: readonly SavedView[]) => {
    views = next
    try {
      getStorage().setItem(VIEWS_KEY, JSON.stringify(next))
    } catch {
      // Blocked or full: the views stay for this session.
    }
    for (const l of listeners) l()
  }
  return {
    list: () => views,
    save(view) {
      const name = view.name.trim()
      if (!name) return 'Name the view'
      const saved = { ...view, name }
      set(
        views.some((v) => v.name === name)
          ? views.map((v) => (v.name === name ? saved : v))
          : [...views, saved],
      )
      return undefined
    },
    update(name, view) {
      if (!views.some((v) => v.name === name))
        return 'That saved view no longer exists.'
      set(views.map((v) => (v.name === name ? { ...view, name } : v)))
      return undefined
    },
    remove: (name) => set(views.filter((v) => v.name !== name)),
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

/** The views of the running app. */
export const savedViews = createSavedViews()

/** What opening a view left out because it no longer exists. */
export type Dropped =
  | { kind: 'column' | 'pill' | 'sort' | 'group'; key: string }
  | { kind: 'value'; key: string; value: string }

/**
 * A view as it can be opened now: columns, pills, values, sort and group that
 * no longer exist are dropped (and named in `dropped`). `valuesOf` gives a
 * pill's current values for the view's list. `networkIds` are the networks
 * that exist: a removed one is dropped from the Network pill, and a pill left
 * with none opens on the first network (D54).
 */
export function resolveView(
  view: SavedView,
  valuesOf: (key: string) => readonly string[] | undefined,
  networkIds?: readonly string[],
): { view: SavedView; dropped: Dropped[]; notice?: string } {
  const { list } = view
  const dropped: Dropped[] = []
  // The Equipment list's Kind became Type (2b): a view that used Kind opens
  // without it and the status line says so (`notice`), not the generic list.
  const kind = (key: string) => list === 'equipment' && key === 'kind'
  let usedKind = false
  const hidden = view.hidden.filter((key) => {
    if (kind(key)) {
      usedKind = true
      return false
    }
    const ok = !!columnOf(list, key) && !columnOf(list, key)?.first
    if (!ok) dropped.push({ kind: 'column', key })
    return ok
  })
  const pills = new Set(PILLS[list].map(([key]) => key))
  const filters: Record<string, string[]> = {}
  for (const [key, chosen] of Object.entries(view.filters)) {
    if (kind(key)) {
      usedKind = true
      continue
    }
    // A list with no Network pill follows no network: an old stored one goes quietly.
    if (key === 'net' && !pills.has(key)) continue
    if (!pills.has(key)) {
      dropped.push({ kind: 'pill', key })
      continue
    }
    const known = new Set(
      key === 'net' && networkIds ? networkIds : (valuesOf(key) ?? []),
    )
    const kept = chosen.filter((v) => known.has(v))
    for (const v of chosen)
      if (!known.has(v)) dropped.push({ kind: 'value', key, value: v })
    if (kept.length > 0) filters[key] = kept
    else if (key === 'net' && networkIds?.length) filters[key] = [networkIds[0]]
  }
  const sortOk =
    !!columnOf(list, view.sort.key) && sortable(list, view.sort.key)
  if (!sortOk)
    if (kind(view.sort.key)) usedKind = true
    else dropped.push({ kind: 'sort', key: view.sort.key })
  const groupOk =
    view.group === undefined || GROUPS[list].some(([key]) => key === view.group)
  if (!groupOk)
    if (kind(view.group!)) usedKind = true
    else dropped.push({ kind: 'group', key: view.group! })
  return {
    view: {
      ...view,
      filters,
      hidden,
      sort: sortOk ? view.sort : defaultSort(list),
      ...(groupOk ? {} : { group: undefined }),
    },
    dropped,
    ...(usedKind ? { notice: KIND_DROPPED } : {}),
  }
}

/** The view without its Kind items (equipment list only); written back so the notice shows once. */
export function withoutKind(view: SavedView): SavedView {
  if (view.list !== 'equipment') return view
  const { kind: _kind, ...filters } = view.filters
  return {
    ...view,
    filters,
    hidden: view.hidden.filter((k) => k !== 'kind'),
    sort: view.sort.key === 'kind' ? defaultSort('equipment') : view.sort,
    ...(view.group === 'kind' ? { group: undefined } : {}),
  }
}

/** What the status line says when a saved view's Kind filter, column, sort or group is dropped. */
export const KIND_DROPPED = "A saved view's Kind filter was dropped: use Type"

/** A view's comparable form: empty pills, value and column order, and a network on a list with no Network pill do not count. */
function comparable(v: SavedView) {
  const filters = Object.entries(v.filters)
    .filter(
      ([key, values]) =>
        values.length > 0 && (key !== 'net' || hasNetworkPill(v.list)),
    )
    .map(([key, values]) => [key, [...values].sort()] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return JSON.stringify([
    v.list,
    v.search,
    filters,
    v.sort.key,
    v.sort.dir,
    v.group ?? '',
    [...v.hidden].sort(),
  ])
}

/** Whether the page still shows the saved view, or it has "· changed" (D64 call 5). */
export function viewState(
  current: SavedView,
  saved: SavedView,
): 'same' | 'changed' {
  return comparable(current) === comparable(saved) ? 'same' : 'changed'
}

/** Save as new… under a name that exists asks first: "Replace the saved view "X"?". */
export function replaceQuestion(
  name: string,
  views: readonly SavedView[],
): TextPiece[] | undefined {
  const trimmed = name.trim()
  if (!views.some((v) => v.name === trimmed)) return undefined
  return [
    { text: 'Replace the saved view "' },
    { name: trimmed },
    { text: '"?' },
  ]
}

/** A column's or pill's words on this list; the stored key when it no longer has any. */
function labelOf(list: InventoryList, key: string): string {
  return (
    PILLS[list].find(([k]) => k === key)?.[1] ??
    columnOf(list, key)?.label ??
    key
  )
}

/**
 * The note after opening a view that left something out (INV-34): column and
 * pill words, and each value as its own name, never the stored keys.
 */
export function viewNote(
  dropped: readonly Dropped[],
  list: InventoryList,
): TextPiece[] {
  if (dropped.length === 0) return []
  const items = dropped.map((d): TextPiece[] => {
    const label = labelOf(list, d.key)
    switch (d.kind) {
      case 'column':
        return [{ text: `the column ${label}` }]
      case 'pill':
        return [{ text: `the filter ${label}` }]
      case 'sort':
        return [{ text: `sorting by ${label}` }]
      case 'group':
        return [{ text: `grouping by ${label}` }]
      case 'value':
        if (d.key === 'net') return [{ text: `${label}: a removed network` }]
        if (d.value === '') return [{ text: `${label}: (empty)` }]
        return [{ text: `${label}: ` }, { name: d.value }]
    }
  })
  return [
    { text: 'Left out because they no longer exist: ' },
    ...items.flatMap((item, i) => (i === 0 ? item : [{ text: ', ' }, ...item])),
    { text: '.' },
  ]
}
