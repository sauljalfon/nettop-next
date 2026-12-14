import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Building2,
  GitBranch,
  MapPin,
  Network,
  Search,
  Server,
  X,
} from 'lucide-react'
import {
  APIError,
  getPlans,
  getSnapshot,
  removeChange,
  sendBatch,
  sendPlanCommand,
  trace,
} from '../shared/api'
import type {
  Context,
  Placement,
  Plan,
  PlanCommand,
  Snapshot,
  TraceRequest,
} from '../shared/types'
import ConceptualMap from '../features/map/ConceptualMap'
import Dock, { DockBody, DockProvider } from '../features/frame/DockView'
import { useDetailsTab } from '../features/frame/useDetailsTab'
import { startThemeSync } from '../shared/themeMode'
import SettingsPanel from '../features/settings/SettingsPanel'
import Rail from '../features/frame/Rail'
import FindHost from '../features/find/FindHost'
import ShortcutsSheet from '../features/frame/ShortcutsSheet'
import {
  buildFindIndex,
  type FindItems,
  type FindRow,
} from '../features/find/findIndex'
import { findKeyLabel, findSession } from '../features/find/findSession'
import {
  DETAILS_EMPTY,
  dockSession,
  useDock,
  type DockState,
} from '../features/frame/dock'
import { forget, openedFromRail } from '../features/frame/dockFocus'
import {
  buildSearchItems,
  searchExplore,
  type SearchItems,
} from '../features/explore/portSearch'
import { useDebounced, useIdleLazy, type Lazy } from '../shared/lazy'
import NetworksDrawer from '../features/networks/NetworksDrawer'
import PhysicalExplorer from '../features/physical/PhysicalExplorer'
import InventoryPage from '../features/inventory/InventoryPage'
import { inventorySession } from '../features/inventory/inventorySession'
import { CableActions } from '../features/paths/cableActions'
import { openLocation } from '../features/physical/explorerModel'
import { physicalSession } from '../features/physical/physicalSession'
import {
  chooseRoute,
  traceSession,
  type RouteRef,
} from '../features/pathfinding/traceSession'
import { mapSession, shownNetworks } from '../features/map/mapSession'
import {
  isPage,
  NetworkSelect,
  ViewSwitch,
  type MapView,
  type PageView,
} from '../features/map/MapControls'
import RouteChip from '../features/trace/RouteChip'
import TracePage from '../features/trace/TracePage'
import ModelsPage from '../features/models/ModelsPage'
import SetModelHost from '../features/models/SetModelHost'
import LibraryItems from '../features/planning/LibraryItems'
import { addSession } from '../features/planning/addSession'
import type { NewItem } from '../features/planning/boxModel'
import { locationTree } from '../features/patching/patching'
import { movePlacement } from '../features/planning/placement'
import { filterTree } from '../features/explore/tree'
import { endpointLabel } from '../features/pathfinding/projection'
import HistoryTab from '../features/details/HistoryTab'
import Inspector, { type OpenRequest } from '../features/inspector/Inspector'
import {
  indexSnapshot,
  type SnapshotIndex,
} from '../features/map/snapshotIndex'
import { mapTarget } from '../features/map/endDevices'
import { changeCount } from '../features/planning/changeCount'
import { draftGone } from '../features/planning/draftGone'
import ChangesDrawer from '../features/planning/ChangesDrawer'
import {
  draftsOf,
  isStale,
  recordedMessage,
} from '../features/planning/changes'
import { containerIds } from '../features/planning/containers'
import { locationFor } from '../features/planning/goTo'
import type { RecordedInfo } from '../features/planning/ReviewStep'
import StaleCard from '../features/planning/StaleCard'
import type { GoTarget } from '../features/planning/summary'
import EnvironmentBadge from '../features/environment/EnvironmentBadge'
import type { PlanEdit } from '../features/planning/editing'
import PatchingHost from '../features/patching/PatchingHost'
import { resolveLocation } from '../features/physical/location'
import { searchEquipment } from '../features/map/search'
import './styles.css'
import { useAddress } from '../features/frame/useAddress'
import {
  addressLocation,
  fromSearch,
  placeAddress,
  type Address,
} from '../features/frame/address'
import StatusLine from '../features/frame/StatusLine'
import TabTitle from '../features/frame/TabTitle'
import { statusLog } from '../features/frame/statusLog'
import { useRefreshMark } from '../features/frame/useRefreshMark'
import Pieces from '../shared/ui/Pieces'
import type { TextPiece } from '../shared/textPieces'
import Name from '../shared/ui/Name'
import { unitText } from '../shared/equipment'
import {
  arrangeSession,
  useArranging,
} from '../features/physical/arrangeSession'

const ROUTE_NOT_HERE =
  'The selected route is not in this context; showing the first.'

