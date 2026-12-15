import { FACE_COLUMNS, fiberPair, layoutPlate } from './faces'
import { useNumberingFor } from './hdfNumbering'
import NumberingSwitch from './NumberingSwitch'
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { sideLabel } from '../../shared/equipment'
import type { Equipment, Network } from '../../shared/types'
import { colorOf, numberOn } from '../map/networkColors'
import {
  blockOnRoute,
  cellLook,
  endpointAria,
  legendNetworks,
  type Face,
} from './equipmentModel'
import { moveFocus, navCells } from './faceNav'
import { bandRows, hdfHead, jackText } from './faceFit'
import { useFaceFit, type FaceFit } from './useFaceFit'
import type { FaceEndpoint } from './faces'
import Name from '../../shared/ui/Name'
import { nameDir } from '../../shared/ui/nameDir'
import PlacePath from '../../shared/ui/PlacePath'
import Chip from '../../shared/ui/Chip'
import type { TextPiece } from '../../shared/textPieces'

const PER_ROW = 12
/** A face with at most this many jacks keeps its label strip whole (defect 4). */
const FEW_PORTS = 8

/** The port states drawn on a face, in a fixed order, for the legend. */
function faceStates(face: Props['face']) {
  const cells =
    face.kind === 'switch'
      ? face.rows.flat()
      : face.kind === 'panel'
        ? face.face.positions
        : face.face.blocks.flatMap((b) => b.positions)
  const present = new Set(cells.map((c) => c.portState))
  return (['reserved', 'disabled', 'faulty'] as const).filter((s) =>
    present.has(s),
  )
}

/** True when some jack drawn on the face carries a link light (cabled, not faulty, not on the route). */
function faceHasLink(face: Props['face']) {
  const cells =
    face.kind === 'switch'
      ? face.rows.flat()
      : face.kind === 'panel'
        ? face.face.positions
        : face.face.blocks.flatMap((b) => b.positions)
  return cells.some((c) => hasLink(c))
}

/**
 * A cabled jack is its network's colour and carries the link light (D55). A
 * faulty one swaps them for the fault light and shows no network colour; a
 * route jack is the route's green.
 */
const hasFill = (c: FaceEndpoint) =>
  cellLook(c).fill === 'cabled' && c.portState !== 'faulty'
/** Reserved and disabled keep their network fill and their hatch, with the light off. */
const hasLink = (c: FaceEndpoint) => hasFill(c) && !c.portState

/** True when some jack drawn on the face is on the selected route. */
function faceOnRoute(face: Props['face']) {
  const cells =
    face.kind === 'switch'
      ? face.rows.flat()
      : face.kind === 'panel'
        ? face.face.positions
        : face.face.blocks.flatMap((b) => b.positions)
  return cells.some((c) => c.onRoute)
}

/**
 * Extra marks on one jack, for the patching screen: a pair number, a tone
 * (preview, blocked, the next far jack, made in this session) that replaces the
 * fill, and disabled for a jack that cannot be chosen.
 */
export interface JackMark {
  tone?: 'preview' | 'blocked' | 'next' | 'made'
  badge?: number
  disabled?: boolean
  /** Said after the jack's own name, and shown in its tooltip. */
  note?: string
}
const KEYS = new Set([
  'ArrowRight',
  'ArrowLeft',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
])

