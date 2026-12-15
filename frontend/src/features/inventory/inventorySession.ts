import {
  COLUMNS,
  DEFAULT_HIDDEN,
  columnOf,
  defaultSort,
  hasNetworkPill,
  sortable,
  type InventoryList,
} from './columns'
import type { Query } from './query'
import type { SavedView } from './savedViews'

/** One list's query plus its selected row keys. */
export interface ListState extends Query {
  selected: ReadonlySet<string>
}

export interface InventorySnapshot {
  list: InventoryList
  lists: Record<InventoryList, ListState>
  /** Hidden column keys per list: they stay when the list changes. */
  hidden: Record<InventoryList, ReadonlySet<string>>
  /** Columns ticked in Edit columns per list: never hidden as empty (D66 R8). */
  ticked: Record<InventoryList, ReadonlySet<string>>
  /** Per list: the empty columns are shown (Show under the table); hidden by default. */
  showEmpty: Record<InventoryList, boolean>
}

/**
 * Session-only state of the inventory page: the current list, each list's
 * query and selection, and the hidden columns. It lives outside the Workspace
 * (like physicalSession), so switching view or Installed/Plan keeps it, and
 * nothing here is persisted. `getSnapshot` returns a new object on every
 * change, so it works as a store snapshot.
 */
export interface InventorySession {
  getSnapshot(): InventorySnapshot
  subscribe(listener: () => void): () => void
  /**
   * Shows a list. A list shown before keeps its query and selection (INV-04),
   * its Network pill following the header's network; one shown for the first
   * time starts with the defaults and the header's network.
   */
  setList(list: InventoryList): void
  /** The Ports list with only this equipment. */
  openPorts(equipmentName: string): void
  /** The Cables list with only this cable, selected (the cable card's Go to cable, D52). */
  openCable(linkId: string): void
  setSearch(search: string): void
  /** An empty array removes the pill. */
  setFilter(key: string, values: string[]): void
  /** Sets or clears the Network pill of the current list (D37). */
  setHeaderNetwork(id: string | undefined): void
  /** The header's network as the session holds it (none after a view of several): what the list menu counts by. */
  headerNetwork(): string | undefined
  /** The single chosen network ID, undefined for none, 'many' for several. */
  networkOfPill(): string | undefined | 'many'
  /** The same key flips the direction; a new key sorts ascending. */
  sortBy(key: string): void
  setGroup(key: string | undefined): void
  toggleCollapsed(value: string): void
  setPage(page: number): void
  toggleSelected(key: string): void
  setSelected(keys: readonly string[], on: boolean): void
  /** How many selected keys of the current list are still among these rows. */
  selectedIn(rows: readonly { key: string }[]): number
  /** Clears the search and every pill, the network included. */
  resetFilters(): void
  /** The first column cannot be hidden. */
  toggleColumn(list: InventoryList, key: string): void
  /**
   * Edit columns: ticks (shows, and never hides as empty) or unticks (hides) a
   * column. The first column cannot be hidden.
   */
  setColumn(list: InventoryList, key: string, on: boolean): void
  /** Shows or hides the list's empty columns (the line under the table). */
  setShowEmpty(list: InventoryList, on: boolean): void
  /**
   * Installed or a plan is shown. The Work list is for a plan: when the
   * context becomes Installed a session on it falls back to Equipment.
   */
  setContext(context: 'installed' | 'planned'): void
  /** The current list's query and the list's hidden columns, as a view to save. */
  viewOf(name: string): SavedView
  /**
   * Shows the view: its list, query and hidden columns, and its Network pill as
   * the header's network (D37; read it with networkOfPill). A view of the Work
   * list cannot be opened in Installed.
   */
  openView(view: SavedView): { ok: true } | { ok: false; reason: string }
}

const LISTS = Object.keys(COLUMNS) as InventoryList[]

const perList = <T>(make: (list: InventoryList) => T) =>
  Object.fromEntries(
    LISTS.map((list) => [list, make(list)]),
  ) as unknown as Record<InventoryList, T>

const WORK_NEEDS_PLAN = 'Switch to a plan to open the Work list'

const fresh = (list: InventoryList): ListState => ({
  search: '',
  filters: {},
  sort: defaultSort(list),
  collapsed: new Set(),
  page: 1,
  selected: new Set(),
})