export default function App() {
  const client = useQueryClient()
  const [context, setContext] = useState<Context>(() =>
    new URLSearchParams(location.search).has('plan') ? 'planned' : 'installed',
  )
  const [planID, setPlanID] = useState(
    () => new URLSearchParams(location.search).get('plan') ?? '',
  )
  const dock = useDock()
  const refreshing = useRefreshMark()
  // Arranging a node's racks (C2): the rest of the frame is dimmed and inert, and a
  // change of view, plan or place asks first when it would drop unsaved moves.
  const arranging = useArranging()
  const guarded = arrangeSession.leave
  const [findHandlers, setFindHandlers] = useState<FindHandlers | null>(null)
  const [view, setView] = useState<MapView>(() => {
    const first = fromSearch(location.search).view
    return first === 'map' ? 'conceptual' : first
  })
  // The view a full page (Trace, Device models) was opened from: ← Back returns to it, still mounted.
  const [pageBack, setPageBack] =
    useState<Exclude<MapView, PageView>>('conceptual')
  // The Device models page starts on a new model (the library's + New model…).
  const [modelsNew, setModelsNew] = useState(false)
  // The dock as it was when the page opened: ← Back puts it back (the page itself has no dock).
  const dockBefore = useRef<DockState | null>(null)
  const openTracePage = useCallback(
    (before?: DockState) => {
      if (!isPage(view)) {
        setPageBack(view)
        dockBefore.current = before ?? dockSession.get()
      }
      traceSession.setPicture(false)
      dockSession.close()
      setView('trace')
    },
    [view],
  )
  // The Device models page (D51): a full page like the Trace page, from the Add tab or Set model….
  const openModelsPage = useCallback(
    (startNew = false) => {
      if (!isPage(view)) {
        setPageBack(view)
        dockBefore.current = dockSession.get()
      }
      setModelsNew(startNew)
      dockSession.close()
      setView('models')
    },
    [view],
  )
  const closeTracePage = useCallback(
    (restoreDock = true) => {
      setView(pageBack)
      const before = dockBefore.current
      dockBefore.current = null
      if (restoreDock && before?.open) dockSession.open(before.tab)
    },
    [pageBack],
  )
  const [networkChoice, setNetworkChoice] = useState<string>()
  const plans = useQuery({
    queryKey: ['plans'],
    queryFn: ({ signal }) => getPlans(signal),
  })
  const installed = useQuery({
    queryKey: ['topology', 'installed'],
    queryFn: ({ signal }) => getSnapshot('installed', signal),
  })
  // Recorded plans are history: only drafts can be opened in Plan view.
  const drafts = useMemo(() => draftsOf(plans.data ?? []), [plans.data])
  const draftIds = useMemo(
    () => (plans.data ? new Set(drafts.map((p) => p.id)) : undefined),
    [plans.data, drafts],
  )
  const selectedPlan =
    drafts.find((p) => p.id === planID) ?? (!planID ? drafts[0] : undefined)
  // A draft on an older Installed cannot be drawn: it shows a card instead.
  const stale =
    !!selectedPlan &&
    !!installed.data &&
    isStale(selectedPlan, installed.data.revision)
  const selectedID = context === 'planned' ? selectedPlan?.id : undefined
  const topology = useQuery({
    queryKey:
      context === 'installed'
        ? ['topology', 'installed']
        : ['topology', 'planned', selectedID],
    queryFn: ({ signal }) => getSnapshot(context, signal, selectedID),
    // Not before Installed is known: until then a stale draft cannot be told from a current one.
    enabled:
      context === 'installed' || (!!selectedID && !!installed.data && !stale),
  })
  // Auto follows the system, and a theme chosen in another tab reaches this one.
  useEffect(() => startThemeSync(), [])
  // A saved message goes to the status line (D57); it stays until the next one.
  const notify = useCallback(
    (message: readonly TextPiece[]) => statusLog.push(message, 'ok'),
    [],
  )
  const refresh = useCallback(async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['plans'] }),
      client.invalidateQueries({ queryKey: ['topology'] }),
    ])
  }, [client])
  // A direct fix keeps the topology revision, so nothing refetches by itself:
  // Installed, every plan (drawn on Installed) and the history are refetched.
  const fixed = useCallback(
    async (message: readonly TextPiece[]) => {
      await Promise.all([
        refresh(),
        client.invalidateQueries({ queryKey: ['history'] }),
      ])
      notify(message)
    },
    [refresh, client, notify],
  )
  const saved = useCallback(
    async (plan: Plan) => {
      client.setQueryData<Plan[]>(['plans'], (previous) =>
        previous?.some((p) => p.id === plan.id)
          ? previous.map((p) => (p.id === plan.id ? plan : p))
          : [...(previous ?? []), plan],
      )
      await client.invalidateQueries({
        queryKey: ['topology', 'planned', plan.id],
      })
      notify([
        { text: 'Saved ' },
        { name: plan.name },
        { text: ` · revision ${plan.revision}` },
      ])
    },
    [client, notify],
  )
  const openInspector = useCallback(
    () => dockSession.showDetails('equipment'),
    [],
  )
  const setMode = (next: Context) => {
    addSession.clear()
    setContext(next)
    dockSession.setPlanned(next === 'planned')
    if (next === 'planned') dockSession.open('changes')
  }
  // Installed's drawer: open a draft in Plan view, or start a new one.
  const openPlan = (id: string) => {
    setPlanID(id)
    setMode('planned')
  }
  const createdFromInstalled = async (plan: Plan) => {
    setPlanID(plan.id)
    setMode('planned')
    await saved(plan)
  }
  // After a record (or a repeated one that found the plan already recorded):
  // Installed, with the same physical location and trace (the Workspace reruns
  // the remembered trace when its topology revision changes).
  const recorded = async ({ plan, changes, already }: RecordedInfo) => {
    addSession.clear()
    setPlanID('')
    setContext('installed')
    await refresh()
    const others = draftsOf(
      client.getQueryData<Plan[]>(['plans']) ?? [],
    ).filter((p) => p.id !== plan.id).length
    notify(
      already
        ? [
            { text: '“' },
            { name: plan.name },
            { text: '” was already recorded.' },
          ]
        : recordedMessage(plan.name, changes, others),
    )
  }
  // A draft deleted here: if it is the open one, Installed; the chooser refetches either way.
  const deleted = async (plan: Plan) => {
    if (plan.id === planID || plan.id === selectedPlan?.id) {
      addSession.clear()
      setPlanID('')
      setMode('installed')
    }
    await refresh()
    notify([{ text: 'Draft deleted.' }])
  }
  // Someone else deleted or recorded the draft shown in Plan view (chosen or the first one): it is gone after a refetch.
  const shownDraft = useRef<string | undefined>(undefined)
  useEffect(() => {
    const gone =
      plans.data && context === 'planned'
        ? draftGone(shownDraft.current, plans.data)
        : undefined
    if (!gone) return
    shownDraft.current = undefined
    setPlanID('')
    setMode('installed')
    notify([
      {
        text:
          gone === 'recorded'
            ? 'This draft was recorded'
            : 'This draft was deleted',
      },
    ])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans.data])
  useEffect(() => {
    shownDraft.current = context === 'planned' ? selectedPlan?.id : undefined
  }, [context, selectedPlan?.id])
  // A summary line or conflict link: open the object in Physical, on the
  // proposed topology of the open draft or (for a stale draft) on Installed.
  const goTo = (target: GoTarget, from: 'planned' | 'installed') => {
    const snapshot = from === 'installed' ? installed.data : topology.data
    if (!snapshot) return
    if (from === 'installed') setContext('installed')
    physicalSession.navigate(locationFor(indexSnapshot(snapshot), target))
    setView('physical')
  }
  // A stale draft's planned topology is never asked for; an old failure of it is not an error.
  const error =
    (context === 'planned' && stale ? undefined : topology.error) ??
    installed.error ??
    plans.error
  // The workspace is drawn when everything it needs is already here. A failed refetch of
  // that data keeps it (a quiet line under the header); only a failed first load has no page.
  const ready =
    !!installed.data &&
    !!plans.data &&
    !((context === 'installed' || (selectedID && !stale)) && !topology.data)
  const networks = topology.data?.networks ?? installed.data?.networks ?? []
  // A chosen network that no longer exists falls back to the first network (D54);
  // no choice at all is All networks.
  const networkId = networks.some((n) => n.id === networkChoice)
    ? networkChoice
    : networkChoice
      ? networks[0]?.id
      : undefined
  // The Inventory's Network pill may hold several networks: the header says how many.
  const inventory = useSyncExternalStore(
    inventorySession.subscribe,
    inventorySession.getSnapshot,
  )
  const pillNetworks =
    view === 'inventory'
      ? (inventory.lists[inventory.list].filters.net?.length ?? 0)
      : 0
  // On Conceptual the header shows the network the map shows (D39).
  const mapNetworks = useSyncExternalStore(
    mapSession.subscribe,
    mapSession.networks,
  )
  const mapNetworkId = shownNetworks(mapNetworks, networks)[0]
  useEffect(() => {
    dockSession.setPlanned(context === 'planned')
  }, [context])
  // The address bar (D57): where the app is, and the browser's Back and Forward.
  const physicalAt = useSyncExternalStore(
    physicalSession.subscribe,
    physicalSession.location,
  )
  const treeSelection = useSyncExternalStore(
    mapSession.subscribe,
    mapSession.selection,
  )
  const addressView = isPage(view) ? pageBack : view
  const shownPlan = context === 'planned' ? selectedPlan?.id : undefined
  const rackOf = useCallback(
    (equipmentId: string) =>
      topology.data?.equipment.find((e) => e.id === equipmentId)?.rackId,
    [topology.data],
  )
  const address = useMemo<Address>(
    () => ({
      view: addressView === 'conceptual' ? 'map' : addressView,
      ...(shownPlan ? { plan: shownPlan } : {}),
      ...((addressView === 'conceptual' ? mapNetworkId : networkId)
        ? { net: addressView === 'conceptual' ? mapNetworkId : networkId }
        : {}),
      ...(treeSelection?.kind === 'equipment' ? { sel: treeSelection.id } : {}),
      ...placeAddress(physicalAt, rackOf),
      ...(addressView === 'inventory' ? { list: inventory.list } : {}),
    }),
    [
      addressView,
      shownPlan,
      mapNetworkId,
      networkId,
      treeSelection,
      physicalAt,
      rackOf,
      inventory.list,
    ],
  )
  useAddress({
    address,
    // From the drafts only: a plan that is gone is never "current", so a link to it is answered.
    currentPlan: context === 'planned' ? selectedPlan?.id : undefined,
    drafts: draftIds,
    snapshot:
      topology.data ??
      (context === 'planned' &&
      plans.data &&
      installed.data &&
      (!selectedPlan || stale)
        ? null
        : undefined),
    applyPlan: (plan) => {
      addSession.clear()
      if (plan) openPlan(plan)
      else {
        // A plan id that is no draft (a link to a recorded plan) is forgotten.
        if (planID && draftIds && !draftIds.has(planID)) setPlanID('')
        setMode('installed')
      }
    },
    apply: (a, snap, initial) => {
      setView(a.view === 'map' ? 'conceptual' : a.view)
      setNetworkChoice(a.net)
      if (a.view === 'map' && a.net) mapSession.showNetwork(a.net)
      if (a.sel) mapSession.select({ kind: 'equipment', id: a.sel })
      else if (mapSession.selection()?.kind === 'equipment') mapSession.clear()
      const at = addressLocation(a)
      const place = snap ? resolveLocation(indexSnapshot(snap), at) : at
      // The first load sets the place; a Back or Forward is a step of the app's history too.
      if (initial) physicalSession.replace(place)
      else physicalSession.restore(place)
      if (a.list) inventorySession.setList(a.list)
    },
  })
  return (
    <DockProvider>
      <div
        className={`studio ${context === 'planned' ? 'in-plan' : ''}${arranging ? ' arranging' : ''}`}
      >
        <a
          className="skip-link"
          href="#page"
          onClick={(e) => {
            e.preventDefault()
            document.getElementById('page')?.focus()
          }}
        >
          Skip to the page
        </a>
        <header className="studio-header" inert={arranging || undefined}>
          <div className="brand">
            <span className="brand-mark">
              <Network size={21} />
            </span>
            net<span>top</span>
          </div>
          <ViewSwitch
            view={view}
            onChange={(next) => guarded(() => setView(next))}
          />
          <NetworkSelect
            networks={networks}
            value={view === 'conceptual' ? mapNetworkId : networkId}
            many={pillNetworks > 1 ? pillNetworks : undefined}
            onChange={(id) => {
              // A network chosen on Conceptual is also the map's; All networks only changes the choice.
              if (view === 'conceptual' && id) mapSession.showNetwork(id)
              setNetworkChoice(id)
              // Choosing the network already chosen must still replace "N networks".
              if (view === 'inventory') inventorySession.setHeaderNetwork(id)
            }}
            onManage={() => dockSession.open('networks')}
          />
          <button
            type="button"
            className="find-box"
            aria-haspopup="dialog"
            onClick={() => findSession.open()}
          >
            <Search size={14} aria-hidden="true" />
            <span>Find equipment, a port, a cable label</span>
            <kbd>{findKeyLabel()}</kbd>
          </button>
          <div className="context-switch">
            <button
              className={context === 'installed' ? 'active' : ''}
              aria-pressed={context === 'installed'}
              onClick={() => guarded(() => setMode('installed'))}
            >
              Installed
            </button>
            <button
              className={context === 'planned' ? 'plan active' : 'plan'}
              aria-pressed={context === 'planned'}
              onClick={() => guarded(() => setMode('planned'))}
            >
              <GitBranch size={14} />
              Plan:{' '}
              {selectedPlan ? <Name text={selectedPlan.name} /> : 'New draft'}
            </button>
          </div>
          <EnvironmentBadge />
        </header>
        {refreshing && (
          <div
            className="refresh-bar"
            data-testid="refresh-bar"
            aria-hidden="true"
          />
        )}
        <TabTitle
          snapshot={topology.data}
          view={
            view === 'trace'
              ? 'Trace'
              : view === 'models'
                ? 'Device models'
                : view === 'physical'
                  ? 'Physical'
                  : view === 'inventory'
                    ? 'Inventory'
                    : 'Map'
          }
          planName={context === 'planned' ? selectedPlan?.name : undefined}
        />
        <Rail
          inert={arranging}
          open={!isPage(view) && dock.open ? dock.tab : undefined}
          planned={context === 'planned'}
          changes={changeCount(selectedPlan)}
          onChoose={(tab, button, wasOpen) => {
            if (tab === 'add' && context !== 'planned') {
              statusLog.push([{ text: 'Open a plan to add equipment' }], 'bad')
              return
            }
            // On the Trace page a button leaves the page for that panel.
            if (isPage(view)) closeTracePage(false)
            if (wasOpen) forget()
            else openedFromRail(button)
            dockSession.rail(tab)
          }}
        />
        {/* Before the page in the DOM, so Tab goes rail, dock, page; the grid keeps it between them. */}
        <Dock suppressed={isPage(view)} inert={arranging} />
        <main
          id="page"
          tabIndex={-1}
          className="page-area"
          aria-busy={refreshing}
        >
          {view === 'conceptual' && <h1 className="sr-only">Map</h1>}
          {error && !ready ? (
            <div className="workspace-message" role="alert">
              <h2>Cannot load the workspace</h2>
              <p>{error.message}</p>
              <button className="btn" onClick={() => void refresh()}>
                Retry
              </button>
            </div>
          ) : !installed.data ||
            !plans.data ||
            ((context === 'installed' || (selectedID && !stale)) &&
              !topology.data) ? (
            <div className="workspace-message" role="status">
              Loading infrastructure…
            </div>
          ) : context === 'planned' && !selectedPlan ? (
            <div className="workspace-message">
              Create or select a plan in Changes to begin.
            </div>
          ) : context === 'planned' && selectedPlan && stale ? (
            <StaleCard
              plan={selectedPlan}
              onSaved={saved}
              notify={notify}
              onOpenChanges={() => dockSession.open('changes')}
              onViewInstalled={() => setMode('installed')}
            />
          ) : (
            topology.data && (
              <Workspace
                onFixed={fixed}
                notify={notify}
                onFindHandlers={setFindHandlers}
                key={`${context}:${selectedID ?? 'installed'}`}
                snapshot={topology.data}
                installed={installed.data}
                plan={context === 'planned' ? selectedPlan : undefined}
                onEquipmentAdded={() => dockSession.close()}
                onSelectEquipment={openInspector}
                onManageNetworks={() => dockSession.open('networks')}
                onPlanSaved={saved}
                onRefresh={refresh}
                onOpenAdd={() => dockSession.open('add')}
                onNetworkChange={setNetworkChoice}
                view={view}
                pageBack={pageBack}
                onViewChange={setView}
                onOpenPage={openTracePage}
                onOpenModels={openModelsPage}
                modelsNew={modelsNew}
                onBack={() => closeTracePage()}
                networkId={networkId}
              />
            )
          )}
        </main>
        {installed.data && plans.data && (
          <DockBody tab="changes">
            <ChangesDrawer
              context={context}
              plans={plans.data}
              installed={installed.data}
              drawn={
                context === 'planned' && !stale ? topology.data : undefined
              }
              selected={selectedPlan}
              onSelectPlan={(id) => {
                addSession.clear()
                setPlanID(id)
              }}
              onOpenPlan={openPlan}
              onCreated={createdFromInstalled}
              onSaved={saved}
              onRecorded={recorded}
              onDeleted={deleted}
              onGo={goTo}
              notify={notify}
            />
          </DockBody>
        )}
        {topology.data && (
          <DockBody tab="networks">
            <NetworksDrawer
              snapshot={topology.data}
              onChanged={async (message) => {
                await refresh()
                notify(message)
              }}
            />
          </DockBody>
        )}
        <ShortcutsSheet disabled={arranging} />
        <FindHost
          disabled={arranging}
          items={findHandlers?.items}
          loading={!installed.data || !plans.data}
          onOpen={
            findHandlers
              ? (row) => guarded(() => findHandlers.open(row))
              : undefined
          }
          onShowOnMap={
            findHandlers
              ? (id) => guarded(() => findHandlers.showOnMap(id))
              : undefined
          }
        />
        <StatusLine
          plan={context === 'planned' ? selectedPlan : undefined}
          changes={changeCount(selectedPlan)}
          stale={context === 'planned' && stale}
          revision={installed.data?.revision}
          refreshError={!!error && ready}
          onRetry={() => void refresh()}
        />
      </div>
    </DockProvider>
  )
}

