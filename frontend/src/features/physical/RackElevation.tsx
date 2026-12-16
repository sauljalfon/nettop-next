import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
} from 'react'
import type { Snapshot } from '../../shared/types'
import { networksOf } from '../../shared/networks'
import { unitText } from '../../shared/equipment'
import { stripeBackground, stripeOf, stripeText } from '../map/networkColors'
import {
  blockDetail,
  compactUnitPx,
  labelEvery,
  unitColumnText,
  unitLabel,
} from './cabinet'
import { blockFacts, blockLines, blockName } from './blockLines'
import { DRAG_TYPE, dropInto, type DropHandlers } from './drops'
import { unitOpener } from '../planning/AddBox'
import { addSession, useAddSession } from '../planning/addSession'
import {
  dropZone,
  litHalves,
  showHalves,
  type BoxPreview,
  type Zone,
} from './halfZones'
import type { NewItem } from '../planning/boxModel'
import {
  draggedEquipment,
  dropFootprint,
  isDragged,
  type Footprint,
} from './dropFootprint'
import {
  compactRack,
  freeHalfText,
  freeText,
  rowCells,
  type ElevationRow,
  type EquipmentCell,
  type RackRow,
} from './elevation'
import { scrollerOf } from './useFaceFit'
import { OPENER } from '../planning/useInlineDialog'
import { elevationSubtitlePieces } from './explorerModel'
import { piecesText } from '../../shared/textPieces'
import Pieces from '../../shared/ui/Pieces'
import Name from '../../shared/ui/Name'
import Chip from '../../shared/ui/Chip'
import { colorOf, UNRESOLVED_COLOR } from '../map/networkColors'
import type { SnapshotIndex } from '../map/snapshotIndex'
import {
  DOT_SIZES,
  dotsLabel,
  portDots,
  showDots,
  type PortDot,
} from './portDots'

const NO_NETWORK_EDGE = 'var(--steel-5)'
/** The compact cabinet's padding above and below its units (`.rack-cabinet.compact`). */
const COMPACT_FRAME_PX = 12
/** The shortest the compact cabinet is ever drawn, whatever the window leaves. */
const COMPACT_MIN_BOX_PX = 160
/** `--rack-w-only` and `--rack-w`: the cabinet's width before it is measured. */
const RACK_W_ONLY_PX = 400
const RACK_W_PX = 300

interface Props extends DropHandlers {
  snapshot: Snapshot
  rackId: string
  rows: ElevationRow[]
  colors: ReadonlyMap<string, string>
  /** In a plan: free units are drop targets and equipment can be dragged. */
  canEdit: boolean
  /** The rack of the rack level (D50, D61): fitted to the room, free runs folded in Installed. */
  compact?: boolean
  /** Compact: pixels kept free under the rack (the path card's height and gap). */
  keepBelow?: number
  /** Compact: the snapshot index, for the blocks' port dots (R6). */
  index?: SnapshotIndex
  /** Compact: the rack alone (400 px, 5 px dots); else beside a chosen unit (300 px, 4 px dots). */
  wide?: boolean
  /** A library entry picked by a click: the free units are its targets. */
  picked?: NewItem
  /** The units the open add box will take, and its half when Half width is on. */
  preview?: BoxPreview
  /** A click on a unit: shows it beside the rack. */
  onPick?: (equipmentId: string) => void
  /** A double-click on a unit: opens its page. */
  onOpen?: (equipmentId: string) => void
  /** A unit height for the full elevation (a printed sheet); the compact rack fits the room instead. */
  fixedUnitPx?: number
  /** A printed sheet: draws its own heading (the rack level's is the page heading). */
  printing?: boolean
}

/**
 * One rack as a steel cabinet with rails, top unit first. Compact (the rack
 * level, D50 with D61's sizes): 300 px wide beside a chosen unit (up to 400 px
 * alone), the unit height (32-40 px) fitted to the room above the path card and
 * scrolling inside its box past that, the free runs of three or more folded
 * into one dashed row in Installed; every block shows two lines, its name over
 * its type and size (`blockLines`), and a block with ports its port dots on
 * the right when its name keeps 96 px (R6, `portDots`). A click picks a unit, a double-click (or
 * Enter on the chosen one) opens it. Not compact (the print sheet): the full
 * elevation at `fixedUnitPx`, each equipment a faceplate with port dots, an HDF
 * grid or a row of jacks. Route equipment has a teal border, the selected one a
 * paper ring, proposed equipment is dashed, another network's device has a
 * grey stripe and a quieter plate (never opacity). In a plan the same drops as
 * before apply, with the same `rack-slot-<rack>-<unit>` test IDs.
 */
