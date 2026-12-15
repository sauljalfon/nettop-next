import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import ConnectPopover from '../patching/ConnectPopover'
import type { Equipment, Snapshot } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import EndpointEdit from '../planning/EndpointEdit'
import type { PlanEdit } from '../planning/editing'
import PortDetails from '../details/PortDetails'
import ConnectsTo from './ConnectsToCard'
import { connectsHead, connectsTo } from './connectsTo'
import EndpointDetail from './EndpointDetail'
import {
  endpointTooltip,
  type ChainItem,
  type DetailModel,
  type Face,
} from './equipmentModel'
import FaceView, { type FocusRequest } from './FaceView'
import { jackMax, useSideLimit } from './useFaceFit'
import type { TextPiece } from '../../shared/textPieces'
import { cardShown, sideOnDemand } from './workSide'

/** The nearest container named equipment-area (the one the layout's container query asks about). */
function workContainer(el: HTMLElement): HTMLElement | null {
  for (let e = el.parentElement; e; e = e.parentElement)
    if (/\bequipment-area\b/.test(getComputedStyle(e).containerName ?? ''))
      return e
  return null
}

/** The content width of the work area's container, watched; undefined while `enabled` is off or before it is measured. */
function useContainerWidth(
  row: RefObject<HTMLElement | null>,
  enabled: boolean,
): number | undefined {
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    const el = row.current
    const box = enabled && el ? workContainer(el) : null
    if (!box) {
      setWidth(undefined)
      return
    }
    const read = () => {
      const style = getComputedStyle(box)
      const next = Math.floor(
        box.clientWidth -
          (Number.parseFloat(style.paddingLeft) || 0) -
          (Number.parseFloat(style.paddingRight) || 0),
      )
      setWidth((prev) => (prev === next ? prev : next))
    }
    read()
    const observer = new ResizeObserver(read)
    observer.observe(box)
    return () => observer.disconnect()
  }, [row, enabled])
  return width
}

/** Every cell of a face, whatever its kind. */
export function faceCellsOf(face: Face) {
  return face.kind === 'switch'
    ? face.rows.flat()
    : face.kind === 'panel'
      ? face.face.positions
      : face.face.blocks.flatMap((b) => b.positions)
}

/**
 * The work area of one equipment (D50): its face, fitted to the room, and the
 * side column beside it (under it on a narrow page): Connects to, then the
 * selected jack's card, or one line asking for a jack. Used by the equipment
 * page; the rack level will use it too, so it holds no page state.
 */