interface Props {
  equipment: Equipment
  face: Face
  side?: 'front' | 'rear'
  meta: ReactNode
  /** The equipment's site, node and rack, shown after the meta line. */
  place?: string[]
  networks: readonly Network[]
  colors: ReadonlyMap<string, string>
  /** The tooltip of one endpoint ("port 3 · cable-a09 → PANEL-A 3 front"). */
  tooltip: (
    cell: FaceEndpoint & { fiberPair?: string },
    ordinal: number | undefined,
  ) => string
  /** A click or Enter on a jack; the event carries Shift for a range. */
  onSelect: (endpointId: string, event?: MouseEvent<HTMLElement>) => void
  onSide: (side: 'front' | 'rear') => void
  /** The "Print sheet" button next to the title. */
  onPrint?: () => void
  /** The "Open in inventory" button before it: this equipment's ports in the Inventory. */
  onOpenInventory?: () => void
  /** For a printed sheet: no controls, no tab stop. */
  printing?: boolean
  /** Proposed equipment (only in this plan): the title carries the PROPOSED tag. */
  proposed?: boolean
  /** Plan editing under the title (Delete… and its confirm); absent when not editing. */
  editSlot?: ReactNode
  /** Patching marks per endpoint; absent everywhere else. */
  decorate?: (endpointId: string) => JackMark | undefined
  /** Jacks whose port reaches an AGG or BB (the uplinks summary). */
  uplinkIds?: ReadonlySet<string>
  /**
   * Connects to: the jacks to light. When given, those jacks are marked and every
   * other jack is dimmed (a tone from `decorate` replaces a jack's fill and cannot
   * dim the rest, so this is its own prop). Absent: nothing is dimmed.
   */
  lit?: ReadonlySet<string>
  /** False hides the legend (the patching screen has its own). */
  legend?: boolean
  /** Jack columns a row of banks holds; the patching page passes a narrower count. */
  columns?: number
  /** No face-card header or legend and no own HDF scroll: the parent scrolls. */
  bare?: boolean
  /** No face-card header and no buttons (the page's bar and details line say it); the legend stays. */
  headless?: boolean
  /**
   * Size the face to its card: the biggest jack (up to `maxJack`) that keeps the
   * plate in the card's width and above the fold, an HDF in side-by-side bands
   * of rows when that makes the jacks bigger. Absent (the patching screen, a
   * printed sheet): the fixed sizes.
   */
  fit?: FaceFit
  /** The label strip's words instead of the name (patching: "From", "To"; the column head says the name). */
  plateLabel?: string
  /** Move the focus to this jack once the face is drawn and fitted (Go to peer). */
  focusRequest?: FocusRequest
  /** Called once the requested jack has the focus: the owner drops the request. */
  onFocused?: () => void
  /**
   * The label strip's text on the equipment's own page (R5): the model and the
   * count; the strip's right then says the side. Absent: the name and the count.
   */
  tape?: TextPiece[]
}

/** A request to focus one jack (Go to peer); a new object asks again. */
export interface FocusRequest {
  endpointId: string
}

/**
 * The face of one equipment: a switch's dark faceplate (ports 1,3,5… above
 * 2,4,6…), a panel's strip of jacks, or the HDF grid. Each endpoint is a real
 * button named by its state. Fill follows the state (white free, the circuit
 * network's color when cabled, teal on the route); the ring is the selected one.
 * Other networks' positions are always drawn. The face is one tab stop with a
 * roving focus: arrows move in the visual layout (across HDF blocks), Home and
 * End jump, Enter or Space selects.
 */
