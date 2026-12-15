import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react'
import { useDebounced } from '../../shared/lazy'
import type { Plan, Snapshot } from '../../shared/types'
import Chip from '../../shared/ui/Chip'
import PageHead from '../../shared/ui/PageHead'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { networkColors } from '../map/networkColors'
import { indexSnapshot, type SnapshotIndex } from '../map/snapshotIndex'
import { setModelSession } from '../models/setModelSession'
import { patchingSession } from '../patching/patchingSession'
import type { PlanEdit } from '../planning/editing'
import { OPENER, useInlineDialog } from '../planning/useInlineDialog'
import BulkEditPane from './BulkEditPane'
import {
  COLUMNS,
  GROUPS,
  PILLS,
  columnsAt,
  csvColumns,
  hasNetworkPill,
  visibleColumns,
  type InventoryList,
} from './columns'
import { emptyColumns, emptyNote } from './emptyColumns'
import LabelsPane from './LabelsPane'
import { DeletePane, DisconnectPane } from './ManyPanes'
import { csvFileName, toCsv } from './csv'
import InventoryTable from './InventoryTable'
import { inventorySession } from './inventorySession'
import {
  headFacts,
  listCommands,
  menuCommands,
  metaText,
  networkChange,
  reasonsLine,
  rowCommands,
  tableItems,
  type CommandContext,
  type ManyCommandId,
  type RowCommandId,
} from './model'
import { facetCounts, menuCounts, pillText } from './facets'
import { ColumnsPane, CsvPane, LIST_TITLES } from './Panes'
import { applyQuery, valueOptions, type Query } from './query'
import { buildRows, type InventoryRow } from './rows'
import {
  replaceQuestion,
  resolveView,
  savedViews,
  viewNote,
  viewState,
  withoutKind,
  type SavedView,
} from './savedViews'
import {
  batchText,
  hiddenSelected,
  selectAllMatching,
  selectionLine,
} from './selection'
import { buildWorkList } from './workList'
import type { TextPiece } from '../../shared/textPieces'
import RowMenu from './RowMenu'
import SelectionBar, { CommandButton } from './SelectionBar'
import { useWhyNot } from '../account/session'
import Facts from '../../shared/ui/Facts'
import ValuePicker from './ValuePicker'
import './inventory.css'
import Icon from '../../shared/ui/Icon'

/** The lists of the left menu; the Work list is added first in a plan. */
const MENU_LISTS = [
  'equipment',
  'ports',
  'cables',
  'racks',
  'problems',
] as const

const LIST_ICON = {
  equipment: 'switch',
  ports: 'port',
  cables: 'cable',
  racks: 'rack',
  problems: 'warning',
  work: 'work-list',
} as const

interface Props {
  snapshot: Snapshot
  index: SnapshotIndex
  /** The installed topology: the Work list reads removals and disconnects from it. */
  installed: Snapshot
  installedIDs: ReadonlySet<string>
  installedLinkIDs: ReadonlySet<string>
  /** The open plan's name; absent when Installed is shown. */
  planName?: string
  /** The open plan (the Work list is made from it). */
  plan?: Plan
  /** A current draft is open: equipment can be added. */
  canEdit: boolean
  /** The header's network (already checked against this snapshot). */
  networkId?: string
  /** One network (or none) chosen in the Network pill: the header follows. */
  onNetworkChange: (id: string | undefined) => void
  /** A saved message for the status line. */
  notify: (message: readonly TextPiece[]) => void
  onOpenAdd: () => void
  onRefresh: () => Promise<void>
  /** Select the equipment and open the inspector, on the port when there is one. */
  onOpenEquipment: (equipmentId: string, endpointId?: string) => void
  /** Select the equipment on the tree. */
  onShowOnMap: (equipmentId: string) => void
  /** The equipment page, at the endpoint when given. */
  onShowInPhysical: (
    equipmentId: string,
    endpointId?: string,
    request?: { edit?: boolean },
  ) => void
  /** The inspector on this equipment with its delete confirm open. */
  onAskDelete: (equipmentId: string) => void
  /** The inspector on the port's equipment, the port found, that cable's disconnect confirm open. */
  onAskDisconnect: (
    equipmentId: string,
    endpointId: string | undefined,
    linkId: string,
  ) => void
  /** The Ports list with only this equipment; the header's network is cleared. */
  onViewPorts: (equipmentName: string) => void
  /** A rack, node or site in Physical. */
  onShowPlace: (place: {
    siteId?: string
    nodeId?: string
    rackId?: string
  }) => void
  /** One command to the open draft; absent unless the draft is current. */
  edit?: PlanEdit
  /** After a direct fix: refetch and toast. */
  onFixed: (message: readonly TextPiece[]) => Promise<void>
}

/** A container (Racks, an added site, node or rack) opens its place. */
const spotOf = (row: InventoryRow) =>
  row.place ?? (row.rackId ? { rackId: row.rackId } : undefined)

