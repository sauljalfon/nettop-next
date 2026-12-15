import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import type { Route, Snapshot } from '../../shared/types'
import {
  childCounts as countChildren,
  isProposed,
} from '../planning/containers'
import CopyRackLayout from '../planning/CopyRackLayout'
import type { PlanEdit } from '../planning/editing'
import { colorOf, networkColors } from '../map/networkColors'
import type { SnapshotIndex } from '../map/snapshotIndex'
import {
  filterRackPreviews,
  locationKey,
  openLocation,
  rackPreviews,
  showsRackSearch,
  scopeNote,
} from './explorerModel'
import { breadcrumbs } from './history'
import { buildInventory, rackEquipment, routeMarks } from './inventory'
import { rackFacts, rackFill } from './rackFill'
import NodeLevel from './NodeLevel'
import EquipmentPage from './EquipmentPage'
import RackLevel from './RackLevel'
import EquipmentBar from './EquipmentBar'
import type { MenuItem } from './MoreMenu'
import { equipmentMenu } from './equipmentMenu'
import { useWhyNot } from '../account/session'
import { statusLog } from '../frame/statusLog'
import DeleteEquipment from '../planning/DeleteEquipment'
import DuplicateEquipment from '../planning/DuplicateEquipment'
import PlacementEditor from '../planning/PlacementEditor'
import NetworksForm from '../planning/NetworksForm'
import { hasNetworksForm } from '../planning/networksModel'
import { locationTree } from '../patching/patching'
import { hasPorts, sideLabel } from '../../shared/equipment'
import { equipmentFacts, faceMarks, pageFace } from './equipmentModel'
import { networksOf } from '../../shared/networks'
import Facts, { type Fact } from '../../shared/ui/Facts'
import PrintSheet from './PrintSheet'
import { currentStep, routeName, trailSteps } from './trail'
import { switchSide } from './detail'
import { rackElevation, rackNeighbours } from './elevation'
import {
  chosenUnit,
  physicalSession,
  type PhysicalSession,
} from './physicalSession'
import RoomStrip from './RoomStrip'
import { stripMode } from './roomStripModel'
import type { FocusRequest } from './FaceView'
import { resolveLocation } from './location'
import SiteCanvas from './SiteCanvas'
import SitesGrid from './SitesGrid'
import './physical.css'
import type { TextPiece } from '../../shared/textPieces'
import Name from '../../shared/ui/Name'
import { plural } from './text'
import type { NewItem } from '../planning/boxModel'
import PageHead from '../../shared/ui/PageHead'
import { setModelSession } from '../models/setModelSession'
import Pieces from '../../shared/ui/Pieces'
import Icon from '../../shared/ui/Icon'
import { useNodeRackLayout } from '../../shared/api'
import type { RackPlace } from '../../shared/types'
import { gridRows, placeRacks, type GridRack } from './rackGrid'
import { useArrange } from './useArrange'
import {
  ArrangeBar,
  ArrangeEntry,
  ArrangeLive,
  NODE_BACK,
} from './ArrangeRacks'

const NO_PLACES: RackPlace[] = []

