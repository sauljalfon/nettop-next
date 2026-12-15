import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import Icon from '../shared/ui/Icon'
import type { Plan, Snapshot } from '../shared/types'
import type { TextPiece } from '../shared/textPieces'
import { useIdleLazy, type Lazy } from '../shared/lazy'
import ConceptualMap from '../features/map/ConceptualMap'
import { useDetailsTab } from '../features/frame/useDetailsTab'
import {
  buildFindIndex,
  type FindItems,
  type FindRow,
} from '../features/find/findIndex'
import { dockSession, useDock, type DockState } from '../features/frame/dock'
import { buildSearchItems } from '../features/explore/portSearch'
import { CableActions } from '../features/paths/cableActions'
import { physicalSession } from '../features/physical/physicalSession'
import { traceSession } from '../features/pathfinding/traceSession'
import { mapSession, shownNetworks } from '../features/map/mapSession'
import {
  isAccountPage,
  type MapView,
  type PageView,
} from '../features/map/MapControls'
import RouteChip from '../features/trace/RouteChip'
import type { AuditTarget } from '../features/audit/lines'
import { useQuery } from '@tanstack/react-query'
import { switchModels } from '../shared/api'
import { MODELS_KEY } from '../features/models/useSwitchModels'
import SetModelHost from '../features/models/SetModelHost'
import { locationTree } from '../features/patching/patching'
import Inspector from '../features/inspector/Inspector'
import { indexSnapshot } from '../features/map/snapshotIndex'
import { containerIds } from '../features/planning/containers'
import PatchingHost from '../features/patching/PatchingHost'
import { resolveLocation } from '../features/physical/location'
import {
  AuditView,
  InventoryView,
  ModelsView,
  PhysicalView,
  RequestsView,
  TraceView,
  UsersView,
} from './lazyViews'
import { useWorkspaceTrace } from './useWorkspaceTrace'
import { usePlanEdit } from './usePlanEdit'
import { useWorkspaceOpeners } from './useWorkspaceOpeners'
import WorkspaceDock from './WorkspaceDock'

const ROUTE_NOT_HERE =
  'The selected route is not in this context; showing the first.'

/** What Find needs from the mounted Workspace: its list and the open actions (App owns the dialog). */
export interface FindHandlers {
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
  /** ← Back on a full page (Trace, Device models, M7's pages). */
  onBack: () => void
  /** Opens the Device models page (D51); true starts on a new model. */
  onOpenModels: (startNew?: boolean) => void
  /** The Device models page starts on a new model. */
  modelsNew: boolean
  networkId?: string
  /** Every plan, so an Audit line's plan opens only while it exists. */
  plans?: readonly Plan[]
  /** An Audit line's plan: a draft opens in Plan, a recorded one in Installed's Changes. */
  onOpenPlan?: (id: string) => void
  /** Requested drafts' Open (M7): the draft in Plan, on its Review page. */
  onOpenRequested?: (id: string) => void
}

const noop = () => {}