export default function FaceView({
  equipment,
  face,
  side,
  meta,
  place,
  networks,
  colors,
  tooltip,
  onSelect,
  onSide,
  onPrint,
  onOpenInventory,
  printing,
  proposed,
  editSlot,
  decorate,
  uplinkIds,
  lit,
  legend: showLegend = true,
  columns = FACE_COLUMNS,
  bare,
  headless,
  fit,
  plateLabel,
  focusRequest,
  onFocused,
  tape,
}: Props) {
  const numbering = useNumberingFor(equipment.id)
  const networkName = (id?: string) => networks.find((n) => n.id === id)?.name
  const cells = navCells(face, columns)
  const container = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLElement>(null)
  const hdfRows = face.kind === 'hdf' ? face.face.rows : 0
  const fitted = useFaceFit({
    fit,
    card,
    host: container,
    rows: hdfRows,
    resetKey: `${equipment.id}|${side ?? ''}|${numbering}|${face.kind}|${hdfRows}|${cells.length}|${columns}`,
  })
  const fitProps = fit
    ? {
        'data-fit': fitted.bands,
        style: fitted.style,
        // Few ports (a server, a half-unit device): the label strip keeps its text (defect 4).
        'data-few': face.kind !== 'hdf' && cells.length <= FEW_PORTS,
      }
    : undefined
  const [focusId, setFocusId] = useState<string>()
  // Go to peer: focus the far jack once it is drawn and the fit has settled
  // (a fit run redraws the jacks). Runs after every commit until it lands.
  const landed = useRef<FocusRequest | undefined>(undefined)
  useLayoutEffect(() => {
    if (!focusRequest || landed.current === focusRequest) return
    if (fitted.settling()) return
    const jack = container.current?.querySelector<HTMLElement>(
      `[data-endpoint-id="${CSS.escape(focusRequest.endpointId)}"]`,
    )
    if (!jack) return
    landed.current = focusRequest
    setFocusId(focusRequest.endpointId)
    jack.focus()
    onFocused?.()
  })
  const selected = [
    ...(face.kind === 'switch'
      ? face.rows.flat()
      : face.kind === 'panel'
        ? face.face.positions
        : face.face.blocks.flatMap((b) => b.positions)),
  ].find((c) => c.selected)?.endpointId
  // The one tab stop travels with the focus; before any focus, the selected
  // endpoint, else the first one drawn (an HDF draws its highest row on top).
  const activeId = cells.some((c) => c.id === focusId)
    ? focusId
    : (selected ?? moveFocus(cells, '', 'Home'))

  const onKeyDown = (event: KeyboardEvent) => {
    if (!KEYS.has(event.key)) return
    const current = (event.target as HTMLElement).getAttribute(
      'data-endpoint-id',
    )
    if (!current) return
    event.preventDefault()
    const next = moveFocus(cells, current, event.key)
    if (!next) return
    setFocusId(next)
    container.current
      ?.querySelector<HTMLElement>(`[data-endpoint-id="${CSS.escape(next)}"]`)
      ?.focus()
  }

  const button = (
    cell: FaceEndpoint & { fiberPair?: string },
    text: string | string[],
    kind: string,
    extra: Record<string, unknown> = {},
    ordinal?: number,
    aria?: string,
  ) => {
    const lines = typeof text === 'string' ? [text] : text
    const body =
      lines.length === 1
        ? lines[0]
        : lines.map((l) => (
            <span key={l} className="jack-line">
              {l}
            </span>
          ))
    const look = cellLook(cell)
    const mark = cell.endpointId ? decorate?.(cell.endpointId) : undefined
    const uplink = !!cell.endpointId && !!uplinkIds?.has(cell.endpointId)
    const fill = colorOf(colors, cell.networkId ?? '')
    // Patching (D66 R1): a jack that cannot be chosen is flat and pale, its network only a bar.
    const off = !!mark?.disabled && !mark.tone
    const link = hasLink(cell) && !mark?.tone && !off
    // A chosen jack is the ink key (D66): its network is only the bar along its bottom.
    const style =
      hasFill(cell) && !mark?.tone
        ? look.selected || off
          ? ({ '--jack-net': fill } as CSSProperties)
          : ({
              backgroundColor: fill,
              borderColor: 'transparent',
              '--net-on': numberOn(fill),
            } as CSSProperties)
        : undefined
    return (
      <button
        key={cell.endpointId ?? `${lines.join()}-${JSON.stringify(extra)}`}
        type="button"
        className={`face-cell ${kind} fill-${look.fill === 'cabled' && !hasFill(cell) ? 'free' : look.fill} ${look.selected ? 'is-selected' : ''} ${mark?.tone ? `tone-${mark.tone}` : ''}${off ? ' is-off' : ''} ${cell.portState ? `port-state-${cell.portState}` : ''}`}
        style={style}
        disabled={!cell.endpointId || !!mark?.disabled}
        tabIndex={cell.endpointId === activeId ? 0 : -1}
        data-testid="face-endpoint"
        data-endpoint-id={cell.endpointId}
        data-state={look.fill}
        data-selected={look.selected}
        data-network={cell.networkId ?? ''}
        data-tone={mark?.tone}
        data-lit={
          lit
            ? String(!!cell.endpointId && lit.has(cell.endpointId))
            : undefined
        }
        data-uplink={uplink ? 'true' : undefined}
        aria-description={uplink ? 'reaches an AGG or BB' : undefined}
        data-port-state={cell.portState}
        data-link={link ? 'true' : undefined}
        data-pair={mark?.badge}
        title={[tooltip(cell, ordinal), mark?.note].filter(Boolean).join(' · ')}
        aria-label={[
          endpointAria(
            { name: equipment.name, kind: equipment.kind, side },
            cell,
            networkName(cell.networkId),
            ordinal,
          ),
          aria,
          cell.portState,
          mark?.note,
        ]
          .filter(Boolean)
          .join(', ')}
        onFocus={() => cell.endpointId && setFocusId(cell.endpointId)}
        onClick={(event) => cell.endpointId && onSelect(cell.endpointId, event)}
        {...extra}
      >
        {cell.portState ? <span className="jack-number">{body}</span> : body}
        {uplink && (
          <span className="uplink-arrow" aria-hidden="true">
            ↑
          </span>
        )}
        {mark?.badge !== undefined && (
          <span className="pair-badge" aria-hidden="true">
            {mark.badge}
          </span>
        )}
      </button>
    )
  }

  const chunks = <T,>(list: T[]) => {
    const rows: T[][] = []
    for (let i = 0; i < list.length; i += PER_ROW)
      rows.push(list.slice(i, i + PER_ROW))
    return rows
  }
  const legend = legendNetworks(face, networks)

  /** One grid of an HDF: the letters, then each of `runRows` (highest first) with its four modules. */
  const hdfGrid = (runRows: number[], key: string) =>
    face.kind !== 'hdf' ? null : (
      <div key={key} className="hdf-grid">
        <span className="hdf-corner" />
        {['A', 'B', 'C', 'D'].map((c) => (
          <span key={c} className="hdf-col">
            {c}
          </span>
        ))}
        {runRows.flatMap((row) => [
          <span key={`row-${row}`} className="hdf-row">
            {row}
          </span>,
          ...face.face.blocks
            .filter((b) => b.row === row)
            .map((b) => (
              <div
                key={b.label}
                className="hdf-module"
                data-testid="face-block"
                data-block={b.label}
                title={b.label}
                data-on-route={blockOnRoute(b)}
              >
                <div className="hdf-positions">
                  {b.positions.map((p) =>
                    button(
                      p,
                      jackText(p.position, numbering, fitted.jack),
                      'jack hdf-jack',
                      { 'data-block': b.label, 'data-position': p.position },
                      undefined,
                      numbering === 'pigtails'
                        ? `pigtails ${p.fiberPair}`
                        : undefined,
                    ),
                  )}
                </div>
              </div>
            )),
        ])}
      </div>
    )

  return (
    <section
      ref={card}
      className={`${bare ? 'face-card face-bare' : 'face-card'}${fit ? ' face-fit' : ''}`}
      aria-label={`${equipment.name} face`}
    >
      {!bare && !headless && (
        <header className="face-head">
          <div>
            <h2>
              <Name variant="chip" text={equipment.name} />
              {proposed && (
                <Chip
                  kind="proposed"
                  className="proposed-tag"
                  testId="proposed-tag"
                >
                  Proposed
                </Chip>
              )}
              {onOpenInventory && !printing && (
                <button className="btn print-button" onClick={onOpenInventory}>
                  Open in inventory
                </button>
              )}
              {onPrint && !printing && (
                <button className="btn print-button" onClick={onPrint}>
                  Print sheet
                </button>
              )}
            </h2>
            <p>
              {meta}
              {place && place.length > 0 && (
                <>
                  {meta && ' · '}
                  <PlacePath parts={place} />
                </>
              )}
            </p>
          </div>
          <div className="face-switches">
            {face.kind !== 'switch' && !printing && (
              <div className="seg side-switch" role="group" aria-label="Side">
                {(['front', 'rear'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={side === s}
                    className={side === s ? 'active' : ''}
                    onClick={() => onSide(s)}
                  >
                    {sideLabel(equipment, s)}
                  </button>
                ))}
              </div>
            )}
            {(face.kind === 'hdf' || face.kind === 'panel') && !printing && (
              <NumberingSwitch equipmentIds={[equipment.id]} />
            )}
          </div>
        </header>
      )}
      {!bare && !headless && editSlot}

      <div
        ref={container}
        onKeyDown={onKeyDown}
        data-picking={lit ? 'true' : undefined}
      >
        {face.kind === 'switch' && (
          <div
            className="faceplate"
            data-kind="switch"
            data-banks={face.banks.length}
            {...fitProps}
          >
            <PlateHead
              name={plateLabel ?? equipment.name}
              tape={tape}
              meta={
                tape
                  ? 'front'
                  : `${face.rows.reduce((n, r) => n + r.length, 0)} ports`
              }
            />
            {layoutPlate(face.banks, columns).map((row, r) => (
              <div key={r} className="plate-bank-row" data-testid="bank-row">
                {row.map((unit, u) => (
                  <div
                    key={`${unit.group}-${u}`}
                    className="plate-bank"
                    data-testid="port-bank"
                    data-group={unit.group}
                  >
                    {/* One group: no title on the face (R5); its ports say it. */}
                    {unit.caption && face.banks.length > 1 ? (
                      <p className="bank-caption" data-testid="bank-caption">
                        {unit.caption}
                      </p>
                    ) : (
                      face.banks.length > 1 && (
                        <p className="bank-caption" aria-hidden="true">
                          &nbsp;
                        </p>
                      )
                    )}
                    <div className="plate-ports">
                      {unit.cells.map((cell, n) =>
                        button(
                          cell,
                          // Its number in the bank: a 48-port bank's second block shows 25…48.
                          String(unit.start + n + 1),
                          'jack',
                          {
                            'data-row': n % 2,
                            'data-position': unit.start + n + 1,
                          },
                          // A grouped port is named by its label, an old one by its number.
                          unit.group > 0 ? undefined : unit.start + n + 1,
                        ),
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {face.kind === 'panel' && (
          <div className="faceplate" data-kind="panel" {...fitProps}>
            <PlateHead
              name={plateLabel ?? equipment.name}
              tape={tape}
              meta={
                tape
                  ? sideLabel(equipment, face.face.side)
                  : equipment.deviceType === 'lancast'
                    ? `${sideLabel(equipment, face.face.side)} · ${face.face.positions.length} ${face.face.positions.length === 1 ? 'converter' : 'converters'}`
                    : `${face.face.positions.length} positions`
              }
            />
            <div className="plate-strip">
              {chunks(face.face.positions).map((row) =>
                row.map((cell) =>
                  button(
                    // In Pigtails the tooltip names the pair (a small jack shows one fiber).
                    numbering === 'pigtails'
                      ? { ...cell, fiberPair: fiberPair(cell.position) }
                      : cell,
                    jackText(cell.position, numbering, fitted.jack),
                    'jack panel-jack',
                    {
                      'data-row': Math.floor((cell.position - 1) / PER_ROW),
                      'data-position': cell.position,
                    },
                    undefined,
                    numbering === 'pigtails'
                      ? `pigtails ${fiberPair(cell.position)}`
                      : undefined,
                  ),
                ),
              )}
            </div>
          </div>
        )}

        {face.kind === 'hdf' && (
          <div className="faceplate" data-kind="hdf" {...fitProps}>
            <PlateHead
              name={plateLabel ?? equipment.name}
              tape={tape}
              meta={
                fit
                  ? hdfHead(side ?? 'front', face.face.rows, fitted.bands)
                  : (side ?? 'front')
              }
            />
            <div
              className={
                fit ? 'hdf-scroll fit' : bare ? 'hdf-scroll bare' : 'hdf-scroll'
              }
            >
              {fit ? (
                <div className="hdf-bands">
                  {bandRows(face.face.rows, fitted.bands).flatMap((run, i) => [
                    ...(i > 0
                      ? [
                          <i
                            key={`gap-${i}`}
                            className="band-gap"
                            aria-hidden="true"
                          />,
                        ]
                      : []),
                    hdfGrid(run, `band-${i}`),
                  ])}
                </div>
              ) : (
                hdfGrid(
                  Array.from(
                    { length: face.face.rows },
                    (_, i) => face.face.rows - i,
                  ),
                  'all',
                )
              )}
            </div>
          </div>
        )}
      </div>

      {showLegend && !bare && (
        <footer className="face-legend legend" aria-label="Legend">
          <span>
            <i className="fill-free" /> free
          </span>
          {legend.map((id) => (
            <span key={id} data-testid="legend-network" data-network={id}>
              <i
                className="fill-cabled"
                style={{ background: colorOf(colors, id) }}
              />{' '}
              {networkName(id)}
            </span>
          ))}
          {faceHasLink(face) && (
            <span data-testid="legend-link">
              <i className="link-mark fill-cabled" /> link
            </span>
          )}
          {faceStates(face).map((s) => (
            <span key={s} data-testid="legend-state">
              <i className={`port-state-${s}`} /> {s}
            </span>
          ))}
          {faceOnRoute(face) && (
            <span data-testid="legend-route">
              <i className="fill-route" /> on the selected route
            </span>
          )}
          {uplinkIds && uplinkIds.size > 0 && (
            <span data-testid="legend-uplink">
              <i className="uplink-mark" /> reaches an AGG or BB
            </span>
          )}
          <span>
            <i className="is-selected" /> selected
          </span>
        </footer>
      )}
    </section>
  )
}

/**
 * The head line of a faceplate: the name on a label strip and a short note in
 * mono. Drawn from data attributes (CSS content), so the name is not repeated
 * as text next to the title above; the strip isolates it like <bdi>.
 */
function PlateHead({
  name,
  tape,
  meta,
}: {
  name: string
  /** The equipment page's strip (R5): pieces, each name in its own isolated run. */
  tape?: TextPiece[]
  meta: string
}) {
  if (tape)
    return (
      <div className="plate-head" aria-hidden="true">
        <span className="tape plate-name">
          {tape.map((p, i) =>
            'name' in p ? (
              <span
                key={i}
                className="plate-piece"
                data-name={p.name}
                dir={nameDir(p.name)}
              />
            ) : (
              <span key={i} className="plate-piece" data-name={p.text} />
            ),
          )}
        </span>
        <span className="plate-meta" data-meta={meta} />
      </div>
    )
  return (
    <div className="plate-head" aria-hidden="true">
      <span className="tape plate-name" data-name={name} dir={nameDir(name)} />
      <span className="plate-meta" data-meta={meta} />
    </div>
  )
}