/**
 * A list's filters when it is shown again under the header's network (D37), the
 * one rule for setList and the list menu's counts: the header and the Network
 * pill are one choice, so the header's network replaces the list's own; with
 * none, only a choice of several networks stays (it is the pill's own). A list
 * with no Network pill never holds one.
 */
export function underHeader(
  list: InventoryList,
  filters: Query['filters'],
  header: string | undefined,
): Query['filters'] {
  const { net, ...rest } = filters
  if (!hasNetworkPill(list)) return rest
  if (header !== undefined) return { ...rest, net: [header] }
  return (net?.length ?? 0) > 1 ? filters : rest
}

export function createInventorySession(): InventorySession {
  let state: InventorySnapshot = {
    list: 'equipment',
    lists: Object.fromEntries(
      LISTS.map((list) => [list, fresh(list)]),
    ) as Record<InventoryList, ListState>,
    hidden: perList((list) => new Set(DEFAULT_HIDDEN[list])),
    ticked: perList(() => new Set<string>()),
    showEmpty: perList(() => false),
  }
  let installed = false
  /** The header's network: a list shown afresh starts with it (D37). */
  let header: string | undefined
  /** The lists shown so far: the first start is the default list. */
  const visited = new Set<InventoryList>(['equipment'])
  const listeners = new Set<() => void>()
  const set = (next: InventorySnapshot) => {
    state = next
    for (const listener of listeners) listener()
  }
  /** Changes the current list's state. */
  const edit = (change: (q: ListState) => ListState) =>
    set({
      ...state,
      lists: { ...state.lists, [state.list]: change(state.lists[state.list]) },
    })
  /** A change to what is listed starts again at page 1. */
  const filtered = (q: ListState, filters: Record<string, string[]>) => ({
    ...q,
    filters,
    page: 1,
  })
  const withFilter = (q: ListState, key: string, values: string[]) => {
    const { [key]: _old, ...rest } = q.filters
    return filtered(q, values.length ? { ...rest, [key]: values } : rest)
  }
  const toggled = (set_: ReadonlySet<string>, value: string) => {
    const next = new Set(set_)
    if (!next.delete(value)) next.add(value)
    return next
  }
  /** The state with a column hidden or shown; hiding it drops a sort or group on it. */
  const withColumn = (
    from: InventorySnapshot,
    list: InventoryList,
    key: string,
    hide: boolean,
  ): InventorySnapshot => {
    if (from.hidden[list].has(key) === hide) return from
    const hidden = toggled(from.hidden[list], key)
    const q = from.lists[list]
    return {
      ...from,
      hidden: { ...from.hidden, [list]: hidden },
      lists:
        hide && (q.sort.key === key || q.group === key)
          ? {
              ...from.lists,
              [list]: {
                ...q,
                sort: q.sort.key === key ? defaultSort(list) : q.sort,
                group: q.group === key ? undefined : q.group,
              },
            }
          : from.lists,
    }
  }

  const session: InventorySession = {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    setList(list) {
      if (list === 'work' && installed) return
      if (visited.has(list)) {
        const q = state.lists[list]
        const filters = underHeader(list, q.filters, header)
        set({
          ...state,
          list,
          lists: { ...state.lists, [list]: { ...q, filters } },
        })
        return
      }
      visited.add(list)
      set({
        ...state,
        list,
        lists: {
          ...state.lists,
          [list]: {
            ...fresh(list),
            filters:
              header === undefined || !hasNetworkPill(list)
                ? {}
                : { net: [header] },
          },
        },
      })
    },
    openPorts: (equipmentName) => {
      visited.add('ports')
      set({
        ...state,
        list: 'ports',
        lists: {
          ...state.lists,
          ports: { ...fresh('ports'), filters: { equipment: [equipmentName] } },
        },
      })
    },
    openCable: (linkId) => {
      visited.add('cables')
      set({
        ...state,
        list: 'cables',
        lists: {
          ...state.lists,
          cables: {
            ...fresh('cables'),
            filters: { id: [linkId] },
            selected: new Set([linkId]),
          },
        },
      })
    },
    setSearch: (search) => edit((q) => ({ ...q, search, page: 1 })),
    setFilter: (key, values) => edit((q) => withFilter(q, key, values)),
    setHeaderNetwork(id) {
      header = id
      if (hasNetworkPill(state.list))
        edit((q) => withFilter(q, 'net', id === undefined ? [] : [id]))
    },
    headerNetwork: () => header,
    networkOfPill() {
      const net = state.lists[state.list].filters.net ?? []
      return net.length === 0 ? undefined : net.length === 1 ? net[0] : 'many'
    },
    sortBy: (key) => {
      if (!sortable(state.list, key)) return
      edit((q) => ({
        ...q,
        sort:
          q.sort.key === key
            ? { key, dir: q.sort.dir === 1 ? -1 : 1 }
            : { key, dir: 1 },
      }))
    },
    setGroup(group) {
      if (group !== undefined && !sortable(state.list, group)) return
      edit((q) => ({ ...q, group, page: 1 }))
    },
    toggleCollapsed: (value) =>
      edit((q) => ({ ...q, collapsed: toggled(q.collapsed, value) })),
    setPage: (page) => edit((q) => ({ ...q, page })),
    toggleSelected: (key) =>
      edit((q) => ({ ...q, selected: toggled(q.selected, key) })),
    setSelected: (keys, on) =>
      edit((q) => {
        const selected = new Set(q.selected)
        for (const k of keys)
          if (on) selected.add(k)
          else selected.delete(k)
        return { ...q, selected }
      }),
    selectedIn(rows) {
      const { selected } = state.lists[state.list]
      let n = 0
      for (const r of rows) if (selected.has(r.key)) n++
      return n
    },
    resetFilters: () => edit((q) => ({ ...filtered(q, {}), search: '' })),
    toggleColumn(list, key) {
      if (
        !LISTS.includes(list) ||
        !columnOf(list, key) ||
        columnOf(list, key)?.first
      )
        return
      set(withColumn(state, list, key, !state.hidden[list].has(key)))
    },
    setColumn(list, key, on) {
      const column = LISTS.includes(list) ? columnOf(list, key) : undefined
      if (!column || column.first) return
      const ticked = new Set(state.ticked[list])
      if (on) ticked.add(key)
      else ticked.delete(key)
      // One next state: the tick, and the column shown or hidden with
      // toggleColumn's sort and group rules.
      set(
        withColumn(
          { ...state, ticked: { ...state.ticked, [list]: ticked } },
          list,
          key,
          !on,
        ),
      )
    },
    setShowEmpty(list, on) {
      if (state.showEmpty[list] === on) return
      set({ ...state, showEmpty: { ...state.showEmpty, [list]: on } })
    },
    setContext(context) {
      installed = context === 'installed'
      if (installed && state.list === 'work')
        set({ ...state, list: 'equipment' })
    },
    viewOf(name) {
      const q = state.lists[state.list]
      return {
        name: name.trim(),
        list: state.list,
        search: q.search,
        filters: Object.fromEntries(
          Object.entries(q.filters).map(([k, v]) => [k, [...v]]),
        ),
        sort: { ...q.sort },
        ...(q.group === undefined ? {} : { group: q.group }),
        hidden: [...state.hidden[state.list]],
      }
    },
    openView(view) {
      if (view.list === 'work' && installed)
        return { ok: false, reason: WORK_NEEDS_PLAN }
      visited.add(view.list)
      // A list with no Network pill keeps the header's network and stores none.
      const byNetwork = hasNetworkPill(view.list)
      const { net: _net, ...rest } = view.filters
      const stored = byNetwork ? view.filters : rest
      if (byNetwork) {
        const net = view.filters.net ?? []
        header = net.length === 1 ? net[0] : undefined
      }
      set({
        ...state,
        list: view.list,
        lists: {
          ...state.lists,
          [view.list]: {
            ...fresh(view.list),
            search: view.search,
            filters: Object.fromEntries(
              Object.entries(stored).map(([k, v]) => [k, [...v]]),
            ),
            sort: { ...view.sort },
            group: view.group,
          },
        },
        hidden: { ...state.hidden, [view.list]: new Set(view.hidden) },
      })
      return { ok: true }
    },
  }
  return session
}

/** The one session store for the running app. */
export const inventorySession = createInventorySession()