export default function RackElevation({
  snapshot,
  rackId,
  rows,
  colors,
  canEdit,
  compact,
  keepBelow = 0,
  index,
  wide = false,
  onPick,
  onOpen,
  fixedUnitPx,
  printing,
  onMoveEquipment,
  onCreateEquipment,
  picked,
  preview,
}: Props) {
  const cabinetBox = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(600)
  // The cabinet's inner width (no scrollbar): whether a block's port dots leave its name room.
  const [cabinetWidth, setCabinetWidth] = useState<number>()
  // The free unit under the pointer (or a drag) and where a drop there lands (D61, amended); a drawing aid only.
  // `onHalf`: a drag over the free half of a shared unit (its zone is that half).
  const [hot, setHot] = useState<{
    unit: number
    zone: Zone
    onHalf?: boolean
  }>()
  const { dragging, box } = useAddSession()
  const lastBox = useRef<{ unit: number; half?: 'left' | 'right' }>(null)
  // A drag that ends (dropped or let go anywhere) leaves no unit lit; the next pointer move lights it again.
  const wasDragging = useRef(false)
  useLayoutEffect(() => {
    if (wasDragging.current && !dragging) setHot(undefined)
    wasDragging.current = !!dragging
  }, [dragging])
  const shown: RackRow[] = useMemo(
    // The printed sheet folds free runs as Installed does (D61); the rack level only outside a plan.
    () => compactRack(rows, compact ? !canEdit : true),
    [compact, rows, canEdit],
  )
  // Rows drawn, in units of the grid: a free unit and a run are one, equipment its height.
  const span = (row: RackRow) => (row.kind === 'equipment' ? row.height : 1)
  const total = shown.reduce((n, r) => n + span(r), 0)
  // The room for the cabinet, from its top edge to the bottom of the scrolling
  // page, less what is kept free under it (the path card).
  // Measured in the viewport, never from the page's own height (which grows with the cabinet).
  useLayoutEffect(() => {
    const el = cabinetBox.current
    if (!compact || !el) return
    const scroller = scrollerOf(el)
    function measure() {
      const top =
        el!.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop
      const bottom = parseFloat(getComputedStyle(scroller).paddingBottom) || 0
      const next = Math.max(
        0,
        Math.floor(
          scroller.clientHeight - top - bottom - keepBelow - COMPACT_FRAME_PX,
        ),
      )
      setRoom((r) => (r === next ? r : next))
      const width = el!.clientWidth
      setCabinetWidth((w) => (w === width ? w : width))
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(scroller)
    window.addEventListener('resize', measure)
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [compact, keepBelow, total, wide])
  // The chosen unit stays in view inside a cabinet that scrolls (never the page).
  const selectedId = rows.flatMap(rowCells).find((c) => c.selected)?.equipmentId
  const boxMax = Math.max(COMPACT_MIN_BOX_PX, room + COMPACT_FRAME_PX)
  useLayoutEffect(() => {
    const cab = cabinetBox.current
    if (!compact || !cab || !selectedId) return
    if (cab.scrollHeight <= cab.clientHeight) {
      cab.scrollTop = 0
      return
    }
    const el = cab.querySelector<HTMLElement>(
      `.rack-block[data-equipment-id="${CSS.escape(selectedId)}"]`,
    )
    if (!el) return
    const c = cab.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    if (b.top < c.top) cab.scrollTop += b.top - c.top - COMPACT_FRAME_PX
    else if (b.bottom > c.bottom)
      cab.scrollTop += b.bottom - c.bottom + COMPACT_FRAME_PX
  }, [compact, selectedId, boxMax, total])
  // Per-equipment facts for the faceplates and the blocks' lines, one pass over the snapshot.
  const facts = useMemo(
    () =>
      blockFacts({
        endpoints: snapshot.endpoints,
        subpanels: snapshot.subpanels,
      }),
    [snapshot.endpoints, snapshot.subpanels],
  )
  const equipment = useMemo(
    () => new Map(snapshot.equipment.map((e) => [e.id, e])),
    [snapshot.equipment],
  )
  const networkName = useMemo(
    () => new Map(snapshot.networks.map((n) => [n.id, n.name])),
    [snapshot.networks],
  )
  // The rack level's port dots (R6), per equipment of this rack: one per port in face order.
  const dotsOf = useMemo(() => {
    const out = new Map<string, PortDot[]>()
    if (!compact || !index) return out
    for (const e of snapshot.equipment)
      if (e.rackId === rackId && !e.half) out.set(e.id, portDots(index, e.id))
    return out
  }, [compact, index, snapshot.equipment, rackId])
  const dotSize = wide ? DOT_SIZES.wide : DOT_SIZES.narrow

  const rack = snapshot.racks.find((r) => r.id === rackId)
  if (!rack) return null
  const handlers = { onMoveEquipment, onCreateEquipment }
  const gap = 2
  const unitPx = compact ? compactUnitPx(room, total) : (fixedUnitPx ?? 26)
  const every = compact ? 1 : labelEvery(unitPx)
  // Whether the free unit shows its halves, the pointer over it or not: a half
  // device dragged over it, or the add box open on it with Half width on.
  const halvesAt = (unit: number, hover: boolean) => {
    const boxHere = box?.rackId === rackId && box.unit === unit && !!preview
    return showHalves({
      canEdit,
      hover,
      dragging,
      boxHalf: boxHere ? preview.half : undefined,
    })
  }
  // Where a drop lands on a wholly free unit: the whole unit, a half device on the half under it.
  const zoneOf = (event: MouseEvent<HTMLElement>): Zone => {
    const r = event.currentTarget.getBoundingClientRect()
    return dropZone(event.clientX - r.left, r.width, dragging)
  }
  const halfOf = (zone: Zone) => (zone === 'whole' ? undefined : zone)
  // The unit and half the box was last opened at here: focus goes back to that
  // mark after the box (and so `box`) is gone.
  if (box?.rackId === rackId && box.unit !== undefined)
    lastBox.current = { unit: box.unit, half: box.half }
  const hover = (unit: number, zone: Zone | undefined, onHalf = false) =>
    setHot((h) =>
      zone === undefined
        ? h?.unit === unit
          ? undefined
          : h
        : h?.unit === unit && h.zone === zone && !!h.onHalf === onHalf
          ? h
          : { unit, zone, ...(onHalf ? { onHalf } : {}) },
    )
  // What a drop at the unit would cover and whether it fits (M5d part 5): outlined while dragging, and the drop's guard.
  const footprintAt = (
    unit: number,
    zone: Zone,
    onHalf: boolean,
  ): Footprint | undefined =>
    canEdit && isDragged(dragging)
      ? dropFootprint({
          equipment: snapshot.equipment,
          rackId,
          rackUnits: rack.units,
          unit,
          zone,
          onHalf,
          dragged: dragging,
        })
      : undefined
  const footprint =
    hot && dragging ? footprintAt(hot.unit, hot.zone, !!hot.onHalf) : undefined
  // A free unit's drop (the whole unit; a half device the half under the pointer), or, given `fixed`, the
  // free half of a shared unit (2b Task 5): a move there sends that half, a library item
  // opens the add box on it. A drop whose footprint does not fit does nothing (M5d part 5).
  const slotDrop = (unit: number, fixed?: 'left' | 'right') => {
    const zoneAt = (event: DragEvent<HTMLElement>): Zone =>
      fixed ?? zoneOf(event)
    return {
      onDragEnter: (event: DragEvent<HTMLElement>) => {
        if (canEdit && (!fixed || dragging)) hover(unit, zoneAt(event), !!fixed)
      },
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!canEdit) return
        event.preventDefault()
        const zone = zoneAt(event)
        event.dataTransfer.dropEffect =
          footprintAt(unit, zone, !!fixed)?.fits === false ? 'none' : 'copy'
        if (!fixed || dragging) hover(unit, zone, !!fixed)
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          hover(unit, undefined)
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (!canEdit) return
        const zone = zoneAt(event)
        const fits = footprintAt(unit, zone, !!fixed)?.fits !== false
        const half = fixed ?? halfOf(zone)
        hover(unit, undefined)
        addSession.endDrag()
        if (!fits) {
          event.preventDefault()
          return
        }
        if (
          dropInto(
            event.dataTransfer.getData(DRAG_TYPE),
            rackId,
            unit,
            handlers,
            half,
          )
        )
          event.preventDefault()
      },
    }
  }
  // A click or Enter on a free unit (a plan): the picked entry goes there at
  // once, else the add box opens there; a free half beside a half device opens it on that half.
  const addAt = (unit: number, half?: 'left' | 'right') => {
    if (picked) {
      if (half) onCreateEquipment?.(picked, rackId, unit, half)
      else onCreateEquipment?.(picked, rackId, unit)
    } else addSession.openAt(rackId, unit, half)
  }
  // Where each row starts in the grid (compact: top down by what is drawn; full: by unit).
  let cursor = 1
  const cabinetRows = shown.map((row) => {
    const start = compact
      ? cursor
      : row.kind === 'equipment'
        ? rack.units - row.topUnit + 1
        : row.kind === 'free' || row.kind === 'shared'
          ? rack.units - row.unit + 1
          : rack.units - row.top + 1
    cursor += span(row)
    return { row, start }
  })
  const gridRows = compact ? total : rack.units
  // The grid row of each unit drawn (a folded run has none; a plan folds nothing).
  const rowOfUnit = new Map<number, number>()
  for (const { row, start } of cabinetRows) {
    if (row.kind === 'equipment')
      for (let i = 0; i < row.height; i++)
        rowOfUnit.set(row.topUnit - i, start + i)
    else if (row.kind === 'free' || row.kind === 'shared')
      rowOfUnit.set(row.unit, start)
  }
  const outline = footprint && footprintOutline(footprint, rowOfUnit)
  // One equipment as a faceplate: the whole width, or (a half) one side of a shared unit.
  const block = (cell: EquipmentCell, half?: 'left' | 'right') => {
    const e = equipment.get(cell.equipmentId)!
    const blockPx = cell.height * unitPx + (cell.height - 1) * gap
    // The rack level: two lines on every block (D61 Q2). The printed sheet: a
    // half its name only, a full block the name and the small line from 30 px.
    const detail = compact
      ? 'lines'
      : half
        ? blockPx >= 12
          ? 'name'
          : 'none'
        : blockDetail(blockPx)
    const pieces = elevationSubtitlePieces(e, snapshot.networks)
    const subtitle = piecesText(pieces)
    const fact = facts.get(e.id)
    const ports = fact?.ports ?? 0
    const lines = blockLines(e, fact ?? {})
    const networkIds =
      e.role !== 'passive' && e.networkId ? networksOf(snapshot, e) : []
    const networkNames = networkIds.map((id) => networkName.get(id) ?? id)
    const stripe = networkIds.length ? stripeOf(colors, networkIds) : undefined
    const many = stripe && stripeText(stripe)
    const dots = dotsOf.get(e.id) ?? []
    const dotRows = e.kind === 'hdf' ? Math.max(1, fact?.rows ?? 1) : 2
    const withDots =
      compact &&
      showDots({
        cabinetWidth: cabinetWidth ?? (wide ? RACK_W_ONLY_PX : RACK_W_PX),
        count: dots.length,
        rows: dotRows,
        size: dotSize,
        half,
        blockHeight: cell.height * unitPx + (cell.height - 1) * gap,
      })
    const dotsId = `rack-dots-${rackId}-${e.id}`
    return (
      <button
        key={e.id}
        type="button"
        className="rack-block"
        data-equipment-id={e.id}
        data-kind={e.kind}
        data-unit={cell.unit}
        data-height={cell.height}
        data-half={half}
        data-selected={cell.selected}
        data-on-route={cell.onRoute}
        data-muted={cell.muted}
        data-proposed={cell.proposed}
        data-stripe-colors={
          stripe && 'colors' in stripe ? stripe.colors.length : 0
        }
        data-stripe-many={many}
        draggable={canEdit}
        aria-label={piecesText(
          blockName(e, { proposed: cell.proposed }, networkNames),
        )}
        aria-describedby={withDots ? dotsId : undefined}
        title={`${e.name} · ${subtitle}${many ? ` · ${many}` : ''}${cell.proposed ? ' · Proposed' : ''}`}
        style={{
          ['--stripe' as string]: stripe
            ? stripeBackground(stripe)
            : NO_NETWORK_EDGE,
        }}
        onDragStart={(event) => {
          event.dataTransfer.setData(DRAG_TYPE, `equipment:${e.id}`)
          event.dataTransfer.effectAllowed = 'copyMove'
          addSession.startDrag(draggedEquipment(e))
        }}
        onDragEnd={() => addSession.endDrag()}
        onClick={() => onPick?.(e.id)}
        onDoubleClick={() => onOpen?.(e.id)}
        onKeyDown={(event) => {
          // Enter on the chosen unit opens its page; on another it chooses it (the click).
          if (event.key !== 'Enter' || !cell.selected || !onOpen) return
          event.preventDefault()
          // A held Enter (after choosing) never opens the page.
          if (event.repeat) return
          onOpen(e.id)
        }}
      >
        {detail === 'lines' && (
          <span className="block-text block-lines">
            <span className="tape" title={e.name}>
              <Name variant="chip" className="name-cut" text={e.name} />
            </span>
            <small className="block-second" title={piecesText(lines.second)}>
              <Pieces pieces={lines.second} />
            </small>
          </span>
        )}
        {(detail === 'full' || detail === 'name') && (
          <span className="block-text">
            <span className="rack-block-name">
              <span className="tape" title={e.name}>
                <Name variant="chip" text={e.name} />
              </span>
              {cell.proposed && detail === 'full' && (
                <Chip kind="proposed" className="proposed-tag">
                  Proposed
                </Chip>
              )}
            </span>
            {detail === 'full' && (
              <small>
                <Pieces pieces={pieces} />
                {many && ` · ${many}`}
              </small>
            )}
          </span>
        )}
        {withDots && (
          <span
            // An HDF fills row by row, as its face reads; a switch column by column (port 1 over port 2).
            className={`port-dots${e.kind === 'hdf' ? ' by-row' : ''}`}
            id={dotsId}
            data-testid="port-dots"
            data-count={dots.length}
            title={dotsLabel(dots)}
            style={{
              ['--dot-rows' as string]: dotRows,
              ['--dot-cols' as string]: Math.ceil(dots.length / dotRows),
            }}
          >
            <span className="sr-only">{dotsLabel(dots)}</span>
            {dots.map((d, i) => (
              <i
                key={i}
                aria-hidden="true"
                className={d.cabled ? 'on' : undefined}
                // A cabled port whose network is unresolved takes the app's unresolved colour, never a free look.
                style={
                  d.cabled
                    ? {
                        ['--dot' as string]: d.networkId
                          ? colorOf(colors, d.networkId)
                          : UNRESOLVED_COLOR,
                      }
                    : undefined
                }
              />
            ))}
          </span>
        )}
        {!half && !compact && (
          <Plate
            kind={e.kind}
            itemType={e.itemType}
            count={e.kind === 'hdf' ? 0 : ports}
            rows={fact?.rows ?? 0}
          />
        )}
      </button>
    )
  }
  const figure = (
    <section className="rack-figure">
      {printing && (
        <header className="rack-heading title-row">
          <h2>
            <Name text={rack.name} />
          </h2>
          <span className="meta">{rack.units}U · front elevation</span>
        </header>
      )}
      <div
        className={`rack-cabinet ${compact ? 'compact' : ''}`}
        ref={cabinetBox}
        data-unit-px={unitPx}
        style={{
          gridTemplateRows: `repeat(${gridRows}, ${unitPx}px)`,
          ['--unit' as string]: `${unitPx}px`,
          ['--gap' as string]: `${gap}px`,
          ...(compact
            ? {
                ['--rack-max' as string]: `${boxMax}px`,
                ['--rail-h' as string]: `${total * unitPx + (total - 1) * gap}px`,
              }
            : {}),
        }}
      >
        <i className="rail left" aria-hidden />
        <i className="rail right" aria-hidden />
        {!compact &&
          Array.from({ length: rack.units }, (_, i) => rack.units - i).map(
            (unit) => {
              const label = unitLabel(unit, every)
              return label.show ? (
                <span
                  key={unit}
                  className={`unit-label ${label.strong ? 'strong' : ''}`}
                  style={{ gridColumn: 1, gridRow: rack.units - unit + 1 }}
                >
                  U{unit}
                </span>
              ) : null
            },
          )}
        {cabinetRows.map(({ row, start }) => {
          if (row.kind === 'run')
            return (
              <Fragment key={`run-${row.top}`}>
                <div
                  className="rack-slot free run"
                  data-testid={`rack-run-${rackId}-${row.top}-${row.bottom}`}
                  style={
                    compact
                      ? { gridColumn: '1 / span 2', gridRow: start }
                      : {
                          gridColumn: 2,
                          gridRow: `${start} / span ${row.top - row.bottom + 1}`,
                        }
                  }
                >
                  {freeText(row.bottom, row.top)}
                </div>
              </Fragment>
            )
          if (row.kind === 'free') {
            const hovered = hot?.unit === row.unit
            const halves = halvesAt(row.unit, hovered)
            const boxHere =
              box?.rackId === rackId && box.unit === row.unit && !!preview
            // The box lights its own choice; else the zone under the pointer.
            const lit = litHalves(
              !halves
                ? undefined
                : boxHere && !dragging
                  ? preview.half
                  : hovered
                    ? hot.zone
                    : undefined,
            )
            return (
              <Fragment key={`free-${row.unit}`}>
                {compact && (
                  <span
                    className={`unit-label ${row.unit % 5 === 0 ? 'strong' : ''}`}
                    style={{ gridColumn: 1, gridRow: start }}
                  >
                    {row.unit}
                  </span>
                )}
                <div
                  className="rack-slot free"
                  data-testid={`rack-slot-${rackId}-${row.unit}`}
                  data-drop-target={canEdit}
                  data-pick-target={canEdit && !!picked}
                  data-preview={
                    preview?.units.has(row.unit) ? 'true' : undefined
                  }
                  data-halves={halves ? 'true' : undefined}
                  data-zone={halves && hovered ? hot.zone : undefined}
                  // The whole unit lit under the pointer (a wholly free unit is one unit); a drag outlines its footprint instead.
                  data-hot={
                    canEdit && hovered && !halves && !dragging
                      ? 'true'
                      : undefined
                  }
                  tabIndex={canEdit ? 0 : undefined}
                  {...(canEdit && {
                    role: 'button',
                    'aria-label': `Add at ${unitText({ unit: row.unit })}`,
                    // Focus comes back here when the box closes, from the half it was opened on too.
                    [OPENER]: unitOpener(
                      rackId,
                      row.unit,
                      lastBox.current?.unit === row.unit
                        ? lastBox.current.half
                        : undefined,
                    ),
                  })}
                  style={{ gridColumn: 2, gridRow: start }}
                  onPointerMove={(event) => {
                    if (canEdit) hover(row.unit, zoneOf(event))
                  }}
                  onPointerLeave={() => hover(row.unit, undefined)}
                  onClick={() => {
                    // A wholly free unit is the whole unit wherever it is clicked; Half width is chosen in the box.
                    if (canEdit) addAt(row.unit)
                  }}
                  onKeyDown={(event) => {
                    // Enter or Space opens the box for the whole unit (Phys-15), as a click does.
                    if (
                      !canEdit ||
                      event.target !== event.currentTarget ||
                      (event.key !== 'Enter' && event.key !== ' ')
                    )
                      return
                    event.preventDefault()
                    if (!event.repeat) addAt(row.unit)
                  }}
                  {...slotDrop(row.unit)}
                >
                  {halves &&
                    (['left', 'right'] as const).map((half) => (
                      <span
                        key={half}
                        className="free-half"
                        data-testid={`rack-free-half-${rackId}-${row.unit}-${half}`}
                        data-half={half}
                        data-lit={lit[half] ? 'true' : undefined}
                        aria-hidden
                      />
                    ))}
                  {!halves &&
                    !compact &&
                    unitPx >= 18 &&
                    freeText(row.unit, row.unit)}
                </div>
              </Fragment>
            )
          }
          if (row.kind === 'shared')
            return (
              <Fragment key={`shared-${row.unit}`}>
                {compact && (
                  <span
                    className="unit-label"
                    style={{ gridColumn: 1, gridRow: start }}
                  >
                    {row.unit}
                  </span>
                )}
                <div
                  className="rack-slot occupied shared"
                  data-testid={`rack-slot-${rackId}-${row.unit}`}
                  data-shared="true"
                  style={{ gridColumn: 2, gridRow: start }}
                >
                  {(['left', 'right'] as const).map((half) => {
                    const cell = row[half]
                    return cell ? (
                      block(cell, half)
                    ) : (
                      // A free half is a place to add: it opens the box on that half (Half width on and fixed).
                      <button
                        key={half}
                        type="button"
                        className="rack-half-free"
                        data-testid={`rack-half-${rackId}-${row.unit}-${half}`}
                        data-half={half}
                        data-half-free="true"
                        data-pick-target={canEdit && !!picked}
                        aria-label={`Add on the free ${half} half of ${unitText({ unit: row.unit })}`}
                        disabled={!canEdit}
                        {...(canEdit && {
                          [OPENER]: unitOpener(rackId, row.unit, half),
                        })}
                        onClick={() => {
                          if (canEdit) addSession.openAt(rackId, row.unit, half)
                        }}
                        {...slotDrop(row.unit, half)}
                      >
                        {!compact &&
                          unitPx >= 18 &&
                          freeHalfText(row.unit, half)}
                      </button>
                    )
                  })}
                </div>
              </Fragment>
            )
          return (
            <Fragment key={row.equipmentId}>
              {compact && (
                <span
                  className="unit-label"
                  style={{
                    gridColumn: 1,
                    gridRow: `${start} / span ${row.height}`,
                  }}
                >
                  {unitColumnText(row.unit, row.height)}
                </span>
              )}
              <div
                className="rack-slot occupied"
                data-testid={`rack-slot-${rackId}-${row.unit}`}
                style={{
                  gridColumn: 2,
                  gridRow: `${start} / span ${row.height}`,
                }}
              >
                {block(row)}
              </div>
            </Fragment>
          )
        })}
        {outline && footprint && (
          // The units the drag would cover (M5d part 5): green when it fits, red with the reason when it does not.
          <div
            className="drop-footprint"
            data-testid="drop-footprint"
            data-fits={footprint.fits ? 'true' : 'false'}
            data-units={footprint.units.join(' ')}
            data-half={footprint.half}
            data-why-above={outline.whyAbove ? 'true' : undefined}
            aria-hidden
            style={{ gridColumn: 2, gridRow: outline.gridRow }}
          >
            {footprint.why && (
              <span
                className="drop-footprint-why"
                data-testid="drop-footprint-why"
              >
                <Pieces pieces={footprint.why} />
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  )
  // The hint is the rack list's line now (R6): the rack alone says it under its list.
  if (compact)
    return (
      <div className="rack-column" data-testid="rack-column">
        {figure}
      </div>
    )
  return (
    <div className="rack-level" style={{ paddingBottom: 25 }}>
      {figure}
    </div>
  )
}

/**
 * Where the footprint's outline is drawn in the cabinet's grid: from its top
 * unit's row down over its units; the reason goes above it when it reaches
 * the bottom of the rack. None when a unit of it is not drawn.
 */
function footprintOutline(
  footprint: Footprint,
  rowOfUnit: ReadonlyMap<number, number>,
): { gridRow: string; whyAbove: boolean } | undefined {
  const { units } = footprint
  if (!units.length) return undefined
  const top = rowOfUnit.get(units[units.length - 1])
  const bottom = rowOfUnit.get(units[0])
  if (top === undefined || bottom === undefined) return undefined
  return {
    gridRow: `${top} / span ${bottom - top + 1}`,
    whyAbove: units[0] === 1,
  }
}

/** The face of the equipment: port dots, an HDF grid with its rows, or a row of jacks. */
function Plate({
  kind,
  itemType,
  count,
  rows,
}: {
  kind: 'switch' | 'panel' | 'hdf' | 'rack_item'
  itemType?: string
  count: number
  rows: number
}) {
  if (kind === 'rack_item')
    return (
      <span
        className="plate"
        data-plate="rack-item"
        data-item-type={itemType}
        aria-hidden
      />
    )
  if (kind === 'hdf')
    return (
      <span className="plate" data-plate="hdf">
        {rows} rows
      </span>
    )
  return (
    <span
      className="plate"
      data-plate={kind}
      style={{
        width: `calc(${Math.min(count, 24)} * var(--rack-plate-dot))`,
      }}
      aria-hidden
    />
  )
}