/** What Find needs from the mounted Workspace: its list and the open actions (App owns the dialog). */
interface FindHandlers {
  items: Lazy<FindItems>
  open: (row: FindRow) => void
  showOnMap: (equipmentId: string) => void
}

interface WorkspaceProps {
  /** Tells App what Find can search and open now; null when the Workspace goes away. */
  onFindHandlers: (handlers: FindHandlers | null) => void
  snapshot: Snapshot
  installed: Snapshot
  plan?: Plan
  /** Equipment was added through the box at a unit: the drawer is done. */
  onEquipmentAdded: () => void
  onSelectEquipment: () => void
  /** Opens the Manage networks drawer. */
  onManageNetworks: () => void
  onPlanSaved: (plan: Plan) => Promise<void>
  onRefresh: () => Promise<void>
  /** The Inventory's Add in a plan: opens the Add drawer. */
  onOpenAdd: () => void
  /** The Inventory's Network pill chose one network (or none). */
  onNetworkChange: (networkId: string | undefined) => void
  /** After a direct fix: refetch and toast. */
  onFixed: (message: readonly TextPiece[]) => Promise<void>
  notify: (message: readonly TextPiece[]) => void
  view: MapView
  /** The view the Trace page returns to: it stays mounted under the page. */
  pageBack: Exclude<MapView, PageView>
  onViewChange: (view: MapView) => void
  /** Opens the Trace page (the dock's Open full page, a jack's path, a Way up chip); `dockBefore` is the dock ← Back returns to. */
  onOpenPage: (dockBefore?: DockState) => void
  /** ← Back on the Trace page or the Device models page. */
  onBack: () => void
  /** Opens the Device models page (D51); true starts on a new model. */
  onOpenModels: (startNew?: boolean) => void
  /** The Device models page starts on a new model. */
  modelsNew: boolean
  networkId?: string
}