interface Props {
  snapshot: Snapshot
  /** The open plan's ID (the uplinks request needs it). */
  planId?: string
  index: SnapshotIndex
  /** The selected route; its marks are the only trace information used here. */
  route?: Route
  networkId?: string
  installedLinkIDs: ReadonlySet<string>
  /** The workspace's selected equipment; ringed in its rack and written on the root. */
  selectedEquipmentId?: string
  /** Installed equipment IDs; any other equipment is proposed (marked in a plan). */
  installedIds: ReadonlySet<string>
  /** The plan's name in a plan; sheets say Proposed with it. */
  planName?: string
  /** In a plan: drops and drags are on. */
  canEdit: boolean
  /** Set in a current plan: add and delete containers, delete equipment, connect and disconnect. */
  edit?: PlanEdit
  /** M7 T6: why this account cannot change the open draft (its controls stay, off). */
  editWhy?: string
  /** After a direct fix: refetch and toast. */
  onFixed: (message: readonly TextPiece[]) => Promise<void>
  /** Installed sites, nodes and racks; any other container is proposed (marked in a plan). */
  installedContainerIds: ReadonlySet<string>
  /** `half` null: the whole unit; omitted: the device's current half. */
  onMoveEquipment: (
    equipmentId: string,
    rackId: string,
    unit?: number,
    half?: 'left' | 'right' | null,
  ) => void
  onCreateEquipment: (
    item: NewItem,
    rackId: string,
    unit?: number,
    half?: 'left' | 'right',
  ) => void
  /** The add box at a unit: its Manage networks… hint. */
  onManageNetworks: () => void
  /** Equipment was added through the box: the Add drawer is done. */
  onEquipmentAdded: () => void
  /** Selects equipment (a click on a rack block, or an endpoint opened), without the inspector. */
  onSelectEquipment: (equipmentId: string) => void
  /** Find AGG / BB from one endpoint; the results show in the overlay. */
  onFindFromEndpoint: (endpointId: string) => void
  /** Full page ⤢ on a cabled jack's path: Find AGG / BB from it, on the Trace page. */
  onFullPage: (endpointId: string) => void
  /** Show an equipment on the conceptual map. */
  onShowOnMap: (equipmentId: string) => void
  /** The equipment page's ⋯ History: opens the dock's History tab for it. */
  onOpenHistory: (equipmentId: string) => void
  /** The equipment page's Open in inventory. */
  onOpenInInventory: (equipmentName: string) => void
  onError: (message: string) => void
  session?: PhysicalSession
}

/**
 * Sites → site → node → rack. Shows the complete physical inventory; the
 * selected network and route only mark it. Navigation state is the session's,
 * so it survives view and Installed/Plan switches. The root carries the model
 * (level, location, route marks, positions) for tests and tools.
 */
