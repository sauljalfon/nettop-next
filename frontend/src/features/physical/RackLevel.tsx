import { networksOf } from '../../shared/networks'
import {
  useEffect,
  type MouseEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { Snapshot } from '../../shared/types'
import Name from '../../shared/ui/Name'
import type { SnapshotIndex } from '../map/snapshotIndex'
import PathBar from '../paths/PathBar'
import { useUplinks } from '../paths/useUplinks'
import AddBox from '../planning/AddBox'
import { addSession, useAddSession } from '../planning/addSession'
import type { PlanEdit } from '../planning/editing'
import type { DropHandlers } from './drops'
import type { ElevationRow, EquipmentCell } from './elevation'
import {
  connectionChain,
  detailModel,
  faceMeta,
  pageFace,
  plateTape,
} from './equipmentModel'
import EquipmentWork, { faceCellsOf } from './EquipmentWork'
import { useNumberingOf } from './hdfNumbering'
import type { RouteMarks } from './inventory'
import { dockSession } from '../frame/dock'
import { typing } from '../frame/typing'
import { chosenUnit, type PhysicalSession } from './physicalSession'
import { switchSide } from './detail'
import RackElevation from './RackElevation'
import type { TextPiece } from '../../shared/textPieces'
import Pieces from '../../shared/ui/Pieces'
import Chip from '../../shared/ui/Chip'
import Icon from '../../shared/ui/Icon'
import { blockFacts } from './blockLines'
import { opensChosen, type LastPick } from './secondClick'
import { rackHint, rackList, unitLine } from './rackList'
import RackListPanel from './RackListPanel'
import type { RackPreview } from './explorerModel'
import type { BoxPreview } from './halfZones'
import RoomStrip from './RoomStrip'
import type { Grid } from './rackGrid'
import { stripMode } from './roomStripModel'

/** The gap of `.rack-work`'s grid: between the work area and the path card. */
const WORK_GAP = 14

/**
 * The rack level (D50, D52, R6): the rack always on the left at the page's
 * padding, 400px alone with its list beside it ("In this rack", a row chooses
 * its unit), then 300px with the chosen unit beside it (its head and
 * `EquipmentWork`: the face and the side column) and the path card across
 * both; its left edge never moves. A click on the rack's empty space, ✕ or Esc
 * shows the rack alone again; a double-click or Open page opens the unit's
 * page. The chosen unit and its jack are the session's, per rack.
 */
export default function RackLevel({
  snapshot,
  index,
  session,
  rackId,
  rows,
  marks,
  colors,
  canEdit,
  edit,
  editWhy,
  planId,
  installedIds,
  installedLinkIds,
  routeName,
  onOpenEquipment,
  onGoToPeer,
  onFind,
  onFullPage,
  onShowOnMap,
  onFixed,
  onMoveEquipment,
  onCreateEquipment,
  networkId,
  onManageNetworks,
  onEquipmentAdded,
  nodeName,
  nodeRacks,
  onOpenRack,
  proposedRacks,
  nodeGrid,
  nodeGridLoading = false,
}: DropHandlers & {
  snapshot: Snapshot
  index: SnapshotIndex
  session: PhysicalSession
  rackId: string
  /** The rack's rows; the chosen unit is marked selected here. */
  rows: ElevationRow[]
  marks: RouteMarks
  colors: ReadonlyMap<string, string>
  canEdit: boolean
  edit?: PlanEdit
  /** M7 T6: why this account cannot change the open draft. */
  editWhy?: string
  planId?: string
  installedIds: ReadonlySet<string>
  installedLinkIds: ReadonlySet<string>
  routeName?: string
  onOpenEquipment: (equipmentId: string) => void
  onGoToPeer: (endpointId: string) => void
  onFind: (endpointId: string) => void
  onFullPage: (endpointId: string) => void
  onShowOnMap: (equipmentId: string) => void
  onFixed: (message: readonly TextPiece[]) => Promise<void>
  /** The header's network: the add box starts on it when the rack's switches do not agree. */
  networkId?: string
  onManageNetworks: () => void
  /** Equipment was added through the box. */
  onEquipmentAdded: () => void
  /** The rack's node and its racks: the row of mini racks above the rack. */
  nodeName: string
  nodeRacks: readonly RackPreview[]
  onOpenRack: (rackId: string) => void
  /** Racks that are only in this plan: dashed in the row. */
  proposedRacks: ReadonlySet<string>
  /** The node's places (C2): the row above the rack is the rack's own row of the room. */
  nodeGrid?: Grid
  /** The places are still being read: the row waits (no flash of name order). */
  nodeGridLoading?: boolean
}) {
  const view = useSyncExternalStore(session.subscribe, () =>
    session.rackView(rackId),
  )
  const chosenId = chosenUnit(view, rows)
  const marked = useMemo(
    () =>
      rows.map((r): ElevationRow => {
        if (r.kind === 'equipment')
          return { ...r, selected: r.equipmentId === chosenId }
        if (r.kind === 'shared') {
          const pick = (c?: EquipmentCell) =>
            c ? { ...c, selected: c.equipmentId === chosenId } : undefined
          const left = pick(r.left)
          const right = pick(r.right)
          return {
            ...r,
            ...(left ? { left } : {}),
            ...(right ? { right } : {}),
          }
        }
        return r
      }),
    [rows, chosenId],
  )
  const equipment = chosenId ? index.equipment.get(chosenId) : undefined
  // The jack belongs to the unit it was chosen on.
  const endpointId =
    view.equipmentId === chosenId &&
    view.endpointId &&
    index.owner.get(view.endpointId) === chosenId
      ? view.endpointId
      : undefined
  const [sideChoice, setSideChoice] = useState<{
    id: string
    side: 'front' | 'rear'
  }>()
  const jackSide = endpointId
    ? index.lookup.endpoints.get(endpointId)?.side
    : undefined
  const wanted =
    jackSide ?? (sideChoice?.id === chosenId ? sideChoice?.side : undefined)
  const face = useMemo(
    () =>
      equipment
        ? pageFace(index, equipment, wanted, {
            marks,
            selectedEndpointId: endpointId,
          })
        : undefined,
    [index, equipment, wanted, marks, endpointId],
  )
  const side = face && face.kind !== 'switch' ? (wanted ?? 'front') : undefined
  const uplinks = useUplinks(snapshot, index, equipment, planId)
  const uplinkIds = useMemo(
    () => new Set(uplinks.data?.lines.map((l) => l.startEndpointId)),
    [uplinks.data],
  )
  const detail = useMemo(
    () =>
      endpointId
        ? detailModel(index, snapshot.networks, endpointId)
        : undefined,
    [index, snapshot.networks, endpointId],
  )
  const chain = useMemo(
    () =>
      endpointId
        ? connectionChain(index, snapshot.networks, endpointId, marks)
        : [],
    [index, snapshot.networks, endpointId, marks],
  )
  const installed = useMemo(
    () =>
      snapshot.context === 'planned'
        ? { equipment: installedIds, links: installedLinkIds }
        : undefined,
    [snapshot.context, installedIds, installedLinkIds],
  )
  const numberingOf = useNumberingOf()
  // The path card's height: the room the rack and the face keep free under themselves.
  const slot = useRef<HTMLDivElement>(null)
  const [pathH, setPathH] = useState(0)
  useLayoutEffect(() => {
    const el = slot.current
    if (!el) {
      setPathH(0)
      return
    }
    const read = () => setPathH(Math.ceil(el.getBoundingClientRect().height))
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [chosenId, !!face])

  // The library's pick (free units are its targets) and the open box with the units it will take.
  const { picked, box } = useAddSession()
  const [preview, setPreview] = useState<BoxPreview>()
  const pick = (id: string) => session.chooseUnit(rackId, id)
  // The block to take the focus after the next render: a row chosen (its list
  // gives way, and Enter on the chosen block opens its page) or ✕ (the head goes).
  const focusBlock = useRef<string>(null)
  const chooseRow = (id: string) => {
    focusBlock.current = id
    pick(id)
  }
  const showAlone = (id: string) => {
    focusBlock.current = id
    session.clearUnit(rackId)
  }
  useEffect(() => {
    const id = focusBlock.current
    if (!id) return
    focusBlock.current = null
    document
      .querySelector<HTMLElement>(
        `.rack-screen .rack-block[data-equipment-id="${CSS.escape(id)}"]`,
      )
      ?.focus()
  }, [chosenId])
  const list = useMemo(
    () => (chosenId ? [] : rackList(index, rackId)),
    [chosenId, index, rackId],
  )
  // The first click of a double-click on a unit of the rack alone chooses it, and the
  // rack can move (the unit's column appears, the strip of racks becomes names), so the
  // second click may land off the block or on another one. It still counts when it
  // follows at the same spot: it opens the chosen unit's page, and the double-click
  // that follows is spent (no other block under the pointer opens its own page).
  const lastPick = useRef<LastPick>(null)
  const openedAt = useRef<number>(null)
  const secondClick = (event: MouseEvent<HTMLElement>) => {
    // A card portalled out of the screen (cable card, connect popover) still bubbles through React's tree.
    if (!event.currentTarget.contains(event.target as Node)) return
    const last = lastPick.current
    lastPick.current = null
    const at = {
      detail: event.detail,
      x: event.clientX,
      y: event.clientY,
      t: event.timeStamp,
    }
    if (last && opensChosen(last, at, chosenId)) {
      event.preventDefault()
      event.stopPropagation()
      openedAt.current = event.timeStamp
      onOpenEquipment(last.id)
      return
    }
    const hit = event.target as Element
    // A unit's block, or its row in the list (the list gives way to the unit on the first click).
    const block = hit.closest<HTMLElement>('.rack-block, .rack-list-row')
    if (block)
      lastPick.current = {
        // A list row names its unit in data-unit-id (not data-equipment-id, which the blocks own).
        id: block.dataset.equipmentId ?? block.dataset.unitId ?? '',
        ...at,
      }
  }
  const spentDoubleClick = (event: MouseEvent<HTMLElement>) => {
    const t = openedAt.current
    if (t === null || event.timeStamp - t > 700) return
    openedAt.current = null
    event.preventDefault()
    event.stopPropagation()
  }
  // Esc, unless something inside (an open box, a jack's card) already used it.
  useEffect(() => {
    if (!chosenId) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      // Typing keeps the unit; so does an open dock, which takes the key to close itself
      // (whichever listener runs first): the next Esc is the rack's.
      if (typing(event.target as Element | null) || dockSession.get().open)
        return
      session.clearUnit(rackId)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [chosenId, session, rackId])
  const selectJack = (id: string) => {
    if (!chosenId) return
    session.chooseUnit(rackId, chosenId)
    session.selectJack(rackId, id)
  }
  const clearJack = () => session.selectJack(rackId, undefined)
  const setSide = (next: 'front' | 'rear') => {
    if (!chosenId || next === side) return
    const other = endpointId ? switchSide(index, endpointId) : undefined
    setSideChoice({ id: chosenId, side: next })
    if (other) selectJack(other.endpointId)
    else clearJack()
  }
  const networkIds = useMemo(
    () => (equipment ? networksOf(index, equipment) : []),
    [index, equipment],
  )
  // The type and size; the networks are the head's chips, never repeated as text (Phys-27).
  const meta =
    equipment && face
      ? faceMeta(equipment, {
          rows: face.kind === 'hdf' ? face.face.rows : undefined,
          count:
            face.kind === 'switch'
              ? face.rows.reduce((n, r) => n + r.length, 0)
              : face.kind === 'panel'
                ? face.face.positions.length
                : undefined,
          side,
          networks: snapshot.networks,
          networkIds: [],
        })
      : undefined
  // The unit's line in its head (R6): "Switch · 48 ports · 1U · U39".
  const line = useMemo(
    () =>
      equipment
        ? unitLine(
            equipment,
            blockFacts({
              endpoints: index.lookup.byEquipment.get(equipment.id) ?? [],
              subpanels: snapshot.subpanels.filter(
                (sp) => sp.equipmentId === equipment.id,
              ),
            }).get(equipment.id) ?? {},
          )
        : undefined,
    [equipment, index, snapshot.subpanels],
  )
  const count = face ? faceCellsOf(face).length : 0
  const headNetworks = networkIds.flatMap((id) => {
    const n = snapshot.networks.find((x) => x.id === id)
    return n ? [n] : []
  })
  const keepBelow = face ? pathH + WORK_GAP : 0

  return (
    <div
      className="rack-screen"
      onClickCapture={secondClick}
      onDoubleClickCapture={spentDoubleClick}
      onClick={(event) => {
        if (!event.currentTarget.contains(event.target as Node)) return
        // Empty space (not a unit, the unit's column, the path card or the box) shows the rack alone.
        const hit = event.target as Element
        if (
          chosenId &&
          !hit.closest(
            '.rack-block, .rack-pick, .path-slot, .add-box, .rack-slot.free[data-drop-target="true"], .rack-list, button, a, input, select, textarea',
          )
        )
          session.clearUnit(rackId)
      }}
    >
      {/* With a unit chosen the racks are names on the page heading's line (PhysicalExplorer). */}
      {stripMode(chosenId) === 'racks' && !nodeGridLoading && (
        <RoomStrip
          nodeName={nodeName}
          previews={nodeRacks}
          rackId={rackId}
          colors={colors}
          proposedIds={proposedRacks}
          onOpen={onOpenRack}
          grid={nodeGrid}
        />
      )}
      <div className={`rack-work${chosenId ? '' : ' only'}`}>
        <RackElevation
          compact
          index={index}
          wide={!chosenId}
          snapshot={snapshot}
          rackId={rackId}
          rows={marked}
          colors={colors}
          canEdit={canEdit}
          keepBelow={keepBelow}
          onPick={pick}
          onOpen={onOpenEquipment}
          onMoveEquipment={onMoveEquipment}
          onCreateEquipment={onCreateEquipment}
          picked={canEdit ? picked : undefined}
          preview={box?.rackId === rackId ? preview : undefined}
        />
        {!chosenId && (
          <RackListPanel
            rows={list}
            hint={rackHint(canEdit, !rows.some((r) => r.kind !== 'free'))}
            colors={colors}
            networkNames={index.networkNames}
            onChoose={chooseRow}
          />
        )}
        {equipment && (
          <div
            className="rack-pick"
            data-testid="rack-chosen"
            data-equipment-id={chosenId ?? ''}
          >
            <>
              <header className="rack-pick-head">
                <h2 className="clamp2" title={equipment.name}>
                  <Name text={equipment.name} />
                </h2>
                <span className="meta" data-testid="rack-pick-line">
                  {line && <Pieces pieces={line} />}
                </span>
                {headNetworks.length > 0 && (
                  <span
                    className="rack-pick-networks"
                    data-testid="rack-pick-networks"
                  >
                    {headNetworks.map((n) => (
                      <Chip key={n.id} kind="network" color={colors.get(n.id)}>
                        <Name text={n.name} />
                      </Chip>
                    ))}
                  </span>
                )}
                <span className="rack-pick-actions">
                  <button
                    type="button"
                    className="btn quiet icon"
                    aria-label="Show the rack alone (Esc)"
                    title="Show the rack alone (Esc)"
                    onClick={() => showAlone(equipment.id)}
                  >
                    <Icon name="close" />
                  </button>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => onOpenEquipment(equipment.id)}
                  >
                    Open page
                  </button>
                </span>
              </header>
              {face && meta ? (
                <EquipmentWork
                  key={equipment.id}
                  snapshot={snapshot}
                  index={index}
                  equipment={equipment}
                  face={face}
                  side={side}
                  meta={<Pieces pieces={meta} />}
                  tape={plateTape(equipment, count)}
                  colors={colors}
                  uplinkIds={uplinkIds}
                  detail={detail}
                  chain={chain}
                  routeName={routeName}
                  edit={edit}
                  editWhy={editWhy}
                  onFixed={onFixed}
                  installedIds={installedIds}
                  installedLinkIds={installedLinkIds}
                  onSelectEndpoint={selectJack}
                  onGoToPeer={onGoToPeer}
                  onFind={onFind}
                  onShowOnMap={onShowOnMap}
                  onSide={setSide}
                  onClose={clearJack}
                  keepBelow={keepBelow}
                  sideOnDemandWhenNarrow
                />
              ) : (
                <p className="muted" data-testid="no-ports">
                  No ports
                </p>
              )}
            </>
          </div>
        )}
        {face && (
          <div className="path-slot" ref={slot}>
            <PathBar
              index={index}
              endpointId={detail?.endpointId}
              installed={installed}
              colors={colors}
              numberingOf={numberingOf}
              onOpen={onGoToPeer}
              onClose={clearJack}
              onFullPage={onFullPage}
            />
          </div>
        )}
      </div>
      {/* The box outlives a draft that reloads for a moment (after a refusal): it keeps its last edit and its error. */}
      {box && box.rackId === rackId && (
        <AddBox
          key={box.token}
          request={box}
          snapshot={snapshot}
          edit={edit}
          editWhy={editWhy}
          headerNetworkId={networkId}
          onClose={() => addSession.closeBox()}
          onManageNetworks={onManageNetworks}
          onPreview={setPreview}
          onAdded={(plan, names) => {
            addSession.closeBox()
            const first = plan.equipment.find((e) => e.name === names[0])
            if (first) session.chooseUnit(rackId, first.id)
            onEquipmentAdded()
          }}
        />
      )}
    </div>
  )
}