const noop = () => {}

function Workspace({
  onFindHandlers,
  snapshot,
  installed,
  plan,
  onEquipmentAdded,
  onSelectEquipment,
  onManageNetworks,
  onPlanSaved,
  onRefresh,
  onOpenAdd,
  onNetworkChange,
  onFixed,
  notify,
  view: viewState,
  pageBack,
  onViewChange,
  onOpenPage,
  onBack,
  onOpenModels,
  modelsNew,
  networkId,
}: WorkspaceProps) {
  const dock = useDock()
  // On a full page (Trace, Device models) the view underneath is the one it came from.
  const onTracePage = viewState === 'trace'
  const onModelsPage = viewState === 'models'
  const onPage = onTracePage || onModelsPage
  const view = onPage ? pageBack : viewState
  const [selected, setSelected] = useState(snapshot.equipment[0]?.id ?? '')
  const [physicalError, setPhysicalError] = useState('')
  const [routeIndex, setRouteIndex] = useState(0)
  const [routeFellBack, setRouteFellBack] = useState(false)
  const traceMutation = useMutation({
    mutationFn: (input: { request: TraceRequest; wanted?: RouteRef }) =>
      trace(snapshot.context, input.request, plan?.id, snapshot.revision),
    onSuccess: (data, input) => {
      // The route with the same start and end as before, else the first.
      const chosen = chooseRoute(data, input.wanted)
      const route = data.routes[chosen.index]
      setRouteIndex(chosen.index)
      setRouteFellBack(chosen.fellBack)
      traceSession.selectRoute(route && { start: route.start, end: route.end })
    },
  })
  // A trace the user starts is remembered outside this Workspace, so an
  // Installed/Plan switch (which remounts it) can run it again; clearing forgets it.
  const startTrace = useCallback(
    (request: TraceRequest) => {
      // ← Back returns to the dock as it is now (the page has no dock).
      const before = dockSession.get()
      traceSession.start(request)
      traceSession.setPageView('all')
      setRouteFellBack(false)
      traceMutation.mutate({ request })
      onOpenPage(before)
    },
    [traceMutation.mutate, onOpenPage],
  )
  const clearTrace = useCallback(() => {
    traceSession.clear()
    setRouteFellBack(false)
    traceMutation.reset()
  }, [traceMutation.reset])
  const placement = useMutation({
    mutationFn: (input: Placement) =>
      sendPlanCommand(plan!.id, {
        type: 'move_equipment',
        expectedRevision: plan!.revision,
        placement: input,
      }),
    onSuccess: onPlanSaved,
  })
  const equipment =
    snapshot.equipment.find((e) => e.id === selected) ?? snapshot.equipment[0]
  // The equipment's card is one of the two things Details shows (the other is the tree's node).
  useDetailsTab('equipment', !!equipment, noop, equipment?.id)
  const mapNetworks = useSyncExternalStore(
    mapSession.subscribe,
    mapSession.networks,
  )
  // The map's own network (D39); the header's choice only marks it on Physical.
  const mapNetworkId = shownNetworks(mapNetworks, snapshot.networks)[0]
  // Snapshot-only work, shared by the map and the inspector.
  const index = useMemo(() => indexSnapshot(snapshot), [snapshot])
  const tree = useMemo(() => locationTree(snapshot), [snapshot])
  // Explore's search list: built once per snapshot when the browser is idle, never when a drawer opens.
  const searchItems = useIdleLazy(() => buildSearchItems(index), [index])
  // Find anything's list: the same, once per snapshot when idle (in a plan, the plan's snapshot).
  const findItems = useIdleLazy(
    () => buildFindIndex(index, snapshot),
    [index, snapshot],
  )
  const installedIDs = useMemo(
    () => new Set(installed.equipment.map((e) => e.id)),
    [installed.equipment],
  )
  const installedLinkIDs = useMemo(
    () => new Set(installed.links.map((l) => l.id)),
    [installed.links],
  )
  // In a plan: what is installed, so the page draws proposed plates and cables dashed.
  const planInstalled = useMemo(
    () =>
      plan ? { equipment: installedIDs, links: installedLinkIDs } : undefined,
    [plan, installedIDs, installedLinkIDs],
  )
  const traceResult =
    traceMutation.data?.revision === snapshot.revision
      ? traceMutation.data
      : undefined
  const route =
    traceMutation.data?.revision === snapshot.revision
      ? traceMutation.data.routes[routeIndex]
      : undefined
  // On mount (a context switch) and whenever the topology revision changes, the
  // remembered trace is run again against this snapshot.
  useEffect(() => {
    placement.reset()
    const stored = traceSession.get()
    if (!stored) return traceMutation.reset()
    setRouteFellBack(false)
    traceMutation.mutate({ request: stored.request, wanted: stored.route })
  }, [snapshot.revision])
  const chooseRouteIndex = useCallback(
    (i: number) => {
      setRouteIndex(i)
      setRouteFellBack(false)
      const r = traceMutation.data?.routes[i]
      traceSession.selectRoute(r && { start: r.start, end: r.end })
    },
    [traceMutation.data],
  )
  const select = useCallback(
    (id: string) => {
      setSelected(id)
      onSelectEquipment()
    },
    [onSelectEquipment],
  )
  const selectPort = useCallback(
    (id: string) => {
      const port = snapshot.endpoints.find((p) => p.id === id)
      if (!port) return
      setSelected(port.equipmentId)
      clearTrace()
      onSelectEquipment()
    },
    [snapshot.endpoints, onSelectEquipment, clearTrace],
  )
  const traceFromPort = useCallback(
    (id: string) => {
      const port = snapshot.endpoints.find((p) => p.id === id)
      if (!port) return
      setSelected(port.equipmentId)
      startTrace({ mode: 'distribution', start: id })
    },
    [snapshot.endpoints, startTrace],
  )
  // A site or node name (Explore, the inspector's place line) opens it in Physical.
  const openPlace = useCallback(
    (target: { siteId?: string; nodeId?: string }) => {
      physicalSession.navigate(openLocation(index, target))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  // A hop or a cable end opened in Physical selects its equipment (without the
  // inspector) and shows its rack; the equipment page comes with M4 step 6.
  const openEquipmentPhysical = useCallback(
    (equipmentId: string) => {
      setSelected(equipmentId)
      physicalSession.navigate(openLocation(index, { equipmentId }))
    },
    [index],
  )
  // From the inspector or a hop in either view: the equipment page, with an
  // endpoint selected when given. Selection is shared, so the inspector keeps it.
  const showInPhysical = useCallback(
    (
      equipmentId: string,
      endpointId?: string,
      request?: { edit?: boolean },
    ) => {
      setSelected(equipmentId)
      if (request?.edit) physicalSession.requestEdit(equipmentId)
      physicalSession.navigate(openLocation(index, { equipmentId, endpointId }))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  const openEndpointPhysical = useCallback(
    (endpointId: string) => {
      const owner = index.owner.get(endpointId)
      if (owner) setSelected(owner)
      physicalSession.navigate(openLocation(index, { endpointId }))
    },
    [index],
  )
  const openRack = useCallback(
    (id: string) => {
      physicalSession.navigate(openLocation(index, { rackId: id }))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  // A rack, node or site in Physical (the Inventory's Racks and added containers).
  const showPlace = useCallback(
    (target: { siteId?: string; nodeId?: string; rackId?: string }) => {
      physicalSession.navigate(openLocation(index, target))
      onViewChange('physical')
    },
    [index, onViewChange],
  )
  const canEdit =
    !!plan &&
    snapshot.revision === `${plan.baseRevision}/${plan.id}@${plan.revision}` &&
    !placement.isPending
  // One command to the open draft, then the plan and the planned topology are
  // refreshed (the saved toast included); location and selection are kept. It
  // rejects with the server's own error for the form or confirm that asked.
  const edit = useMemo<PlanEdit | undefined>(
    () =>
      canEdit && plan
        ? async (command) => {
            let saved: Plan
            try {
              // A batch is the same edit: one revision, all or nothing.
              // remove_change (Undo) answers with the plan and the keys it removed.
              saved =
                command.type === 'batch'
                  ? (
                      await sendBatch(
                        plan.id,
                        plan.revision,
                        command.batch.commands,
                      )
                    ).plan
                  : command.type === 'remove_change'
                    ? (
                        await removeChange(
                          plan.id,
                          plan.revision,
                          command.change.key,
                        )
                      ).plan
                    : await sendPlanCommand(plan.id, {
                        ...command,
                        expectedRevision: plan.revision,
                      } as PlanCommand)
            } catch (e) {
              // Another window changed the draft: reload it, and say so in the
              // server's words; the user's edit is not retried.
              if (
                e instanceof APIError &&
                (e.status === 409 || e.status === 404)
              )
                await onRefresh()
              throw e
            }
            await onPlanSaved(saved)
            return saved
          }
        : undefined,
    [canEdit, plan, onPlanSaved],
  )
  const installedContainerIds = useMemo(
    () => containerIds(installed),
    [installed],
  )
  const physicalHistory = useSyncExternalStore(
    physicalSession.subscribe,
    physicalSession.history,
  )
  const current = resolveLocation(index, physicalHistory.current)
  // A click or a drop of a library entry on a free unit opens the small box there (D51), in a
  // plan only; a drop on a rack without a unit opens the rack with the box at the first unit
  // that fits.
  const requestEquipment = useCallback(
    (item: NewItem, rackId: string, unit?: number, half?: 'left' | 'right') => {
      if (!canEdit) return
      addSession.openBox({ item, rackId, unit, ...(half ? { half } : {}) })
      showPlace({ rackId })
      dockSession.open('add')
    },
    [canEdit, showPlace],
  )
  const move = useCallback(
    (
      id: string,
      rackID: string,
      unit?: number,
      half?: 'left' | 'right' | null,
    ) => {
      if (!plan) return
      // Says where it lands: the unit, and the half dropped on or picked in the Move form
      // (null: the whole unit; omitted: the device's current half).
      const next = movePlacement(snapshot, id, rackID, unit, half)
      if (next) placement.mutate(next)
    },
    [plan, snapshot],
  )
  function traceSelectedDevice() {
    if (equipment) {
      startTrace({ mode: 'distribution', device: equipment.id })
    }
  }
  // The hierarchy drawer's Find AGG / BB: the same trace, from this switch.
  const findFromDevice = useCallback(
    (id: string) => {
      setSelected(id)
      startTrace({ mode: 'distribution', device: id })
    },
    [startTrace],
  )
  // The one entry point to the tree (D40): select the equipment and show it on the
  // hierarchy. The canvas opens its node, lights its way up and what depends on it.
  // A server, other device or Lancast is on no tree: its first active device is
  // shown instead; with none, the status line says so and the view stays.
  // Returns whether it moved to the tree.
  const showOnMap = useCallback(
    (asked: string): boolean => {
      const target = mapTarget(index, asked)
      if ('none' in target) {
        notify([
          { name: index.equipment.get(asked)?.name ?? asked },
          { text: " is not cabled, so it is on no network's tree." },
        ])
        return false
      }
      setSelected(target.id)
      onViewChange('conceptual')
      mapSession.select({ kind: 'equipment', id: target.id })
      return true
    },
    [index, notify, onViewChange],
  )
  // A Find result opens in its own place from any view (D57).
  const openFound = useCallback(
    (row: FindRow) => {
      if (row.kind === 'place') {
        showPlace(
          row.place === 'site'
            ? { siteId: row.id }
            : row.place === 'node'
              ? { nodeId: row.id }
              : { rackId: row.id },
        )
        return
      }
      if (!row.equipmentId) return
      showInPhysical(row.equipmentId, row.endpointId)
      // A cable opens at its first end with its card (asked after the move, which drops older requests).
      if (row.kind === 'cable') physicalSession.requestCable(row.id)
    },
    [showPlace, showInPhysical],
  )
  useEffect(() => {
    onFindHandlers({ items: findItems, open: openFound, showOnMap })
    return () => onFindHandlers(null)
  }, [onFindHandlers, findItems, openFound, showOnMap])
  // A passive chip in the drawer, or Full page on a jack's path: Find AGG / BB from that
  // jack (the Trace page opens and says "Tracing…" until the server answers).
  const showJackRoute = traceFromPort
  // A row of the Inventory: select its equipment and open the inspector card.
  const openFromInventory = useCallback(
    (equipmentId: string) => {
      setSelected(equipmentId)
      onSelectEquipment()
    },
    [onSelectEquipment],
  )
  // The Inventory's Delete… and Disconnect…: the inspector on that equipment with
  // the confirm already open (the Inspector takes the request once).
  const [openRequest, setOpenRequest] = useState<OpenRequest>()
  const askDelete = useCallback(
    (equipmentId: string) => {
      openFromInventory(equipmentId)
      setOpenRequest((previous) => ({
        kind: 'delete',
        equipmentId,
        serial: (previous?.serial ?? 0) + 1,
      }))
    },
    [openFromInventory],
  )
  const askDisconnect = useCallback(
    (equipmentId: string, _endpointId: string | undefined, linkId: string) => {
      openFromInventory(equipmentId)
      setOpenRequest((previous) => ({
        kind: 'disconnect',
        equipmentId,
        linkId,
        serial: (previous?.serial ?? 0) + 1,
      }))
    },
    [openFromInventory],
  )
  // Open in inventory (and View its ports): this equipment's ports, from any
  // network; the header's network is cleared so the pill and the header agree.
  const openInInventory = useCallback(
    (equipmentName: string) => {
      inventorySession.openPorts(equipmentName)
      onNetworkChange(undefined)
      onViewChange('inventory')
    },
    [onNetworkChange, onViewChange],
  )
  // Go to cable (the cable card, D52): Inventory's Cables list with only that cable.
  const goToCable = useCallback(
    (linkId: string) => {
      inventorySession.openCable(linkId)
      onNetworkChange(undefined)
      onViewChange('inventory')
    },
    [onNetworkChange, onViewChange],
  )
  const cableActions = useMemo(() => ({ goToCable }), [goToCable])
  // A port or cable chosen in Explore's search opens that jack on its equipment
  // page in Physical, from either view; in the Inventory it opens the card.
  const chooseSearchHit = useCallback(
    (endpointId: string) => {
      const owner = index.owner.get(endpointId)
      if (!owner) return
      if (view === 'physical') return openEndpointPhysical(endpointId)
      if (view === 'inventory') return openFromInventory(owner)
      showInPhysical(owner, endpointId)
    },
    [index, view, openEndpointPhysical, openFromInventory, showInPhysical],
  )
  // Equipment chosen in Explore (a click, or Enter in its search) also opens the inspector.
  const chooseEquipment = useCallback(
    (id: string) => {
      if (view === 'physical') return openEquipmentPhysical(id)
      if (view === 'inventory') return openFromInventory(id)
      // Explore chooses the equipment itself; only what is on a tree is selected
      // there (a server, other device or Lancast is not: Show on map redirects).
      setSelected(id)
      onViewChange('conceptual')
      const target = mapTarget(index, id)
      if ('id' in target && !target.through)
        mapSession.select({ kind: 'equipment', id })
      onSelectEquipment()
    },
    [
      view,
      index,
      openEquipmentPhysical,
      openFromInventory,
      onViewChange,
      onSelectEquipment,
    ],
  )
  const drawerEquipment = equipment && (
    <Inspector
      snapshot={snapshot}
      index={index}
      equipment={equipment}
      installedIDs={installedIDs}
      onFindFromDevice={traceSelectedDevice}
      // Leaving the card for the map: Details shows the tree's node (D57: the one chosen last).
      onShowOnMap={(id) => {
        // An uncabled server stays on its card (the status line says why).
        if (showOnMap(id)) dockSession.showDetails('node')
      }}
      onShowInPhysical={showInPhysical}
      onOpenInInventory={openInInventory}
      openRequest={openRequest}
      onOpenRequestHandled={() => setOpenRequest(undefined)}
      onOpenPlace={openPlace}
      onOpenRack={openRack}
      edit={edit}
      installedLinkIDs={installedLinkIDs}
    />
  )
  const dockErrors = (
    <>
      {placement.error && (
        <p role="alert" className="inline-error">
          {placement.error.message}
          <button className="text-button" onClick={() => void onRefresh()}>
            Refresh draft
          </button>
        </p>
      )}
    </>
  )
  return (
    <CableActions.Provider value={cableActions}>
      <div className={`workspace-canvas${onPage ? ' page-open' : ''}`}>
        <PatchingHost
          snapshot={snapshot}
          index={index}
          edit={edit}
          planName={plan?.name}
        />
        <SetModelHost
          snapshot={snapshot}
          onFixed={onFixed}
          onManageModels={() => onOpenModels()}
        />
        {view === 'conceptual' ? (
          <ConceptualMap
            snapshot={snapshot}
            index={index}
            installedIDs={installedIDs}
            installedLinkIDs={installedLinkIDs}
            route={route}
            networkId={mapNetworkId}
            onSelect={select}
            onFindDevice={findFromDevice}
            onShowInPhysical={showInPhysical}
            onShowPlace={showPlace}
            onTraceJack={showJackRoute}
            installedContainerIds={installedContainerIds}
          />
        ) : view === 'inventory' ? (
          <InventoryPage
            snapshot={snapshot}
            index={index}
            installed={installed}
            installedIDs={installedIDs}
            installedLinkIDs={installedLinkIDs}
            planName={plan?.name}
            plan={plan}
            canEdit={canEdit}
            networkId={networkId}
            onNetworkChange={onNetworkChange}
            notify={notify}
            onOpenAdd={onOpenAdd}
            onRefresh={onRefresh}
            onOpenEquipment={openFromInventory}
            onShowOnMap={showOnMap}
            onShowInPhysical={showInPhysical}
            onAskDelete={askDelete}
            onAskDisconnect={askDisconnect}
            onViewPorts={openInInventory}
            onShowPlace={showPlace}
            edit={edit}
            onFixed={onFixed}
          />
        ) : (
          <PhysicalExplorer
            planId={plan?.id}
            onFixed={onFixed}
            snapshot={snapshot}
            index={index}
            route={route}
            networkId={networkId}
            installedLinkIDs={installedLinkIDs}
            selectedEquipmentId={selected}
            installedIds={installedIDs}
            planName={plan?.name}
            canEdit={canEdit}
            edit={edit}
            installedContainerIds={installedContainerIds}
            onMoveEquipment={move}
            onCreateEquipment={requestEquipment}
            onManageNetworks={onManageNetworks}
            onEquipmentAdded={onEquipmentAdded}
            onSelectEquipment={setSelected}
            onFindFromEndpoint={traceFromPort}
            onFullPage={showJackRoute}
            onShowOnMap={showOnMap}
            onOpenHistory={(id) => dockSession.openHistory(id)}
            onOpenInInventory={openInInventory}
            onError={setPhysicalError}
          />
        )}
        <DockBody tab="add">
          <LibraryItems
            canEdit={canEdit}
            tree={tree}
            near={{ siteId: current.siteId, nodeId: current.nodeId }}
            rackShown={
              view === 'physical' && current.level === 'rack'
                ? current.rackId
                : undefined
            }
            onOpenRack={openRack}
            onOpenModels={onOpenModels}
          />
        </DockBody>
        <DockBody tab="explore">
          <Explorer
            snapshot={snapshot}
            index={index}
            searchItems={searchItems}
            selected={selected}
            onChoose={chooseEquipment}
            onChooseHit={chooseSearchHit}
            onOpenRack={openRack}
            onOpenPlace={openPlace}
            canEdit={canEdit}
          />
        </DockBody>
        <DockBody tab="history">
          {dock.historyFor && (
            <>
              <p className="muted">
                History of{' '}
                <Name
                  text={
                    index.equipment.get(dock.historyFor)?.name ??
                    dock.historyFor
                  }
                />
              </p>
              <HistoryTab
                key={dock.historyFor}
                equipmentId={dock.historyFor}
                endpoints={installed.endpoints}
              />
            </>
          )}
        </DockBody>
        {dock.details !== 'node' && (
          <DockBody
            tab="details"
            title={equipment ? <Name text={equipment.name} /> : undefined}
            subtitle={equipment ? undefined : DETAILS_EMPTY}
          >
            {drawerEquipment}
            {dockErrors}
          </DockBody>
        )}
        <DockBody tab="settings">
          <SettingsPanel />
        </DockBody>
        {!onPage &&
          (view === 'conceptual' || view === 'physical') &&
          traceSession.get() && (
            <RouteChip
              snapshot={snapshot}
              request={traceSession.get()!.request}
              result={traceResult}
              routeIndex={routeIndex}
              belowBar={view === 'physical'}
              onOpen={() => onOpenPage()}
              onClear={clearTrace}
            />
          )}
        {onTracePage && (
          <TracePage
            snapshot={snapshot}
            index={index}
            installed={planInstalled}
            result={traceResult}
            pending={traceMutation.isPending}
            error={traceMutation.error?.message}
            onRefresh={() => void onRefresh()}
            routeIndex={routeIndex}
            onRoute={chooseRouteIndex}
            onBack={onBack}
            onOpen={showInPhysical}
            onShowOnMap={() => onViewChange('conceptual')}
            onTraceDevice={findFromDevice}
            planName={plan?.name}
            note={routeFellBack ? ROUTE_NOT_HERE : undefined}
          />
        )}
        {onModelsPage && (
          <ModelsPage
            installed={installed}
            inPlan={!!plan}
            startNew={modelsNew}
            onBack={onBack}
            onFixed={onFixed}
          />
        )}
        {placement.error &&
          !(
            dock.open &&
            dock.tab === 'details' &&
            dock.details === 'equipment'
          ) && (
            <div role="alert" className="error-toast">
              {placement.error.message}
              <button
                onClick={() => placement.reset()}
                className="icon-button"
                aria-label="Dismiss placement error"
              >
                <X size={16} />
              </button>
            </div>
          )}
        {physicalError && (
          <div role="alert" className="error-toast">
            {physicalError}
            <button
              onClick={() => setPhysicalError('')}
              className="icon-button"
              aria-label="Dismiss error"
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </CableActions.Provider>
  )
}

/** Explore's search text while the details tab has the dock, session-only. */
const exploreSearch = { text: '' }

function Explorer({
  snapshot,
  index,
  searchItems,
  selected,
  onChoose,
  onChooseHit,
  onOpenRack,
  onOpenPlace,
  canEdit,
}: {
  snapshot: Snapshot
  index: SnapshotIndex
  /** Ports and cables the search can find; built when the browser is idle. */
  searchItems: Lazy<SearchItems>
  selected: string
  /** Select the equipment on the tree and open the inspector. */
  onChoose: (id: string) => void
  /** A port or cable found by the search: open that endpoint (Physical), or select its equipment and filter the inspector (Conceptual). */
  onChooseHit: (endpointId: string) => void
  onOpenRack: (id: string) => void
  /** A site or node name opens it in Physical, from either view. */
  onOpenPlace: (target: { siteId?: string; nodeId?: string }) => void
  canEdit: boolean
}) {
  const [search, setSearch] = useState(exploreSearch.text)
  // When the tree's node details take the dock the text waits for its return;
  // any other way out of Explore forgets it.
  const typed = useRef(search)
  typed.current = search
  useEffect(
    () => () => {
      const now = dockSession.get()
      exploreSearch.text =
        now.open && now.tab === 'details' && now.details === 'node'
          ? typed.current
          : ''
    },
    [],
  )
  // The lists follow the typing about 150 ms behind it.
  const settled = useDebounced(search)
  const hits = useMemo(
    () =>
      settled.trim()
        ? searchExplore(searchItems.get(), settled)
        : searchExplore(
            { ports: [], cables: [], firstEnd: new Map(), pieces: new Map() },
            '',
          ),
    [searchItems, settled],
  )
  const tree = useMemo(() => filterTree(snapshot, settled), [snapshot, settled])
  const handlers = useRef<TreeHandlers>({
    onChoose,
    onOpenRack,
    onOpenPlace,
  })
  handlers.current = { onChoose, onOpenRack, onOpenPlace }
  return (
    <>
      <label className="search">
        <Search size={17} />
        <input
          aria-label="Find equipment"
          placeholder="Find equipment…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(event) => {
            // Enter chooses the first match: names by prefix first, then the rest.
            if (event.key !== 'Enter') return
            const first = searchEquipment(snapshot.equipment, search)[0]
            if (first) onChoose(first.id)
          }}
        />
      </label>
      {/* With search text, sites, nodes and racks without a match are hidden. */}
      <ExplorerTree
        tree={tree}
        selected={selected}
        canEdit={canEdit}
        handlers={handlers}
      />
      {(
        [
          ['Ports', 'search-port', hits.ports],
          ['Cables', 'search-cable', hits.cables],
        ] as const
      ).map(
        ([title, testId, group]) =>
          group.rows.length > 0 && (
            <section key={title} className="explore-hits">
              <h3 className="explore-heading">{title}</h3>
              {group.rows.map((row) => (
                <button
                  key={row.id}
                  className="search-hit"
                  data-testid={testId}
                  data-id={row.id}
                  onClick={() => onChooseHit(row.openEndpointId)}
                >
                  <span className="dot" />
                  <span>
                    <Pieces pieces={row.pieces} />
                  </span>
                </button>
              ))}
              {group.more > 0 && (
                <p className="muted">{group.more} more · refine the search.</p>
              )}
            </section>
          ),
      )}
      {search.trim() &&
        tree.length === 0 &&
        hits.ports.rows.length === 0 &&
        hits.cables.rows.length === 0 && (
          <p className="muted">No equipment matches.</p>
        )}
    </>
  )
}

interface TreeHandlers {
  onChoose: (id: string) => void
  onOpenRack: (id: string) => void
  onOpenPlace: (target: { siteId?: string; nodeId?: string }) => void
}

/**
 * Explorer's site → node → rack → equipment tree. Typing in the search box
 * re-renders the Explorer, not this: a campus has 1,500 rows. The handlers are
 * read when clicked, so they are never stale.
 */
const ExplorerTree = memo(
  function ExplorerTree({
    tree,
    selected,
    canEdit,
    handlers,
  }: {
    tree: ReturnType<typeof filterTree>
    selected: string
    canEdit: boolean
    handlers: { current: TreeHandlers }
  }) {
    const { onChoose, onOpenRack, onOpenPlace } = {
      onChoose: (id: string) => handlers.current.onChoose(id),
      onOpenRack: (id: string) => handlers.current.onOpenRack(id),
      onOpenPlace: (t: { siteId?: string; nodeId?: string }) =>
        handlers.current.onOpenPlace(t),
    }
    return (
      <>
        {tree.map(({ site, nodes }) => (
          <section key={site.id} className="explorer-site">
            <h3>
              <MapPin size={16} />
              <button
                className="location-name"
                aria-label={`Open ${site.name} in Physical`}
                title="Open in Physical"
                onClick={() => onOpenPlace({ siteId: site.id })}
              >
                <Name text={site.name} />
              </button>
            </h3>
            {nodes.map(({ node, racks }) => (
              <section key={node.id} className="explorer-node">
                <h4>
                  <Building2 size={15} />
                  <button
                    className="location-name"
                    aria-label={`Open ${node.name} in Physical`}
                    title="Open in Physical"
                    onClick={() => onOpenPlace({ nodeId: node.id })}
                  >
                    <Name text={node.name} />
                  </button>
                </h4>
                {racks.map(({ rack, equipment }) => (
                  <section className="tree-rack" key={rack.id}>
                    <button
                      className="rack-link"
                      onClick={() => onOpenRack(rack.id)}
                    >
                      <Server size={15} />
                      <Name text={rack.name} />
                      <small>{rack.units}U ↗</small>
                    </button>
                    {equipment.map((e) => (
                      <button
                        className={`tree-equipment ${selected === e.id ? 'active' : ''}`}
                        draggable={canEdit}
                        onDragStart={(event) => {
                          event.dataTransfer.setData(
                            'application/x-nettop-item',
                            `equipment:${e.id}`,
                          )
                          event.dataTransfer.effectAllowed = 'copyMove'
                        }}
                        key={e.id}
                        onClick={() => onChoose(e.id)}
                      >
                        <span className="dot" />
                        <Name text={e.name} />
                        <small>{unitText(e)}</small>
                      </button>
                    ))}
                  </section>
                ))}
              </section>
            ))}
          </section>
        ))}
      </>
    )
  },
  (a, b) =>
    a.tree === b.tree && a.selected === b.selected && a.canEdit === b.canEdit,
)