/** One context's topology drawn: the view, the dock's panels, the full pages and the trace. */
export default function Workspace({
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
  plans,
  onOpenPlan,
  onOpenRequested,
}: WorkspaceProps) {
  const dock = useDock()
  // On a full page (Trace, Device models, M7's pages) the view underneath is the one it came from.
  const onTracePage = viewState === 'trace'
  const onModelsPage = viewState === 'models'
  const accountPage = isAccountPage(viewState) ? viewState : undefined
  const onPage = onTracePage || onModelsPage || !!accountPage
  const view = onPage ? pageBack : viewState
  const [selected, setSelected] = useState(snapshot.equipment[0]?.id ?? '')
  const [physicalError, setPhysicalError] = useState('')
  const {
    startTrace,
    clearTrace,
    rerun,
    chooseRouteIndex,
    routeIndex,
    routeFellBack,
    traceResult,
    route,
    pending: tracePending,
    error: traceError,
  } = useWorkspaceTrace(snapshot, plan, onOpenPage)
  const { placement, canEdit, editWhy, edit, move } = usePlanEdit(
    snapshot,
    plan,
    onPlanSaved,
    onRefresh,
  )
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
  // On mount (a context switch) and whenever the topology revision changes, the
  // remembered trace is run again against this snapshot.
  useEffect(() => {
    placement.reset()
    rerun()
  }, [snapshot.revision])
  const installedContainerIds = useMemo(
    () => containerIds(installed),
    [installed],
  )
  const physicalHistory = useSyncExternalStore(
    physicalSession.subscribe,
    physicalSession.history,
  )
  const current = resolveLocation(index, physicalHistory.current)
  const {
    select,
    traceFromPort,
    openPlace,
    showInPhysical,
    openRack,
    showPlace,
    requestEquipment,
    findFromDevice,
    showOnMap,
    openFound,
    openFromInventory,
    openRequest,
    clearOpenRequest,
    askDelete,
    askDisconnect,
    openInInventory,
    cableActions,
    chooseSearchHit,
    chooseEquipment,
    canOpenAuditObject,
    openAuditObject,
  } = useWorkspaceOpeners({
    snapshot,
    index,
    view,
    canEdit,
    setSelected,
    onSelectEquipment,
    onViewChange,
    onNetworkChange,
    startTrace,
    notify,
  })
  // A name in an Audit line (M7): its object, a plan, a network or a device model
  // (the models are read only while Audit is open, to know which still exist).
  const models = useQuery({
    queryKey: MODELS_KEY,
    queryFn: ({ signal }) => switchModels(signal),
    enabled: accountPage === 'audit',
  })
  const canOpenAudit = useCallback(
    (target: AuditTarget) =>
      target.kind === 'network'
        ? snapshot.networks.some((n) => n.id === target.id)
        : target.kind === 'model'
          ? !!models.data?.some((m) => m.id === target.id)
          : target.kind === 'plan'
            ? !!onOpenPlan && !!plans?.some((p) => p.id === target.id)
            : canOpenAuditObject(target),
    [snapshot.networks, models.data, plans, onOpenPlan, canOpenAuditObject],
  )
  const openAudit = (target: AuditTarget) => {
    if (target.kind === 'network') {
      // The dock is not drawn over a page: back to the view, then Manage networks.
      onBack()
      onManageNetworks()
    } else if (target.kind === 'model') onOpenModels()
    else if (target.kind === 'plan') onOpenPlan?.(target.id)
    else openAuditObject(target)
  }
  function traceSelectedDevice() {
    if (equipment) {
      startTrace({ mode: 'distribution', device: equipment.id })
    }
  }
  useEffect(() => {
    onFindHandlers({ items: findItems, open: openFound, showOnMap })
    return () => onFindHandlers(null)
  }, [onFindHandlers, findItems, openFound, showOnMap])
  // A passive chip in the drawer, or Full page on a jack's path: Find AGG / BB from that
  // jack (the Trace page opens and says "Tracing…" until the server answers).
  const showJackRoute = traceFromPort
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
      onOpenRequestHandled={clearOpenRequest}
      onOpenPlace={openPlace}
      onOpenRack={openRack}
      edit={edit}
      installedLinkIDs={installedLinkIDs}
    />
  )
  const dockErrors = (
    <>
      {placement.error?.message && (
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
          editWhy={editWhy}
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
          <InventoryView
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
          <PhysicalView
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
            editWhy={editWhy}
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
        <WorkspaceDock
          snapshot={snapshot}
          index={index}
          installed={installed}
          view={view}
          current={current}
          tree={tree}
          searchItems={searchItems}
          selected={selected}
          equipment={equipment}
          canEdit={canEdit}
          editWhy={editWhy}
          details={
            <>
              {drawerEquipment}
              {dockErrors}
            </>
          }
          onOpenRack={openRack}
          onOpenPlace={openPlace}
          onOpenModels={onOpenModels}
          onChoose={chooseEquipment}
          onChooseHit={chooseSearchHit}
        />
        {!onPage &&
          (view === 'conceptual' || view === 'physical') &&
          traceSession.get() && (
            <RouteChip
              snapshot={snapshot}
              request={traceSession.get()!.request}
              result={traceResult}
              routeIndex={routeIndex}
              place={view === 'physical' ? 'physical' : 'tree'}
              onOpen={() => onOpenPage()}
              onClear={clearTrace}
            />
          )}
        {onTracePage && (
          <TraceView
            snapshot={snapshot}
            index={index}
            installed={planInstalled}
            result={traceResult}
            pending={tracePending}
            error={traceError?.message}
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
          <ModelsView
            installed={installed}
            inPlan={!!plan}
            startNew={modelsNew}
            onBack={onBack}
            onFixed={onFixed}
          />
        )}
        {accountPage === 'requests' && (
          <RequestsView
            plans={plans}
            onBack={onBack}
            onOpen={(id) => onOpenRequested?.(id)}
          />
        )}
        {accountPage === 'users' && (
          <UsersView
            onBack={onBack}
            onManageNetworks={() => {
              onBack()
              onManageNetworks()
            }}
            onOpenModels={() => onOpenModels()}
          />
        )}
        {accountPage === 'audit' && (
          <AuditView
            onBack={onBack}
            canOpen={canOpenAudit}
            onOpen={openAudit}
          />
        )}
        {placement.error?.message &&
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
                <Icon name="close" />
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
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>
    </CableActions.Provider>
  )
}