export default function PhysicalExplorer({
  snapshot,
  planId,
  index,
  route,
  networkId,
  installedLinkIDs,
  selectedEquipmentId,
  installedIds,
  planName,
  canEdit,
  edit,
  editWhy,
  onFixed,
  installedContainerIds,
  onMoveEquipment,
  onCreateEquipment,
  onManageNetworks,
  onEquipmentAdded,
  onSelectEquipment,
  onFindFromEndpoint,
  onFullPage,
  onShowOnMap,
  onOpenHistory,
  onOpenInInventory,
  onError,
  session = physicalSession,
}: Props) {
  const history = useSyncExternalStore(session.subscribe, session.history)
  const location = useMemo(
    () => resolveLocation(index, history.current),
    [index, history.current],
  )
  const inv = useMemo(() => buildInventory(snapshot, index), [snapshot, index])
  const marks = useMemo(() => routeMarks(index, route), [index, route])
  // Containers only in this plan, and what each container holds (for Delete).
  const proposedIds = useMemo(
    () =>
      new Set(
        [...snapshot.sites, ...snapshot.nodes, ...snapshot.racks]
          .map((x) => x.id)
          .filter((id) => isProposed(snapshot, installedContainerIds, id)),
      ),
    [snapshot, installedContainerIds],
  )
  const childCounts = useMemo(() => countChildren(snapshot), [snapshot])
  const tree = useMemo(() => locationTree(snapshot), [snapshot])
  const colors = useMemo(
    () => networkColors(snapshot.networks),
    [snapshot.networks],
  )
  const crumbs = useMemo(() => breadcrumbs(index, location), [index, location])
  // The chosen network is a marker only; one that does not exist is ignored.
  const selectedNetwork = snapshot.networks.some((n) => n.id === networkId)
    ? networkId
    : undefined
  const [search, setSearch] = useState({ node: '', text: '' })
  const [positions, setPositions] = useState('')
  const [fittedSite, setFittedSite] = useState<string>()
  const [sheet, setSheet] = useState<'rack' | 'equipment'>()

  const go = (target: Parameters<typeof openLocation>[1]) =>
    session.navigate(openLocation(index, target))
  // Stable, so the memoised RoomStrip is not redrawn by every render here.
  const openRack = useCallback(
    (rackId: string) => session.navigate(openLocation(index, { rackId })),
    [session, index],
  )
  const openEndpoint = (endpointId: string) => {
    go({ endpointId })
    const equipmentId = index.owner.get(endpointId)
    if (equipmentId) onSelectEquipment(equipmentId)
  }

  const nodeId = location.nodeId ?? ''
  // The node's racks: its cards, and the row of mini racks above a rack.
  // The same on both levels, so node → rack keeps them.
  const wantsRacks = location.level === 'node' || location.level === 'rack'
  const previews = useMemo(
    () =>
      wantsRacks
        ? rackPreviews(snapshot, inv, nodeId, {
            marks,
            networkId: selectedNetwork,
            installedIds,
          })
        : [],
    [wantsRacks, snapshot, inv, nodeId, marks, selectedNetwork, installedIds],
  )
  // The node's places (C2): saved for an installed node; a node only in a
  // draft has none (its read is off, which is not loading).
  const placesKnown = wantsRacks && installedContainerIds.has(nodeId)
  const rackLayout = useNodeRackLayout(nodeId, placesKnown)
  const layoutLoading = placesKnown && rackLayout.isPending
  const saved = rackLayout.data?.places ?? NO_PLACES
  const gridRacks = useMemo<GridRack[]>(
    () =>
      previews.map((p) => ({
        rackId: p.rackId,
        name: p.name,
        draftOnly: proposedIds.has(p.rackId),
      })),
    [previews, proposedIds],
  )
  const grid = useMemo(() => placeRacks(gridRacks, saved), [gridRacks, saved])
  const arrange = useArrange({
    nodeId,
    shown: location.level === 'node',
    grid,
    racks: gridRacks,
    saved,
    planName,
  })
  // Arrange racks needs the saved places read: otherwise Done would overwrite them.
  const showsArrange = gridRacks.some((r) => !r.draftOnly)
  // M7 T6 (answer 5a): saving the racks' places needs a Planner.
  const layoutWhy = useWhyNot('layout')
  const arrangeOff = layoutWhy
    ? layoutWhy
    : !placesKnown
      ? undefined
      : rackLayout.isError
        ? 'The saved places could not be read; try again later'
        : !rackLayout.isSuccess
          ? 'Reading the saved places…'
          : undefined
  const rackId = location.rackId ?? ''
  const rack = snapshot.racks.find((r) => r.id === rackId)
  // How full the rack is, of what it draws (in a plan, installed and proposed).
  const fill = useMemo(
    () =>
      rack ? rackFill(rack.units, rackEquipment(inv, rack.id)) : undefined,
    [rack, inv],
  )
  const rackRows = useMemo(
    () =>
      location.level === 'rack' || location.level === 'equipment'
        ? rackElevation(inv, rackId, {
            marks,
            selectedEquipmentId,
            networkId: selectedNetwork,
            installedIds,
          })
        : [],
    [
      location.level,
      inv,
      rackId,
      marks,
      selectedEquipmentId,
      selectedNetwork,
      installedIds,
    ],
  )
  const equipment = location.equipmentId
    ? index.equipment.get(location.equipmentId)
    : undefined
  const onPage = location.level === 'equipment' && !!equipment
  const face = useMemo(
    () =>
      onPage
        ? pageFace(index, equipment!, location.side, {
            marks,
            selectedEndpointId: location.endpointId,
          })
        : undefined,
    [onPage, index, equipment, location.side, location.endpointId, marks],
  )
  const faceMark = face ? faceMarks(face) : undefined
  // The head's facts strip (R5): what the details sentence said, without the place.
  const facts: Fact[] | undefined =
    onPage && equipment
      ? equipmentFacts(equipment, face, {
          side:
            face && face.kind !== 'switch'
              ? (location.side ?? 'front')
              : undefined,
          networks: snapshot.networks,
          networkIds: networksOf(index, equipment),
        }).map((f) => ({
          label: f.label,
          value:
            'networks' in f ? (
              f.networks.map((n, i) => (
                <span key={n.id} className="fact-network">
                  {i > 0 && ', '}
                  <i
                    className="fact-dot"
                    aria-hidden="true"
                    style={{ background: colorOf(colors, n.id) }}
                  />
                  <Name text={n.name} />
                </span>
              ))
            ) : (
              <Pieces pieces={f.value} />
            ),
        }))
      : undefined
  // Edit details in the head opens the editor under it (a new number asks again).
  const [editAsk, setEditAsk] = useState(0)
  const neighbours = useMemo(
    () =>
      onPage
        ? rackNeighbours(inv, location.rackId ?? '', location.equipmentId!)
        : {},
    [onPage, inv, location.rackId, location.equipmentId],
  )
  const neighbour = (id?: string) =>
    id && index.equipment.get(id)
      ? { id, name: index.equipment.get(id)!.name }
      : undefined
  // The ⋯ menu's Duplicate… and Delete… open their box under the bar.
  const fixWhy = useWhyNot('fix')
  const [ask, setAsk] = useState<{
    kind: 'duplicate' | 'delete' | 'move' | 'networks'
    n: number
  }>()
  useEffect(() => setAsk(undefined), [location.equipmentId])
  const menuKey = `more:${location.equipmentId ?? ''}`
  const menuItems: MenuItem[] = !equipment
    ? []
    : equipmentMenu({
        isSwitch: equipment.kind === 'switch',
        installed: snapshot.context === 'installed',
        canEdit: !!edit,
        face: !!face,
        networksForm: hasNetworksForm(equipment),
        editWhy,
        fixWhy,
        on: {
          history: () => onOpenHistory(equipment.id),
          setModel: () => setModelSession.open([equipment.id], menuKey),
          networks: () =>
            setAsk((a) => ({ kind: 'networks', n: (a?.n ?? 0) + 1 })),
          move: () => setAsk((a) => ({ kind: 'move', n: (a?.n ?? 0) + 1 })),
          print: () => setSheet('equipment'),
          duplicate: () =>
            setAsk((a) => ({ kind: 'duplicate', n: (a?.n ?? 0) + 1 })),
          showOnMap: () => onShowOnMap(equipment.id),
          delete: () => setAsk((a) => ({ kind: 'delete', n: (a?.n ?? 0) + 1 })),
        },
      })
  // M7 T6: Edit details in the head, off with the reason for this account
  // (a direct fix on Installed; the draft's own on proposed equipment).
  const editDetailsWhy = !equipment
    ? undefined
    : snapshot.context === 'installed'
      ? fixWhy
      : !installedIds.has(equipment.id)
        ? editWhy
        : undefined
  // The workspace's selected equipment follows the page (also after Back).
  useEffect(() => {
    if (onPage && location.equipmentId !== selectedEquipmentId)
      onSelectEquipment(location.equipmentId!)
  }, [onPage, location.equipmentId, selectedEquipmentId, onSelectEquipment])
  // While a unit is chosen the node's racks are names on the heading's line
  // (the owner, 2026-12-14); with the rack alone, mini racks above it (RackLevel).
  const rackView = useSyncExternalStore(session.subscribe, () =>
    session.rackView(rackId),
  )
  const headStrip =
    location.level === 'rack' &&
    stripMode(chosenUnit(rackView, rackRows)) === 'names'

  const openEquipment = (equipmentId: string) => {
    // The rack level shows this unit again when Back returns to its rack.
    const rack = inv.equipment.get(equipmentId)?.rackId
    if (rack) session.chooseUnit(rack, equipmentId)
    go({ equipmentId })
    onSelectEquipment(equipmentId)
  }
  // A device block on the node level opens its rack with that unit chosen (D52).
  const openUnitInRack = (equipmentId: string) => {
    const rack = inv.equipment.get(equipmentId)?.rackId
    if (!rack) return
    go({ rackId: rack })
    session.chooseUnit(rack, equipmentId)
    onSelectEquipment(equipmentId)
  }
  // Go to peer also moves the focus to the far jack once its page is drawn.
  // Dropped once the focus lands, or on any later step that is not to that jack.
  const [peerFocus, setPeerFocus] = useState<FocusRequest>()
  useEffect(() => {
    if (peerFocus && location.endpointId !== peerFocus.endpointId)
      setPeerFocus(undefined)
  }, [peerFocus, location.endpointId])
  const goToPeer = (endpointId: string) => {
    go({ endpointId })
    setPeerFocus({ endpointId })
    const owner = index.owner.get(endpointId)
    if (owner) onSelectEquipment(owner)
  }
  // Selecting an endpoint, or its other side, replaces the location: no history entry.
  const selectEndpoint = (endpointId: string) =>
    session.replace(openLocation(index, { endpointId }))
  const clearEndpoint = () =>
    session.replace({ ...location, endpointId: undefined })
  const setSide = (side: 'front' | 'rear') => {
    if (location.side === side) return
    const other = location.endpointId
      ? switchSide(index, location.endpointId)
      : undefined
    session.replace(
      other
        ? openLocation(index, { endpointId: other.endpointId })
        : { ...location, side, endpointId: undefined },
    )
  }
  const trail = useMemo(() => trailSteps(index, route), [index, route])
  const trailAt = currentStep(trail, location)
  const routeNameText = routeName(index, route)
  const text = search.node === nodeId ? search.text : ''
  const shown =
    location.level === 'node' ? filterRackPreviews(previews, text) : []
  // With a search, the racks that match; the node level draws only their rows.
  const matches = useMemo(
    () => (text ? new Set(shown.map((r) => r.rackId)) : undefined),
    [text, shown],
  )
  // The shown racks in the room's order: row by row, left to right.
  const shownIds = useMemo(() => {
    const ids = new Set(shown.map((r) => r.rackId))
    return gridRows(grid)
      .flat()
      .filter((id): id is string => !!id && ids.has(id))
  }, [grid, shown])
  const back = () =>
    arrange.arranging ? arrange.leave(session.back) : session.back()

  return (
    <div
      className="physical-explorer"
      data-physical-level={location.level}
      data-location={locationKey(location)}
      data-history-depth={history.back.length}
      data-route-equipment={[...marks.equipment].sort().join(' ')}
      data-node-positions={location.level === 'site' ? positions : ''}
      data-shown-racks={shownIds.join(' ')}
      data-arranging={arrange.arranging}
      data-rack-equipment={rackRows
        .flatMap((r) => (r.kind === 'equipment' ? [r.equipmentId] : []))
        .join(' ')}
      data-rack-free-units={rackRows
        .flatMap((r) => (r.kind === 'free' ? [r.unit] : []))
        .join(' ')}
      data-selected-equipment={selectedEquipmentId ?? ''}
      data-can-edit={!!edit}
      data-site-ids={
        location.level === 'sites'
          ? snapshot.sites.map((x) => x.id).join(' ')
          : ''
      }
      data-site-nodes={
        location.level === 'site'
          ? snapshot.nodes
              .filter((n) => n.siteId === location.siteId)
              .map((n) => n.id)
              .join(' ')
          : ''
      }
      data-proposed-containers={[...proposedIds].sort().join(' ')}
      data-route-steps={trail.length || ''}
      data-route-step={trailAt === undefined ? '' : trailAt + 1}
      data-selected-endpoint={onPage ? (location.endpointId ?? '') : ''}
      data-side={onPage ? (location.side ?? '') : ''}
      data-face-kind={faceMark?.kind ?? ''}
      data-face-blocks={faceMark?.blocks ?? ''}
      data-face-positions={faceMark?.positions ?? ''}
      data-site-fitted={
        location.level === 'site' && fittedSite === location.siteId
      }
    >
      <div className="physical-top">
        {onPage && equipment ? (
          <>
            <EquipmentBar
              crumbs={crumbs}
              canBack={history.back.length > 0}
              onBack={session.back}
              onNavigate={(l) => session.navigate(l)}
              previous={neighbour(neighbours.previous)}
              next={neighbour(neighbours.next)}
              onOpen={openEquipment}
              proposed={
                snapshot.context === 'planned' &&
                !installedIds.has(equipment.id)
              }
              side={
                face && face.kind !== 'switch'
                  ? (location.side ?? 'front')
                  : undefined
              }
              sideNames={{
                front: sideLabel(equipment, 'front'),
                rear: sideLabel(equipment, 'rear'),
              }}
              onSide={setSide}
              numberingIds={
                face?.kind === 'hdf' || face?.kind === 'panel'
                  ? [equipment.id]
                  : undefined
              }
              onOpenInventory={
                face ? () => onOpenInInventory(equipment.name) : undefined
              }
              facts={facts}
              onEditDetails={
                face
                  ? () =>
                      editDetailsWhy
                        ? statusLog.push([{ text: editDetailsWhy }], 'bad')
                        : setEditAsk((n) => n + 1)
                  : undefined
              }
              editWhy={editDetailsWhy}
              editOpener={`details:${equipment.id}`}
              menuItems={menuItems}
              menuOpenerKey={menuKey}
            />
            <div className="bar-boxes">
              {edit && face && ask?.kind === 'duplicate' && (
                <DuplicateEquipment
                  snapshot={snapshot}
                  index={index}
                  equipmentId={equipment.id}
                  edit={edit}
                  where="page"
                  startOpen={ask.n}
                  opener={menuKey}
                  onClosed={() => setAsk(undefined)}
                />
              )}
              {edit && ask?.kind === 'networks' && (
                <NetworksForm
                  key={ask.n}
                  snapshot={snapshot}
                  index={index}
                  equipmentId={equipment.id}
                  edit={edit}
                  openerKey={menuKey}
                  onClose={() => setAsk(undefined)}
                />
              )}
              {edit && ask?.kind === 'move' && (
                <PlacementEditor
                  key={ask.n}
                  snapshot={snapshot}
                  equipment={equipment}
                  tree={tree}
                  racks={snapshot.racks}
                  pending={!canEdit}
                  onMove={(rackId, unit, half) =>
                    onMoveEquipment(equipment.id, rackId, unit, half)
                  }
                  onClose={() => setAsk(undefined)}
                />
              )}
              {edit && ask?.kind === 'delete' && (
                <DeleteEquipment
                  snapshot={snapshot}
                  index={index}
                  equipmentId={equipment.id}
                  proposed={!installedIds.has(equipment.id)}
                  edit={edit}
                  where="page"
                  startOpen={ask.n}
                  opener={menuKey}
                  onClosed={() => setAsk(undefined)}
                />
              )}
            </div>
          </>
        ) : (
          <PageHead
            back={{
              label: 'Back',
              onClick: back,
              disabled: history.back.length === 0,
              opener: location.level === 'node' ? NODE_BACK : undefined,
            }}
            crumbs={crumbs.map((c, i) => ({
              pieces: i === 0 ? [{ text: c.label }] : [{ name: c.label }],
              // While arranging the crumbs are dimmed and do nothing.
              onClick:
                i < crumbs.length - 1 && !arrange.arranging
                  ? () => session.navigate(c.location)
                  : undefined,
            }))}
            title={
              crumbs.length === 1 ? (
                crumbs[0].label
              ) : (
                <Name
                  text={crumbs[crumbs.length - 1].label}
                  // With the facts strip the title takes two lines (PageHead's clamp).
                  className={location.level === 'rack' ? undefined : 'name-cut'}
                />
              )
            }
            // The rack's head is a facts strip (R6); the scope sentence goes there.
            facts={
              location.level === 'rack' &&
              fill && <Facts items={rackFacts(fill)} testId="rack-fill" />
            }
            meta={
              location.level !== 'rack' && (
                <>
                  {location.level === 'node' && (
                    <>
                      {plural(previews.length, 'rack')} {' · '}
                    </>
                  )}
                  <span data-testid="scope-note">
                    <Pieces
                      pieces={scopeNote(snapshot.networks, selectedNetwork)}
                    />
                  </span>
                </>
              )
            }
            aside={
              headStrip &&
              !layoutLoading && (
                <RoomStrip
                  nodeName={index.nodes.get(nodeId)?.name ?? ''}
                  previews={previews}
                  rackId={rackId}
                  colors={colors}
                  proposedIds={proposedIds}
                  onOpen={openRack}
                  mode="names"
                  grid={layoutLoading ? undefined : grid}
                />
              )
            }
            actions={
              location.level === 'node' ? (
                !arrange.arranging && (
                  <>
                    {showsArrange && (
                      <ArrangeEntry off={arrangeOff} onClick={arrange.enter} />
                    )}
                    {showsRackSearch(previews) && (
                      <label className="rack-search">
                        <Icon name="explore" />
                        <input
                          aria-label="Search racks"
                          placeholder="Search racks and equipment…"
                          value={text}
                          onChange={(e) =>
                            setSearch({ node: nodeId, text: e.target.value })
                          }
                        />
                      </label>
                    )}
                  </>
                )
              ) : location.level === 'rack' ? (
                <button className="btn" onClick={() => setSheet('rack')}>
                  Print sheet
                </button>
              ) : undefined
            }
            bar={
              location.level === 'node' &&
              arrange.arranging && <ArrangeBar arrange={arrange} />
            }
          />
        )}
      </div>
      <div className="physical-body">
        {location.level === 'sites' && (
          <SitesGrid
            snapshot={snapshot}
            inv={inv}
            marks={marks}
            networkId={selectedNetwork}
            edit={edit}
            proposedIds={proposedIds}
            childCounts={childCounts}
            onOpen={(siteId) => go({ siteId })}
          />
        )}
        {location.level === 'site' && (
          <SiteCanvas
            key={location.siteId}
            siteId={location.siteId!}
            snapshot={snapshot}
            index={index}
            inv={inv}
            marks={marks}
            networkId={selectedNetwork}
            installedLinkIDs={installedLinkIDs}
            edit={edit}
            proposedIds={proposedIds}
            childCounts={childCounts}
            session={session}
            onOpenRacks={(id) => go({ nodeId: id })}
            onOpenEndpoint={openEndpoint}
            onError={onError}
            onPositions={setPositions}
            onFitted={setFittedSite}
          />
        )}
        {location.level === 'node' &&
          (layoutLoading ? (
            <div className="node-level" aria-busy="true" />
          ) : (
            <NodeLevel
              nodeId={nodeId}
              nodeName={index.nodes.get(nodeId)?.name ?? ''}
              edit={edit}
              proposedIds={proposedIds}
              childCounts={childCounts}
              renderCopyLayout={
                edit &&
                ((id) => (
                  <CopyRackLayout snapshot={snapshot} rackId={id} edit={edit} />
                ))
              }
              canEdit={canEdit}
              onMoveEquipment={onMoveEquipment}
              onCreateEquipment={onCreateEquipment}
              previews={previews}
              matches={matches}
              colors={colors}
              onOpen={(rackId) => go({ rackId })}
              onOpenEquipment={openUnitInRack}
              arrange={arrange}
              planName={planName}
              snapshot={snapshot}
              index={index}
            />
          ))}
        {location.level === 'node' && <ArrangeLive arrange={arrange} />}
        {location.level === 'rack' && (
          <RackLevel
            snapshot={snapshot}
            index={index}
            session={session}
            rackId={rackId}
            rows={rackRows}
            marks={marks}
            colors={colors}
            canEdit={canEdit}
            edit={edit}
            editWhy={editWhy}
            planId={planId}
            installedIds={installedIds}
            installedLinkIds={installedLinkIDs}
            routeName={routeNameText}
            onOpenEquipment={openEquipment}
            onGoToPeer={goToPeer}
            onFind={onFindFromEndpoint}
            onFullPage={onFullPage}
            onShowOnMap={onShowOnMap}
            onFixed={onFixed}
            onMoveEquipment={onMoveEquipment}
            onCreateEquipment={onCreateEquipment}
            networkId={networkId}
            onManageNetworks={onManageNetworks}
            onEquipmentAdded={onEquipmentAdded}
            nodeName={index.nodes.get(nodeId)?.name ?? ''}
            nodeRacks={previews}
            onOpenRack={openRack}
            proposedRacks={proposedIds}
            nodeGrid={layoutLoading ? undefined : grid}
            nodeGridLoading={layoutLoading}
          />
        )}
        {onPage && equipment && (face || !hasPorts(equipment)) && (
          <EquipmentPage
            snapshot={snapshot}
            index={index}
            location={location}
            face={face}
            colors={colors}
            onSelectEndpoint={selectEndpoint}
            onClearEndpoint={clearEndpoint}
            onSide={setSide}
            onGoToPeer={goToPeer}
            onFind={onFindFromEndpoint}
            onFullPage={onFullPage}
            onShowOnMap={onShowOnMap}
            marks={marks}
            edit={edit}
            editWhy={editWhy}
            onFixed={onFixed}
            installedIds={installedIds}
            installedLinkIds={installedLinkIDs}
            planId={planId}
            routeName={routeNameText}
            focusRequest={peerFocus}
            onFocused={() => setPeerFocus(undefined)}
            editAsk={editAsk}
          />
        )}
        {sheet && (
          <PrintSheet
            kind={sheet}
            snapshot={snapshot}
            index={index}
            inv={inv}
            rackId={rackId}
            equipmentId={location.equipmentId}
            colors={colors}
            installedIds={installedIds}
            planName={planName}
            onDone={() => setSheet(undefined)}
            onError={onError}
          />
        )}
      </div>
    </div>
  )
}