export default function EquipmentWork({
  snapshot,
  index,
  equipment,
  face,
  side,
  meta,
  colors,
  uplinkIds,
  detail,
  chain,
  routeName,
  edit,
  editWhy,
  onFixed,
  installedIds,
  installedLinkIds,
  onSelectEndpoint,
  onGoToPeer,
  onFind,
  onShowOnMap,
  onSide,
  onClose,
  keepBelow,
  focusRequest,
  onFocused,
  sideOnDemandWhenNarrow = false,
  tape,
  deviceLine = true,
}: {
  /** The jack card's device line: the equipment page leaves it out (its title says it, R5); the rack level keeps it. */
  deviceLine?: boolean
  /** The face's label strip on its own page: the model and the count, not the name (R5). */
  tape?: TextPiece[]
  /**
   * The rack level (the owner, 2026-12-14): in the narrow layout the side
   * column is on demand: Connects to behind a button, the jack's card over the
   * face when a jack is chosen.
   */
  sideOnDemandWhenNarrow?: boolean
  /** The requested jack has the focus. */
  onFocused?: () => void
  /** Go to peer: the jack to focus once the face is drawn. */
  focusRequest?: FocusRequest
  snapshot: Snapshot
  index: SnapshotIndex
  equipment: Equipment
  face: Face
  /** Absent for a switch (it has one face). */
  side?: 'front' | 'rear'
  meta: ReactNode
  colors: ReadonlyMap<string, string>
  uplinkIds: ReadonlySet<string>
  /** The selected jack's card model, when a jack is selected. */
  detail?: DetailModel
  chain: ChainItem[]
  routeName?: string
  /** Set in a current plan: Connect…, Disconnect…. */
  edit?: PlanEdit
  /** M7 T6: why this account cannot change the open draft. */
  editWhy?: string
  onFixed: (message: readonly TextPiece[]) => Promise<void>
  installedIds: ReadonlySet<string>
  installedLinkIds: ReadonlySet<string>
  onSelectEndpoint: (endpointId: string) => void
  onGoToPeer: (endpointId: string) => void
  onFind: (endpointId: string) => void
  onShowOnMap: (equipmentId: string) => void
  onSide: (side: 'front' | 'rear') => void
  /** Clears the selected jack (the card's ×, Esc). */
  onClose: () => void
  /** Pixels the face keeps free under itself (the path card's height). */
  keepBelow?: number
}) {
  // In a plan, a click on a free jack also asks where its cable goes.
  const [popover, setPopover] = useState<{
    endpointId: string
    anchor: DOMRect
  }>()
  // Connects to: the far equipment whose jacks are lit; a view state of this
  // equipment only, so a choice made on another one is ignored.
  const [pick, setPick] = useState<{ from: string; far: string }>()
  if (pick && pick.from !== equipment.id) setPick(undefined)
  const far = useMemo(() => connectsTo(index, equipment.id), [index, equipment])
  const selected = detail?.endpointId
  const row = useRef<HTMLDivElement>(null)
  const faceBox = useRef<HTMLDivElement>(null)
  const sideLimit = useSideLimit({
    row,
    face: faceBox,
    keepBelow: keepBelow ?? 0,
  })
  useEffect(() => {
    if (!selected) setPopover(undefined)
  }, [selected])
  const onDemand = sideOnDemand(
    sideOnDemandWhenNarrow,
    useContainerWidth(row, sideOnDemandWhenNarrow),
  )
  // On demand: Connects to opens from its button; the jack's card is shown
  // for the selected jack until it is closed (the jack stays chosen).
  const [connectsOpen, setConnectsOpen] = useState(false)
  const [closedFor, setClosedFor] = useState<string>()
  const toggle = useRef<HTMLButtonElement>(null)
  const connectsId = useId()
  const connectsBox = useRef<HTMLDivElement>(null)
  const showCard = cardShown(selected, closedFor)
  useEffect(() => {
    if (connectsOpen) connectsBox.current?.focus()
  }, [connectsOpen])
  const closeConnects = () => {
    setConnectsOpen(false)
    toggle.current?.focus()
  }
  // The face card's top inside `.work-face` (under the Connects to button).
  const overlayPlace = (): CSSProperties => {
    const top =
      faceBox.current?.querySelector<HTMLElement>('.face-card')?.offsetTop ?? 0
    return { top, maxHeight: `calc(100% - ${top}px)` }
  }
  const closeCard = () => {
    setClosedFor(selected)
    setPopover(undefined)
    faceBox.current
      ?.querySelector<HTMLElement>(
        `[data-endpoint-id="${CSS.escape(selected ?? '')}"]`,
      )
      ?.focus()
  }

  const chosen =
    pick?.from === equipment.id
      ? far.find((f) => f.equipmentId === pick.far)
      : undefined
  const faceIds = new Set(faceCellsOf(face).map((c) => c.endpointId))
  const lit = chosen
    ? new Set(chosen.endpointIds.filter((id) => faceIds.has(id)))
    : undefined
  const otherSide =
    chosen && lit && side && lit.size < chosen.endpointIds.length
      ? `${chosen.endpointIds.length - lit.size} on the ${side === 'front' ? 'rear' : 'front'}`
      : undefined
  const proposed =
    snapshot.context === 'planned' && !installedIds.has(equipment.id)
  const close = () => {
    setPopover(undefined)
    onClose()
  }
  const connects = (
    <ConnectsTo
      far={far}
      chosen={chosen?.equipmentId}
      onChoose={(id) =>
        setPick(id ? { from: equipment.id, far: id } : undefined)
      }
      colors={colors}
      networkNames={index.networkNames}
      hint={otherSide}
    />
  )
  const card = (
    <EndpointDetail
      deviceLine={deviceLine}
      onClose={onDemand ? closeCard : close}
      actions={
        detail &&
        snapshot.context !== 'installed' && (
          <EndpointEdit
            key={detail.endpointId}
            snapshot={snapshot}
            index={index}
            endpointId={detail.endpointId}
            installedLinkIds={installedLinkIds}
            edit={edit}
            editWhy={editWhy}
          />
        )
      }
      model={detail}
      chain={chain}
      routeName={routeName}
      networkColor={
        detail?.networkId ? colors.get(detail.networkId) : undefined
      }
      onGoToPeer={onGoToPeer}
      onSwitch={onSelectEndpoint}
      onFind={onFind}
      onShowOnMap={() => onShowOnMap(equipment.id)}
    >
      {detail && (
        <>
          <PortDetails
            key={`details:${detail.endpointId}`}
            snapshot={snapshot}
            index={index}
            endpointId={detail.endpointId}
            proposed={proposed}
            edit={edit}
            onFixed={onFixed}
          />
          {snapshot.context === 'installed' && (
            <EndpointEdit
              key={detail.endpointId}
              snapshot={snapshot}
              index={index}
              endpointId={detail.endpointId}
              installedLinkIds={installedLinkIds}
              edit={edit}
              editWhy={editWhy}
            />
          )}
        </>
      )}
    </EndpointDetail>
  )
  return (
    <div
      className="equipment-work"
      data-kind={equipment.kind}
      data-side-mode={onDemand ? 'on-demand' : 'beside'}
      ref={row}
      onKeyDown={
        onDemand
          ? (event) => {
              // Esc closes what is open over the face (Connects to first when
              // the focus is in it), never the chosen unit.
              if (event.key !== 'Escape' || event.defaultPrevented) return
              const target = event.target as Node
              const inConnects =
                connectsBox.current?.contains(target) ||
                toggle.current === target
              if (connectsOpen && (inConnects || !showCard)) {
                event.preventDefault()
                closeConnects()
              } else if (showCard) {
                event.preventDefault()
                closeCard()
              }
            }
          : undefined
      }
      style={
        sideLimit === undefined
          ? undefined
          : ({ '--side-limit': `${sideLimit}px` } as CSSProperties)
      }
    >
      <div className="work-face" ref={faceBox}>
        {onDemand && (
          <div className="work-bar">
            <button
              ref={toggle}
              type="button"
              className="btn quiet connects-toggle"
              data-testid="connects-toggle"
              aria-expanded={connectsOpen}
              aria-controls={connectsOpen ? connectsId : undefined}
              onClick={() => setConnectsOpen((o) => !o)}
            >
              Connects to · {connectsHead(far)}
            </button>
          </div>
        )}
        <FaceView
          uplinkIds={uplinkIds}
          lit={lit}
          equipment={equipment}
          face={face}
          side={side}
          meta={meta}
          tape={tape}
          headless
          fit={{ maxJack: jackMax(face.kind === 'hdf'), keepBelow }}
          focusRequest={focusRequest}
          onFocused={onFocused}
          networks={snapshot.networks}
          colors={colors}
          tooltip={(cell, ordinal) =>
            endpointTooltip(index, equipment, cell, ordinal, side)
          }
          onSelect={(id, event) => {
            onSelectEndpoint(id)
            setClosedFor(undefined)
            setPopover(
              edit && event && !index.cabled.has(id)
                ? {
                    endpointId: id,
                    anchor: event.currentTarget.getBoundingClientRect(),
                  }
                : undefined,
            )
          }}
          onSide={onSide}
        />
        {onDemand && (connectsOpen || showCard) && (
          // Over the face, from its top to its bottom (never over the
          // Connects to button above it nor past the face).
          <div
            className="work-overlay"
            data-testid="work-side"
            data-mode="on-demand"
            role="group"
            aria-label={
              connectsOpen && showCard
                ? 'Connects to and the chosen jack'
                : connectsOpen
                  ? 'Connects to'
                  : 'The chosen jack'
            }
            style={overlayPlace()}
          >
            {connectsOpen && (
              <div
                className="work-overlay-connects"
                id={connectsId}
                ref={connectsBox}
                tabIndex={-1}
                data-testid="connects-popover"
              >
                {connects}
              </div>
            )}
            {showCard && card}
          </div>
        )}
      </div>
      {!onDemand && (
        <div className="work-side" data-testid="work-side">
          {connects}
          {card}
        </div>
      )}
      {popover && edit && (
        <ConnectPopover
          key={popover.endpointId}
          index={index}
          endpointId={popover.endpointId}
          anchor={popover.anchor}
          onClose={() => setPopover(undefined)}
        />
      )}
    </div>
  )
}