export default function InventoryPage({
  snapshot,
  index,
  installed,
  installedIDs,
  installedLinkIDs,
  planName,
  plan,
  canEdit,
  networkId,
  onNetworkChange,
  onOpenAdd,
  onRefresh,
  notify,
  onOpenEquipment,
  onShowOnMap,
  onShowInPhysical,
  onAskDelete,
  onAskDisconnect,
  onViewPorts,
  onShowPlace,
  edit,
  onFixed,
}: Props) {
  const state = useSyncExternalStore(
    inventorySession.subscribe,
    inventorySession.getSnapshot,
  )
  const { list } = state
  const q = state.lists[list]
  const hidden = state.hidden[list]

  const allRows = useMemo(
    () => buildRows(snapshot, index, installedIDs, installedLinkIDs),
    [snapshot, index, installedIDs, installedLinkIDs],
  )
  // The Work list needs the plan and the installed index; both only when a plan
  // is open, and the list is built again only when one of them changes.
  const inPlan = planName !== undefined
  useEffect(
    () => inventorySession.setContext(inPlan ? 'planned' : 'installed'),
    [inPlan],
  )
  const installedIndex = useMemo(
    () => (inPlan ? indexSnapshot(installed) : undefined),
    [inPlan, installed],
  )
  const workRows = useMemo(
    () =>
      plan && installedIndex
        ? buildWorkList(plan, installed, installedIndex, snapshot, index)
        : [],
    [plan, installed, installedIndex, snapshot, index],
  )
  const rowsOf = (l: InventoryList) => (l === 'work' ? workRows : allRows[l])
  const rows = rowsOf(list)
  const colors = useMemo(() => networkColors(snapshot.networks), [snapshot])
  const result = useMemo(
    () => applyQuery(rows, list, q),
    [rows, list, q.search, q.filters, q.sort, q.group, q.page], // eslint-disable-line react-hooks/exhaustive-deps
  )
  // The columns chosen in Edit columns; the empty ones are hidden by default,
  // never one ticked there (D66 R8). The widths follow the page's width.
  const chosenColumns = visibleColumns(list, hidden)
  const ticked = state.ticked[list]
  const showEmpty = state.showEmpty[list]
  const empty = useMemo(
    () =>
      emptyColumns(result.all, chosenColumns, q).filter((k) => !ticked.has(k)),
    [result, list, hidden, ticked, q.sort, q.filters, q.group], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const pageWidth = usePageWidth()
  const columns = columnsAt(
    showEmpty
      ? chosenColumns
      : chosenColumns.filter((c) => !empty.includes(c.key)),
    pageWidth,
  )
  const emptyLine = emptyNote(
    chosenColumns.filter((c) => empty.includes(c.key)).map((c) => c.label),
    showEmpty,
  )
  // The CSV keeps the columns chosen, Place as Site, Node and Rack (D66 R8).
  const csvCols = csvColumns(list, hidden)
  const items = useMemo(
    () => tableItems(result, q.group, q.collapsed, list),
    [result, q.group, q.collapsed, list],
  )

  // The header's network and the Network pill are one choice (D37); a list
  // shown afresh takes it from the session.
  useEffect(() => inventorySession.setHeaderNetwork(networkId), [networkId])
  // A removed network leaves the Network pill; a pill left empty shows the first network (D54).
  useEffect(() => {
    const ids = new Set(snapshot.networks.map((n) => n.id))
    const chosen = inventorySession.getSnapshot().lists[list].filters.net ?? []
    const kept = chosen.filter((id) => ids.has(id))
    if (kept.length === chosen.length) return
    inventorySession.setFilter(
      'net',
      kept.length ? kept : snapshot.networks.slice(0, 1).map((n) => n.id),
    )
  }, [snapshot.networks, list])

  // The search box: typing is local, the query gets it after 150 ms.
  const [text, setText] = useState(q.search)
  const settled = useDebounced(text, 150)
  // The list the text was typed on: a late debounce never writes into another list.
  const typedOn = useRef<string>(list)
  useEffect(() => {
    // A timer left from another list can fire as this one is shown: only the
    // box's own text, typed on this list, is written.
    if (typedOn.current !== list || settled !== text) return
    if (settled !== inventorySession.getSnapshot().lists[list].search)
      inventorySession.setSearch(settled)
  }, [settled]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setText(q.search), [q.search, list])
  /** Typing not yet settled is saved to its own list before another list is shown. */
  const keepTyping = () => {
    if (typedOn.current === list && text !== q.search)
      inventorySession.setSearch(text)
  }

  const [pane, setPane] = useState<'csv' | 'columns' | ManyCommandId | null>(
    null,
  )
  // The saved view in use, and what opening one left out or why it did not open.
  const [activeView, setActiveView] = useState<string>()
  const [note, setNote] = useState<TextPiece[]>()
  const savedList = useSyncExternalStore(savedViews.subscribe, savedViews.list)
  // The saved view in use while its list is shown, and whether the page still matches it (D64 call 5).
  const activeSaved = savedList.find(
    (v) => v.name === activeView && v.list === list,
  )
  const viewChanged =
    !!activeSaved &&
    viewState(inventorySession.viewOf(activeSaved.name), activeSaved) ===
      'changed'
  const [saveOpen, setSaveOpen] = useState(false)
  // The open popover of the filter line: a pill's key, or ADD_MENU for + Filter's menu.
  const [pill, setPill] = useState<string | null>(null)
  const [shown, setShown] = useState(0)
  // The list changed: nothing from the other list stays open.
  useEffect(() => setPill(null), [list])
  // Where focus goes once an Apply or × has been drawn: the pill, or + Filter
  // when the pill is gone. Queued after the picker's own return of focus.
  const focusAfter = useRef<string | undefined>(undefined)
  useEffect(() => {
    const target = focusAfter.current
    if (!target) return
    focusAfter.current = undefined
    queueMicrotask(() => {
      const find = (k: string) =>
        document.querySelector<HTMLElement>(`[${OPENER}="${CSS.escape(k)}"]`)
      ;(find(target) ?? find('add-filter'))?.focus()
    })
  })
  // A click outside the open picker or menu cancels it.
  useEffect(() => {
    if (!pill) return
    const away = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.inv-pill-wrap')) setPill(null)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [pill])

  const filtered = Object.entries(q.filters).filter(([, v]) => v.length > 0)
  const anyFilter = filtered.length > 0 || q.search !== ''
  const grouped = !!q.group
  // The commands act on the one selected row that is still listed.
  // M7 T6: what this account may not do here, and why (the server's sentences).
  const draftWhy = useWhyNot('plan', plan)
  const planWhy = plan?.status === 'draft' ? draftWhy : undefined
  const fixWhy = useWhyNot('fix')
  // Add in a plan: the role's reason on Installed too, like the rail's Add (review M3).
  const addWhy = draftWhy
  const chosen = useMemo(
    () => result.all.filter((r) => q.selected.has(r.key)),
    [result, q.selected],
  )
  const selectedCount = chosen.length
  const one = chosen.length === 1 ? chosen[0] : undefined
  const context: CommandContext = {
    list,
    installed: planName === undefined,
    canEdit,
    ...(planWhy ? { planWhy } : {}),
    ...(fixWhy ? { fixWhy } : {}),
  }
  // Two bars (D66 R8): the toolbar acts on the list, the selection bar on the ticked rows.
  const commands = rowCommands(context, chosen, result.total)
  const labels = commands.find((c) => c.id === 'labels')
  // Ticked rows the filters hide (rows gone altogether are not counted).
  const listKeys = useMemo(() => new Set(rows.map((r) => r.key)), [rows])
  const shownKeys = useMemo(
    () => new Set(result.all.map((r) => r.key)),
    [result],
  )
  const hiddenCount = hiddenSelected(q.selected, shownKeys, listKeys)
  const batch = batchText(selectedCount, hiddenCount)
  // Any row ticked, listed or hidden: the selection bar is shown, and Print
  // labels… leaves the toolbar (never two of it).
  const ticking = selectedCount > 0 || hiddenCount > 0
  const tools = listCommands(context, ticking)
  // The bar goes away (Clear, or a command that empties the selection): focus
  // would fall to the page, so it goes to the search box in the bar's place.
  const searchBox = useRef<HTMLInputElement>(null)
  const wasTicking = useRef(ticking)
  useEffect(() => {
    const was = wasTicking.current
    wasTicking.current = ticking
    if (!was || ticking) return
    const lost =
      !document.activeElement || document.activeElement === document.body
    if (lost) searchBox.current?.focus()
  }, [ticking])
  const runMany = (id: ManyCommandId) => {
    if (id === 'setModel')
      setModelSession.open(
        chosen.map((r) => r.equipmentId),
        `many:${id}`,
      )
    else setPane(id)
  }
  const clearSelection = () =>
    inventorySession.setSelected([...q.selected], false)
  const [menu, setMenu] = useState<{ row: InventoryRow; anchor: DOMRect }>()
  const closeMenu = useCallback(() => setMenu(undefined), [])
  // Another list, another result or a new pill: the row may be gone.
  useEffect(() => setMenu(undefined), [list, result])
  const pageKeys = (grouped ? result.all : result.rows).map((r) => r.key)
  const allSelected =
    pageKeys.length > 0 && pageKeys.every((k) => q.selected.has(k))
  const someSelected = !allSelected && pageKeys.some((k) => q.selected.has(k))
  const line = grouped
    ? null
    : selectionLine({
        page: pageKeys,
        matching: result.all,
        selected: q.selected,
      })

  const applyPill = (key: string, values: string[]) => {
    inventorySession.setFilter(key, values)
    setPill(null)
    focusAfter.current = values.length ? `pill:${key}` : 'add-filter'
    if (key !== 'net') return
    const change = networkChange(values)
    if (change.call) onNetworkChange(change.id)
  }
  const reset = () => {
    inventorySession.resetFilters()
    setText('')
    // A list with no Network pill follows no network: the header stays.
    if (hasNetworkPill(list)) onNetworkChange(undefined)
  }
  const open = useCallback(
    (row: InventoryRow) => {
      if (row.gone) return
      const spot = spotOf(row)
      if (!row.equipmentId) {
        if (spot) onShowPlace(spot)
        return
      }
      onOpenEquipment(row.equipmentId, row.endpointId)
    },
    [onOpenEquipment, onShowPlace],
  )
  // Every command calls a function App already has. A cable acts on its A end.
  const run = (id: RowCommandId, row: InventoryRow) => {
    setMenu(undefined)
    const owner = row.equipmentId
    const spot = spotOf(row)
    if (!owner && spot && (id === 'open' || id === 'phys'))
      return onShowPlace(spot)
    switch (id) {
      case 'open':
        return onOpenEquipment(owner, row.endpointId)
      case 'connect':
        if (row.endpointId)
          patchingSession.open({
            nearEndpointId: row.endpointId,
            mode: 'one',
            count: 1,
            returnTo: `[${OPENER}="row-menu:${CSS.escape(row.key)}"]`,
          })
        return
      case 'focus':
        return onShowOnMap(owner)
      case 'phys':
      case 'editport':
        return onShowInPhysical(owner, row.endpointId)
      case 'editDetails':
        return onShowInPhysical(owner, undefined, { edit: true })
      case 'ports':
        return onViewPorts(row.values.name ?? '')
      case 'delete':
        return onAskDelete(owner)
      case 'disconnect':
        if (row.cableId) onAskDisconnect(owner, row.endpointId, row.cableId)
    }
  }
  const download = () => {
    const blob = new Blob([toCsv(result.all, csvCols)], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = csvFileName(list, planName, new Date())
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // The menu's counts follow the header's network as the session holds it (a
  // view of several networks leaves none) and each list's filters: the same
  // rule as the list a click opens (`underHeader`).
  const countsNetwork = inventorySession.headerNetwork()
  const counts = useMemo(
    () => menuCounts(rowsOf, state.lists, list, countsNetwork),
    [allRows, workRows, state.lists, list, countsNetwork], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const headerNetwork = snapshot.networks.find((n) => n.id === countsNetwork)
  const menuLists: readonly InventoryList[] = inPlan
    ? ['work', ...MENU_LISTS]
    : MENU_LISTS

  const openView = (view: SavedView) => {
    const valuesOf = (key: string) =>
      valueOptions(rowsOf(view.list), view.list, key).map((o) => o.value)
    const {
      view: resolved,
      dropped,
      notice,
    } = resolveView(
      view,
      valuesOf,
      snapshot.networks.map((n) => n.id),
    )
    const result = inventorySession.openView(resolved)
    if (!result.ok) {
      setNote([{ text: result.reason }])
      return
    }
    setActiveView(view.name)
    if (notice) {
      notify([{ text: notice }])
      // Written back (guarded in the store): the notice is shown once.
      savedViews.save(withoutKind(view))
    }
    setNote(dropped.length ? viewNote(dropped, resolved.list) : undefined)
    // The Network pill and the header are one choice (D37); a list with no
    // Network pill leaves the header alone.
    const net = inventorySession.networkOfPill()
    if (hasNetworkPill(resolved.list) && net !== 'many') onNetworkChange(net)
  }
  const sorted = `${q.sort.key}:${q.sort.dir === 1 ? 'asc' : 'desc'}`

  return (
    <section
      className="inventory-page"
      data-inventory-list={list}
      data-inventory-total={result.total}
      data-inventory-shown={shown}
      data-inventory-page={result.page}
      data-inventory-group={q.group ?? ''}
      data-inventory-sort={sorted}
      data-inventory-filters={JSON.stringify(Object.fromEntries(filtered))}
    >
      <PageHead
        crumbs={[
          { pieces: [{ text: 'net-top' }] },
          { pieces: [{ text: 'Inventory' }] },
        ]}
        title="Inventory"
        facts={<Facts items={headFacts(list, rows, planName !== undefined)} />}
        meta={
          <span className="inv-sub">
            {planName === undefined ? (
              'Installed'
            ) : (
              <>
                <Icon name="plan" />
                Plan: <Name text={planName} /> · proposed items are marked{' '}
                <Chip kind="proposed">Proposed</Chip>
              </>
            )}
          </span>
        }
      />
      <div className="inv-wrap">
        <div className="inv-side">
          <nav className="inv-menu" aria-label="Inventory lists">
            <h3>Lists</h3>
            {menuLists.map((l) => (
              <button
                key={l}
                aria-current={l === list && !activeSaved ? 'page' : undefined}
                onClick={() => {
                  setActiveView(undefined)
                  setNote(undefined)
                  keepTyping()
                  inventorySession.setList(l)
                }}
              >
                <Icon name={LIST_ICON[l]} />
                <span>{LIST_TITLES[l]}</span>
                <span
                  className={`count${l === 'problems' && counts.problems > 0 ? ' warn' : ''}`}
                >
                  {counts[l].toLocaleString('en')}
                </span>
              </button>
            ))}
            <p className="inv-menu-note">
              {headerNetwork ? (
                <>
                  Counts follow <Name text={headerNetwork.name} /> and the
                  filters.
                </>
              ) : (
                'Counts follow the filters.'
              )}
            </p>
          </nav>
          <nav className="inv-menu" aria-label="Saved views">
            <h3>Saved views</h3>
            {savedList.length === 0 && (
              <p className="inv-small-note">None yet.</p>
            )}
            {savedList.map((v) => {
              const active = activeSaved?.name === v.name
              const changed = active && viewChanged
              return (
                <div key={v.name}>
                  <div className="inv-view-row">
                    <button
                      aria-current={active ? 'page' : undefined}
                      aria-describedby={
                        changed ? 'inv-view-changed' : undefined
                      }
                      onClick={() => openView(v)}
                    >
                      <Icon name="save-view" />
                      <span>
                        <Name text={v.name} />
                      </span>
                    </button>
                    {changed && (
                      <em id="inv-view-changed" className="inv-view-changed">
                        · changed
                      </em>
                    )}
                    <button
                      className="inv-x"
                      aria-label={`Delete the view ${v.name}`}
                      onClick={() => {
                        savedViews.remove(v.name)
                        if (activeView === v.name) setActiveView(undefined)
                      }}
                    >
                      ×
                    </button>
                  </div>
                  {changed && (
                    <div className="inv-view-acts">
                      <button
                        className="btn"
                        onClick={() => {
                          const error = savedViews.update(
                            v.name,
                            inventorySession.viewOf(v.name),
                          )
                          if (error) return notify([{ text: error }])
                          setNote(undefined)
                          notify([
                            { text: 'Updated the view ' },
                            { name: v.name },
                          ])
                        }}
                      >
                        {'Update "'}
                        <Name text={v.name} />
                        {'"'}
                      </button>
                      <button
                        className="btn quiet"
                        onClick={() => setSaveOpen(true)}
                      >
                        Save as new…
                      </button>
                    </div>
                  )}
                </div>
              )
            })}
            <p className="inv-small-note">Kept in this browser only.</p>
          </nav>
        </div>
        <section className="inv-main" aria-label={LIST_TITLES[list]}>
          <div className="inv-cmdbar" role="toolbar" aria-label="Commands">
            {tools.includes('add') && (
              <button
                className="btn quiet"
                disabled={!canEdit && !addWhy}
                aria-disabled={addWhy ? true : undefined}
                title={
                  addWhy ??
                  (canEdit ? undefined : 'Switch to a plan to add equipment')
                }
                onClick={() => {
                  if (!addWhy) onOpenAdd()
                }}
              >
                <Icon name="add" />
                Add in a plan
              </button>
            )}
            <button className="btn quiet" onClick={() => void onRefresh()}>
              <Icon name="refresh" />
              Refresh
            </button>
            <button
              className="btn quiet"
              {...{ [OPENER]: 'csv' }}
              onClick={() => setPane('csv')}
            >
              <Icon name="download" />
              Export to CSV
            </button>
            <button
              className="btn quiet"
              {...{ [OPENER]: 'columns' }}
              onClick={() => setPane('columns')}
            >
              <Icon name="columns" />
              Edit columns
            </button>
            {tools.includes('labels') && labels && (
              <CommandButton command={labels} onRun={() => setPane('labels')} />
            )}
          </div>
          <span role="status" className="sr-only">
            {ticking ? batch.count : ''}
          </span>
          {ticking && (
            // Every ticked row hidden by filters: only the count and Clear,
            // with the filter row kept under it, so the filters can be seen.
            <SelectionBar
              count={batch.count}
              hidden={batch.hidden}
              commands={selectedCount > 0 ? commands : []}
              line={
                selectedCount > 0 ? reasonsLine(commands, selectedCount) : ''
              }
              onClear={clearSelection}
              onOne={(id) => one && run(id, one)}
              onMany={runMany}
            />
          )}
          {selectedCount === 0 && (
            <div className="inv-filters">
              <label className="inv-search">
                <Icon name="explore" />
                <span className="sr-only">Filter for any field</span>
                <input
                  ref={searchBox}
                  type="search"
                  aria-label="Filter for any field"
                  placeholder="Filter for any field..."
                  autoComplete="off"
                  value={text}
                  onChange={(e) => {
                    typedOn.current = list
                    setText(e.target.value)
                  }}
                />
              </label>
              {PILLS[list]
                .filter(
                  ([key]) => (q.filters[key]?.length ?? 0) > 0 || pill === key,
                )
                .map(([key, label]) => (
                  <Pill
                    key={`${list}:${key}`}
                    rows={rows}
                    list={list}
                    keyName={key}
                    label={label}
                    query={q}
                    networkId={networkId}
                    isOpen={pill === key}
                    colors={colors}
                    onToggle={() => setPill(pill === key ? null : key)}
                    onApply={(values) => applyPill(key, values)}
                    onCancel={() => setPill(null)}
                  />
                ))}
              <AddFilter
                choices={PILLS[list].filter(
                  ([key]) => !(q.filters[key]?.length ?? 0) && pill !== key,
                )}
                isOpen={pill === ADD_MENU}
                onToggle={() => setPill(pill === ADD_MENU ? null : ADD_MENU)}
                onChoose={(key) => setPill(key)}
                onCancel={() => setPill((p) => (p === ADD_MENU ? null : p))}
              />
              {anyFilter && (
                <button className="btn quiet" onClick={reset}>
                  Reset filters
                </button>
              )}
            </div>
          )}
          {note && (
            <p className="inv-note" role="status">
              <span>
                <Pieces pieces={note} />
              </span>
              <button className="btn quiet" onClick={() => setNote(undefined)}>
                Dismiss
              </button>
            </p>
          )}
          <div className="inv-meta">
            <span aria-live="polite">{metaText(result)}</span>
            <span className="inv-grow" />
            <SaveView
              open={saveOpen}
              onOpen={setSaveOpen}
              views={savedList}
              onSave={(name) => {
                const error = savedViews.save(inventorySession.viewOf(name))
                if (!error) {
                  setActiveView(name.trim())
                  setNote(undefined)
                }
                return error
              }}
            />
            <label htmlFor="inv-group">Group by</label>
            <select
              id="inv-group"
              value={q.group ?? ''}
              onChange={(e) =>
                inventorySession.setGroup(e.target.value || undefined)
              }
            >
              <option value="">No grouping</option>
              {GROUPS[list].map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div role="status">
            {line && (
              <p className="inv-selline" data-inventory-selline>
                <Pieces pieces={line.text} />
                {line.action && (
                  <button
                    className="inv-link"
                    disabled={line.action.disabled}
                    onClick={() => {
                      if (line.action?.kind === 'clear') return clearSelection()
                      const all = selectAllMatching(result.all)
                      if (all.ok) inventorySession.setSelected(all.keys, true)
                    }}
                  >
                    {line.action.label}
                  </button>
                )}
              </p>
            )}
          </div>
          <InventoryTable
            list={list}
            columns={columns}
            items={items}
            sort={q.sort}
            selected={q.selected}
            allSelected={allSelected}
            someSelected={someSelected}
            checkLabel={
              grouped
                ? `Select all ${result.total.toLocaleString('en')} listed`
                : 'Select all on this page'
            }
            groupIsNetwork={q.group === 'net'}
            colors={colors}
            emptyMessage={
              anyFilter ? (
                <>
                  No records match. Change the filters or{' '}
                  <button className="inv-link" onClick={reset}>
                    reset them
                  </button>
                  .
                </>
              ) : (
                'No records.'
              )
            }
            onSort={inventorySession.sortBy}
            onToggleRow={inventorySession.toggleSelected}
            onToggleAll={() =>
              inventorySession.setSelected(pageKeys, !allSelected)
            }
            onToggleGroup={inventorySession.toggleCollapsed}
            onOpen={open}
            menuKey={menu?.row.key}
            onMenu={(row, button) => {
              setMenu(
                menu?.row.key === row.key
                  ? undefined
                  : { row, anchor: button.getBoundingClientRect() },
              )
            }}
            onScrolled={closeMenu}
            onShown={setShown}
          />
          <div className="inv-pager">
            {emptyLine && (
              <span className="inv-empty-cols" data-inventory-empty>
                {emptyLine.text}{' '}
                <button
                  className="inv-link"
                  onClick={() =>
                    inventorySession.setShowEmpty(list, !showEmpty)
                  }
                >
                  {emptyLine.action}
                </button>
              </span>
            )}
            <span className="inv-grow" />
            {grouped ? (
              <span>
                Grouped: every record is listed (the table draws only the rows
                on screen).
              </span>
            ) : (
              <>
                <button
                  className="btn"
                  disabled={result.page <= 1}
                  onClick={() => inventorySession.setPage(result.page - 1)}
                >
                  ‹ Previous
                </button>
                <span>
                  Page {result.page} of {result.pages}
                </span>
                <button
                  className="btn"
                  disabled={result.page >= result.pages}
                  onClick={() => inventorySession.setPage(result.page + 1)}
                >
                  Next ›
                </button>
              </>
            )}
          </div>
        </section>
      </div>
      {menu && (
        <RowMenu
          items={menuCommands(context, menu.row)}
          anchor={menu.anchor}
          openerKey={`row-menu:${menu.row.key}`}
          onPick={(id) => run(id, menu.row)}
          onClose={closeMenu}
        />
      )}
      {pane === 'csv' && (
        <CsvPane
          rows={result.all}
          columns={csvCols}
          fileName={csvFileName(list, planName, new Date())}
          onDownload={download}
          onClose={() => setPane(null)}
        />
      )}
      {pane === 'edit' && (list === 'equipment' || list === 'ports') && (
        <BulkEditPane
          list={list}
          rows={chosen}
          equipment={index.equipment}
          endpoints={snapshot.endpoints}
          installed={!inPlan}
          planName={planName}
          edit={edit}
          hidden={hiddenCount}
          onFixed={onFixed}
          onClose={() => setPane(null)}
        />
      )}
      {pane === 'deleteMany' && edit && planName !== undefined && (
        <DeletePane
          snapshot={snapshot}
          index={index}
          rows={chosen}
          planName={planName}
          edit={edit}
          onDone={() =>
            inventorySession.setSelected(
              chosen.map((r) => r.key),
              false,
            )
          }
          onClose={() => setPane(null)}
        />
      )}
      {pane === 'disconnectMany' && edit && planName !== undefined && (
        <DisconnectPane
          snapshot={snapshot}
          index={index}
          rows={chosen}
          planName={planName}
          edit={edit}
          onDone={() =>
            inventorySession.setSelected(
              chosen.map((r) => r.key),
              false,
            )
          }
          onClose={() => setPane(null)}
        />
      )}
      {pane === 'labels' && (
        <LabelsPane
          list={list}
          selected={chosen}
          listed={result.all}
          plan={plan}
          index={index}
          endpoints={snapshot.endpoints}
          onClose={() => setPane(null)}
        />
      )}
      {pane === 'columns' && (
        <ColumnsPane
          list={list}
          shown={
            new Set(
              COLUMNS[list]
                .filter((c) => c.first || columns.some((v) => v.key === c.key))
                .map((c) => c.key),
            )
          }
          onSet={(key, on) => inventorySession.setColumn(list, key, on)}
          onClose={() => setPane(null)}
        />
      )}
    </section>
  )
}

function Pill({
  rows,
  list,
  keyName,
  label,
  query,
  networkId,
  isOpen,
  colors,
  onToggle,
  onApply,
  onCancel,
}: {
  rows: readonly InventoryRow[]
  list: InventoryList
  keyName: string
  label: string
  query: Query
  networkId: string | undefined
  isOpen: boolean
  colors: ReadonlyMap<string, string>
  onToggle: () => void
  onApply: (values: string[]) => void
  onCancel: () => void
}) {
  const values = useMemo(
    () => query.filters[keyName] ?? [],
    [query.filters, keyName],
  )
  // The chosen values' words, in the picker's order.
  const chosen = useMemo(() => {
    if (!values.length) return []
    const picked = new Set(values)
    const options = valueOptions(rows, list, keyName)
    const known = options.filter((o) => picked.has(o.value))
    const unknown = values
      .filter((v) => !options.some((o) => o.value === v))
      .map((v) => ({ value: v, text: v }))
    return [...known, ...unknown]
  }, [rows, list, keyName, values])
  // The open picker's values, each with its count under the other filters.
  const facets = useMemo(
    () => (isOpen ? facetCounts(rows, list, query, keyName, networkId) : []),
    [rows, list, query, keyName, networkId, isOpen],
  )
  // A new pill with nothing chosen goes when its picker closes: focus returns to + Filter.
  const openerKey = values.length ? `pill:${keyName}` : 'add-filter'
  return (
    <div className="inv-pill-wrap">
      <span className={`inv-pill${values.length ? ' on' : ''}`}>
        <button
          className="inv-pill-open"
          aria-expanded={isOpen}
          aria-haspopup="dialog"
          {...{ [OPENER]: `pill:${keyName}` }}
          onClick={onToggle}
        >
          <Pieces pieces={pillText(label, chosen)} />
          <Icon name="expand" />
        </button>
        {values.length > 0 && (
          <button
            className="inv-pill-x"
            aria-label={`Remove the ${label} filter`}
            onClick={() => onApply([])}
          >
            <Icon name="close" />
          </button>
        )}
      </span>
      {isOpen && (
        <ValuePicker
          label={label}
          options={facets}
          current={values}
          colors={colors}
          isNetwork={keyName === 'net'}
          openerKey={openerKey}
          onApply={onApply}
          onCancel={onCancel}
        />
      )}
    </div>
  )
}

/** The page's `pill` value while + Filter's menu is open (no column has this key). */
const ADD_MENU = '+'

/**
 * + Filter: a menu of the columns not yet filtered; one opens its picker. Its
 * open state is the page's, so it shares the one-popover rule, the outside
 * click and the list change; focus leaving it closes it (Tab).
 */
function AddFilter({
  choices,
  isOpen,
  onToggle,
  onChoose,
  onCancel,
}: {
  choices: readonly (readonly [string, string])[]
  isOpen: boolean
  onToggle: () => void
  onChoose: (key: string) => void
  onCancel: () => void
}) {
  if (choices.length === 0) return null
  return (
    <div
      className="inv-pill-wrap"
      onBlur={(e) => {
        // Only focus moving elsewhere (Tab); a click outside is the page's.
        const to = e.relatedTarget as Node | null
        if (to && !e.currentTarget.contains(to)) onCancel()
      }}
    >
      <button
        className="inv-pill inv-add-filter"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        {...{ [OPENER]: 'add-filter' }}
        onClick={onToggle}
      >
        <Icon name="add" />
        Filter
      </button>
      {isOpen && (
        <AddFilterMenu
          choices={choices}
          onChoose={onChoose}
          onCancel={onCancel}
        />
      )}
    </div>
  )
}

function AddFilterMenu({
  choices,
  onChoose,
  onCancel,
}: {
  choices: readonly (readonly [string, string])[]
  onChoose: (key: string) => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }, [])
  // Escape closes the menu and gives focus back to + Filter; a choice moves it to the picker.
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onCancel()
      document.querySelector<HTMLElement>(`[${OPENER}="add-filter"]`)?.focus()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const items = [
      ...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ??
        []),
    ]
    if (e.key === 'Home') return items[0]?.focus()
    if (e.key === 'End') return items[items.length - 1]?.focus()
    const at = items.indexOf(document.activeElement as HTMLElement)
    const step = e.key === 'ArrowDown' ? 1 : -1
    items[(at + step + items.length) % items.length]?.focus()
  }
  return (
    <div
      className="inv-pop inv-add-menu"
      role="menu"
      aria-label="Add a filter"
      ref={ref}
      onKeyDown={keys}
    >
      {choices.map(([key, label]) => (
        <button key={key} role="menuitem" onClick={() => onChoose(key)}>
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * Save view…: a name field in a popover under the button, in the meta line.
 * Its open state is the page's, so Save as new… beside a changed view opens it
 * too. A name that exists asks "Replace the saved view "X"?" first (D64 call 5).
 */
function SaveView({
  open,
  onOpen,
  views,
  onSave,
}: {
  open: boolean
  onOpen: (open: boolean) => void
  views: readonly SavedView[]
  onSave: (name: string) => string | undefined
}) {
  return (
    <div className="inv-pill-wrap">
      <button
        className="btn quiet"
        aria-expanded={open}
        aria-haspopup="dialog"
        {...{ [OPENER]: 'save-view' }}
        onClick={() => onOpen(!open)}
      >
        <Icon name="save-view" />
        Save view…
      </button>
      {open && (
        <SaveViewForm
          views={views}
          onSave={(name) => {
            const error = onSave(name)
            if (!error) onOpen(false)
            return error
          }}
          onCancel={() => onOpen(false)}
        />
      )}
    </div>
  )
}

function SaveViewForm({
  views,
  onSave,
  onCancel,
}: {
  views: readonly SavedView[]
  onSave: (name: string) => string | undefined
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string>()
  // The name exists: Replace or Cancel before it is saved over.
  const [ask, setAsk] = useState<TextPiece[]>()
  const dialog = useInlineDialog<HTMLDivElement>(onCancel, 'save-view')
  const submit = () => {
    const question = replaceQuestion(name, views)
    if (question && !ask) return setAsk(question)
    setError(onSave(name))
  }
  return (
    <div
      className="inv-pop right"
      role="dialog"
      aria-label="Save view"
      {...dialog}
    >
      <b>Save this view</b>
      <span className="inv-pop-label">
        The list, its filters, sort, grouping and columns. Kept in this browser
        only.
      </span>
      <input
        className="inv-save-name"
        type="text"
        aria-label="View name"
        placeholder="Name, e.g. Free ports on floor 2"
        value={name}
        onChange={(e) => {
          setName(e.target.value)
          setAsk(undefined)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && name.trim()) submit()
        }}
      />
      {error && <p className="inv-save-error">{error}</p>}
      {ask && (
        <p className="inv-replace" role="alert">
          <Pieces pieces={ask} />
        </p>
      )}
      <div className="inv-pop-actions">
        <button
          className="btn primary"
          disabled={!name.trim()}
          onClick={submit}
        >
          {ask ? 'Replace' : 'Save'}
        </button>
        <button
          className="btn"
          onClick={() => (ask ? setAsk(undefined) : onCancel())}
        >
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The window's width, kept current: the columns take their narrow widths under 1400 px (D66 R8). */
function usePageWidth(): number {
  const [width, setWidth] = useState(() =>
    typeof window === 'undefined' ? 1536 : window.innerWidth,
  )
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth)
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])
  return width
}
