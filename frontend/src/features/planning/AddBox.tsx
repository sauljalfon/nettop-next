import { unitText } from '../../shared/equipment'
import { useWhyNot } from '../account/session'
import WhyLine from '../account/WhyLine'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  defaultRackItemHeight,
  rackItemTypeLabel,
} from '../../shared/rackItems'
import { usePageLeft } from '../../shared/pageLeft'
import type { Plan, Snapshot } from '../../shared/types'
import Chip from '../../shared/ui/Chip'
import Field from '../../shared/ui/Field'
import Name from '../../shared/ui/Name'
import Pieces from '../../shared/ui/Pieces'
import { optionText } from '../../shared/textPieces'
import {
  defaultNetwork,
  MODEL_TYPE_LABEL,
  modelPortCount,
  modelType,
  seriesNames,
} from '../models/model'
import { useSwitchModels } from '../models/useSwitchModels'
import {
  boxFit,
  boxHeight,
  buildBox,
  canHalf,
  halfChoice,
  halfFit,
  halfHint,
  otherHalfName,
  LANCAST_MAX_CONVERTERS,
  maxHowMany,
  unitHalves,
  type NewItem,
  type Side,
  DEFAULT_HDF,
  firstFit,
  howMany,
  MAX_HOW_MANY,
  occupiedUnits,
  PANEL_MAX_POSITIONS,
  PANEL_POSITIONS,
  startHeight,
  startName,
  takenUnits,
  whereText,
  type BoxValues,
  type SwitchRole,
} from './boxModel'
import { addSession, type BoxRequest } from './addSession'
import type { BoxPreview } from '../physical/halfZones'
import { EditError } from './ConfirmShell'
import { HDF_MAX_ROWS, hdfPositions } from './containers'
import { useLastEdit, type PlanEdit } from './editing'
import { useAsyncAction } from './useAsyncAction'
import { useInlineDialog } from './useInlineDialog'
import './addbox.css'

const ROLES: { role: SwitchRole; label: string }[] = [
  { role: 'access', label: 'Access' },
  { role: 'aggregation', label: 'AGG' },
  { role: 'backbone', label: 'BB' },
]

/** The `data-opener` mark of a free unit: focus goes back to it when the box closes. */
export const unitOpener = (
  rackId: string,
  unit: number,
  half?: 'left' | 'right',
) => `unit-slot:${rackId}:${unit}${half ? `:${half}` : ''}`

/** Where the unit is on the screen, followed through scrolling and resizing; the rack itself when the unit is out of the drawing. */
function useAnchor(rackId: string, unit: number | undefined) {
  const [rect, setRect] = useState<DOMRect>()
  useLayoutEffect(() => {
    const read = () => {
      const el =
        (unit !== undefined &&
          document.querySelector(
            `[data-testid="rack-slot-${rackId}-${unit}"]`,
          )) ||
        document.querySelector('[data-testid="rack-column"]')
      setRect(el?.getBoundingClientRect())
    }
    read()
    window.addEventListener('resize', read)
    window.addEventListener('scroll', read, true)
    return () => {
      window.removeEventListener('resize', read)
      window.removeEventListener('scroll', read, true)
    }
  }, [rackId, unit])
  return rect
}

/**
 * The small box at the unit (D51): what a click or a drop of a library entry
 * on a free unit opens, in a plan only. One box per kind (a switch of a model,
 * a patch panel, an HDF, a rack item); Enter adds, Escape cancels. It stacks
 * `How many` devices down from the unit, marks the units they will take and
 * refuses in words when they do not fit. Add sends one batch; the server's
 * refusal shows here.
 */
export default function AddBox({
  request,
  snapshot,
  edit,
  editWhy,
  headerNetworkId,
  onClose,
  onAdded,
  onManageNetworks,
  onPreview,
}: {
  request: BoxRequest
  snapshot: Snapshot
  edit?: PlanEdit
  /** M7 T6: why this account cannot change the open draft (the role, or the draft's state). */
  editWhy?: string
  /** The header's network: the box starts on it when the rack's switches do not agree. */
  headerNetworkId?: string
  onClose: () => void
  onAdded: (plan: Plan, names: string[]) => void
  onManageNetworks: () => void
  /** The units the new equipment will take (and its half), for the rack to mark. */
  onPreview: (preview: BoxPreview | undefined) => void
}) {
  const { rackId } = request
  // Opened with nothing picked, the box lets the user choose what to add.
  const [item, setItem] = useState<NewItem>(request.item)
  const rack = snapshot.racks.find((r) => r.id === rackId)
  const models = useSwitchModels()
  const model =
    item.type === 'model'
      ? models.models?.find((m) => m.id === item.modelId)
      : undefined
  const gone = item.type === 'model' && !!models.models && !model
  const run = useLastEdit(edit)
  const action = useAsyncAction()
  // The box asks the server again when it opens: a model deleted since the card was drawn is gone.
  const refetch = models.refetch
  useEffect(() => {
    if (item.type === 'model') void refetch()
    // Once per box.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.token])

  const occupied = useMemo(
    () => occupiedUnits(snapshot.equipment, rackId),
    [snapshot.equipment, rackId],
  )
  const node = snapshot.nodes.find((n) => n.id === rack?.nodeId)
  const rackSwitchNetworks = snapshot.equipment
    .filter((e) => e.rackId === rackId && e.kind === 'switch')
    .map((e) => e.networkId ?? '')
  const start = useMemo(() => {
    const net = defaultNetwork(rackSwitchNetworks, headerNetworkId)
    return {
      net,
      lastPanel: addSession.lastPanel(),
      hdf: addSession.lastHdf() ?? DEFAULT_HDF,
    }
    // Fixed when the box opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request.token])
  const [values, setValues] = useState<BoxValues>(() => ({
    name: '',
    count: '1',
    role: 'access',
    networkId: start.net.id ?? '',
    positions: item.type === 'lancast' ? '1' : String(start.lastPanel ?? 24),
    rows: String(start.hdf.rows),
    height:
      item.type === 'hdf'
        ? String(
            rack && request.unit !== undefined
              ? startHeight(occupied, rack, request.unit, start.hdf.height)
              : start.hdf.height,
          )
        : item.type === 'rack_item'
          ? String(defaultRackItemHeight(item.itemType))
          : '1',
    itemText: '',
    half: !!request.half,
    side: request.half ?? 'left',
    networkIds: start.net.id ? [start.net.id] : [],
    deviceText: '',
  }))
  const [edited, setEdited] = useState({
    name: false,
    height: false,
    network: false,
    text: false,
  })
  const [otherPositions, setOtherPositions] = useState(
    start.lastPanel !== undefined &&
      !(PANEL_POSITIONS as readonly number[]).includes(start.lastPanel),
  )
  const many =
    item.type === 'model' || item.type === 'panel' || item.type === 'lancast'
  const type = model ? modelType(model) : 'switch'
  const height = boxHeight(item, model, values)
  const count = howMany(item, values.count)
  // Where the first device's top is: the unit it was opened at, else the first run that fits.
  const [top] = useState(() =>
    rack
      ? (request.unit ?? firstFit(occupied, rack.units, height) ?? undefined)
      : undefined,
  )
  const halves = useMemo(
    () => unitHalves(snapshot.equipment, rackId, top ?? 0),
    [snapshot.equipment, rackId, top],
  )
  const halfOffered = canHalf(item, height)
  const halved = values.half && halfOffered
  // Fixed only while the other half is still taken now.
  const fixedHalf = halfChoice(halves, request.half).fixed
  const fit =
    rack && top !== undefined
      ? halved
        ? halfFit(halves, top, values.side, count)
        : boxFit(occupied, rack, top, height, count, many)
      : { error: 'There is no free run of units in this rack.' }
  const lowest = 'lowest' in fit ? fit.lowest : []
  const lowestUnit = lowest.length ? lowest[0] : (top ?? 1)
  const suggested = startName(item, {
    equipment: snapshot.equipment,
    racks: snapshot.racks,
    rackId,
    role: type === 'switch' ? values.role : 'access',
    nodeName: node?.name,
    rackName: rack?.name,
    unit: lowestUnit,
    itemType: item.type === 'rack_item' ? item.itemType : undefined,
    itemText: values.itemText,
    count,
  })
  const name = edited.name ? values.name : suggested
  const deviceText = edited.text ? values.deviceText : (model?.deviceText ?? '')
  // Network A "like the other switches in this rack": until the user chooses another.
  const networkId = values.networkId
  const set = (patch: Partial<BoxValues>) => {
    setValues((v) => ({ ...v, ...patch }))
    if ('name' in patch) setEdited((e) => ({ ...e, name: true }))
    if ('height' in patch) setEdited((e) => ({ ...e, height: true }))
    if ('networkId' in patch) setEdited((e) => ({ ...e, network: true }))
    if ('deviceText' in patch) setEdited((e) => ({ ...e, text: true }))
    action.clear()
  }
  // While it does not fit, the header still says where it was opened.
  const fitHalves =
    'halves' in fit ? (fit as { halves: Side[] }).halves : undefined
  const placed =
    whereText(lowest, height, fitHalves) ??
    (top !== undefined ? unitText({ unit: top }) : undefined)
  // One device on one half lights that half on the rack (two fill the unit).
  const previewHalf = fitHalves?.length === 1 ? fitHalves[0] : undefined
  useEffect(() => {
    onPreview(
      lowest.length
        ? {
            units: new Set(takenUnits(lowest, height)),
            ...(previewHalf ? { half: previewHalf } : {}),
          }
        : undefined,
    )
    return () => onPreview(undefined)
    // The units, not the array identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lowest.join(','), height, previewHalf])
  const turnHalfOn = () => {
    const choice = halfChoice(halves)
    set({
      half: true,
      side: choice.side,
      count: String(Math.min(Math.max(count || 1, 1), 2)),
    })
  }

  const dialog = useInlineDialog<HTMLFormElement>(
    onClose,
    unitOpener(rackId, request.unit ?? top ?? 0, request.half),
  )
  const rect = useAnchor(rackId, request.unit ?? top)
  const floor = usePageLeft()
  const [shiftTop, setShiftTop] = useState(0)
  const formRef = dialog.ref
  useLayoutEffect(() => {
    const el = formRef.current
    if (!el || !rect) return
    const room = window.innerHeight - 8
    const want = rect.top - 8
    setShiftTop(Math.max(8, Math.min(want, room - el.offsetHeight)))
  }, [rect, formRef, values, action.error])

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    if (!rack || !run || top === undefined) return
    void action
      .run(async () => {
        // The card may be older than the model: ask again, add from what the server has now.
        let current = model
        if (item.type === 'model') {
          const list = await refetch()
          current = list?.find((m) => m.id === item.modelId)
          if (!current) throw new Error('This model is gone.')
        }
        const built = buildBox({
          item,
          model: current,
          rack,
          top,
          occupied,
          taken: new Set(snapshot.equipment.map((e) => e.name.toLowerCase())),
          values: { ...values, name, deviceText },
          halves,
        })
        if ('error' in built) throw new Error(built.error)
        const saved = await run({
          type: 'batch',
          batch: { commands: built.commands },
        })
        return { saved, names: built.names }
      })
      .then((done) => {
        if (!done) return
        if (item.type === 'panel')
          addSession.rememberPanel(Number(values.positions))
        if (item.type === 'hdf')
          addSession.rememberHdf(Number(values.rows), height)
        onAdded(done.saved, done.names)
      })
  }

  const title =
    item.type === 'model' ? (
      <Name text={model?.name ?? 'device'} className="name-cut" />
    ) : item.type === 'panel' ? (
      'Patch panel'
    ) : item.type === 'lancast' ? (
      'Lancast'
    ) : item.type === 'hdf' ? (
      'HDF'
    ) : (
      rackItemTypeLabel(item.itemType)
    )
  const names =
    many && count > 1 && count <= MAX_HOW_MANY && lowest.length
      ? seriesNames(name || '…', count)
      : []
  const noNetworks = snapshot.networks.length === 0
  const networkWhy =
    type === 'switch' && !edited.network && start.net.why === 'rack'
      ? 'like the other switches in this rack'
      : !edited.network && start.net.why === 'header'
        ? 'the network shown in the header'
        : undefined
  const pending = action.pending
  const refusal = gone ? 'This model is gone.' : 'error' in fit ? fit.error : ''
  // M7 T6: a role that cannot plan sees why (the server refuses it anyway).
  const role = useWhyNot('plan')
  const roleWhy = editWhy ?? role
  const canAdd =
    !roleWhy &&
    !pending &&
    !refusal &&
    !!run &&
    (item.type !== 'model' || !!model) &&
    !!rack

  const box = (
    <form
      {...dialog}
      className="inline-form proposes add-box"
      aria-label="Add equipment"
      data-testid="add-box"
      data-item={item.type}
      noValidate
      style={
        {
          left: rect
            ? Math.max(
                floor + 8,
                Math.min(rect.right + 14, window.innerWidth - 350),
              )
            : floor + 24,
          top: rect ? shiftTop : 80,
          // Where the caret points: the middle of the unit, along the box's start edge.
          '--caret': rect
            ? `${rect.top + rect.height / 2 - shiftTop - 6}px`
            : '14px',
        } as React.CSSProperties
      }
      onSubmit={submit}
    >
      <div className="form-head">
        <strong className="form-title">
          <span className="form-title-add">Add&nbsp;</span>
          {title}
        </strong>
        <span className="muted where">{placed ? `at ${placed}` : ''}</span>
        <Chip kind="proposed" className="proposed-tag">
          Proposed
        </Chip>
      </div>
      {request.choose && (
        <Field label="What to add">
          {(id) => (
            <select
              id={id}
              value={
                item.type === 'model'
                  ? `model:${item.modelId}`
                  : item.type === 'lancast'
                    ? 'lancast'
                    : 'panel'
              }
              onChange={(e) => {
                const v = e.target.value
                const next: NewItem = v.startsWith('model:')
                  ? { type: 'model', modelId: v.slice(6) }
                  : v === 'panel'
                    ? { type: 'panel' }
                    : { type: 'lancast' }
                setItem(next)
                set({
                  positions:
                    next.type === 'lancast'
                      ? '1'
                      : String(start.lastPanel ?? 24),
                })
              }}
            >
              <optgroup label="Device models">
                {(models.models ?? [])
                  .filter((m) => m.height === 1)
                  .map((m) => (
                    <option key={m.id} value={`model:${m.id}`}>
                      {optionText([
                        { name: m.name },
                        { text: ` (${MODEL_TYPE_LABEL[modelType(m)]})` },
                      ])}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Passive">
                <option value="lancast">Lancast</option>
                <option value="panel">Patch panel</option>
              </optgroup>
            </select>
          )}
        </Field>
      )}
      <Field label="Name">
        {(id) => (
          <input
            id={id}
            type="text"
            value={name}
            dir="auto"
            autoComplete="off"
            placeholder={
              item.type === 'model'
                ? 'e.g. EDGE-31'
                : item.type === 'panel'
                  ? 'e.g. PANEL-A'
                  : item.type === 'hdf'
                    ? 'e.g. HDF-03'
                    : undefined
            }
            onChange={(e) => set({ name: e.target.value })}
          />
        )}
      </Field>
      {item.type === 'model' && type === 'other' && (
        <Field label="What it is">
          {(id) => (
            <input
              id={id}
              type="text"
              value={deviceText}
              autoComplete="off"
              maxLength={100}
              placeholder="e.g. Wireless controller"
              onChange={(e) => set({ deviceText: e.target.value })}
            />
          )}
        </Field>
      )}
      {item.type === 'model' && (type === 'router' || type === 'firewall') && (
        <fieldset className="field add-box-networks">
          <legend className="label">Networks (at least one, all equal)</legend>
          {noNetworks && <span className="muted">No networks yet</span>}
          {snapshot.networks.map((n) => (
            <label key={n.id} className="add-box-tick">
              <input
                type="checkbox"
                checked={values.networkIds.includes(n.id)}
                onChange={(e) =>
                  set({
                    networkIds: e.target.checked
                      ? [...values.networkIds, n.id]
                      : values.networkIds.filter((x) => x !== n.id),
                  })
                }
              />
              <Name text={n.name} />
            </label>
          ))}
          <span className="hint">
            On the tree of each, at the top (BB column).
          </span>
        </fieldset>
      )}
      {item.type === 'model' && !(type === 'router' || type === 'firewall') && (
        <div className="field-grid">
          {type === 'switch' && (
            <div className="field">
              <span className="label" id="add-box-role">
                Role
              </span>
              <div className="seg" role="group" aria-labelledby="add-box-role">
                {ROLES.map((r) => (
                  <button
                    key={r.role}
                    type="button"
                    aria-pressed={values.role === r.role}
                    onClick={() => set({ role: r.role })}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Field label="Network">
            {(id) => (
              <select
                id={id}
                aria-label="Network"
                value={networkId}
                disabled={noNetworks}
                onChange={(e) => set({ networkId: e.target.value })}
              >
                {noNetworks ? (
                  <option value="">No networks yet</option>
                ) : (
                  <>
                    <option value="" disabled>
                      Choose…
                    </option>
                    {snapshot.networks.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.name}
                      </option>
                    ))}
                  </>
                )}
              </select>
            )}
          </Field>
        </div>
      )}
      {item.type === 'model' && networkWhy && (
        <p className="hint add-box-why" data-testid="add-box-network-why">
          Network: {networkWhy}
        </p>
      )}
      {item.type === 'model' && noNetworks && (
        <p className="hint" data-testid="no-networks-hint">
          A device belongs to a network.{' '}
          <button
            type="button"
            className="link-button"
            onClick={onManageNetworks}
          >
            Manage networks…
          </button>
        </p>
      )}
      {item.type === 'model' && model && (
        <p className="hint add-box-model">
          <span>
            {modelPortCount(model)} ports · {model.height}U ·
          </span>
          <Name text={model.name} className="name-cut" />
        </p>
      )}
      {item.type === 'panel' && (
        <Field
          label="Positions"
          hint={
            otherPositions
              ? `1–${PANEL_MAX_POSITIONS} positions`
              : 'front and rear, one bridge each'
          }
        >
          {(id) => (
            <span className="add-box-positions">
              <span className="seg" role="group" aria-label="Positions">
                {PANEL_POSITIONS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={
                      !otherPositions && values.positions === String(n)
                    }
                    onClick={() => {
                      setOtherPositions(false)
                      set({ positions: String(n) })
                    }}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  aria-pressed={otherPositions}
                  onClick={() => setOtherPositions(true)}
                >
                  Other…
                </button>
              </span>
              {otherPositions && (
                <input
                  id={id}
                  type="number"
                  min={1}
                  max={PANEL_MAX_POSITIONS}
                  aria-label="Other positions"
                  className="count-input"
                  value={values.positions}
                  onChange={(e) => set({ positions: e.target.value })}
                />
              )}
            </span>
          )}
        </Field>
      )}
      {item.type === 'hdf' && (
        <>
          <div className="field-grid">
            <Field label="Rows">
              {(id) => (
                <input
                  id={id}
                  type="number"
                  min={1}
                  max={HDF_MAX_ROWS}
                  value={values.rows}
                  onChange={(e) => set({ rows: e.target.value })}
                />
              )}
            </Field>
            <Field label="Height (U)">
              {(id) => (
                <input
                  id={id}
                  type="number"
                  min={1}
                  value={values.height}
                  onChange={(e) => set({ height: e.target.value })}
                />
              )}
            </Field>
          </div>
          <p className="hint">
            {Number(values.rows) >= 1 && Number(values.rows) <= HDF_MAX_ROWS
              ? `${values.rows} rows × A–D · ${hdfPositions(Number(values.rows))} positions per side · ${height}U`
              : `Rows must be between 1 and ${HDF_MAX_ROWS}.`}
          </p>
        </>
      )}
      {item.type === 'rack_item' && (
        <>
          {item.itemType === 'other' && (
            <Field label="What it is">
              {(id) => (
                <input
                  id={id}
                  type="text"
                  value={values.itemText}
                  autoComplete="off"
                  maxLength={100}
                  placeholder="e.g. KVM switch"
                  onChange={(e) => set({ itemText: e.target.value })}
                />
              )}
            </Field>
          )}
          <Field label="Height (U)">
            {(id) => (
              <input
                id={id}
                type="number"
                min={1}
                value={values.height}
                onChange={(e) => set({ height: e.target.value })}
              />
            )}
          </Field>
        </>
      )}
      {item.type === 'lancast' && (
        <Field label="Converters" hint={`1–${LANCAST_MAX_CONVERTERS}`}>
          {(id) => (
            <input
              id={id}
              type="number"
              min={1}
              max={LANCAST_MAX_CONVERTERS}
              className="count-input"
              value={values.positions}
              onChange={(e) => set({ positions: e.target.value })}
            />
          )}
        </Field>
      )}
      {halfOffered && (
        <div className="field add-box-half" data-testid="add-box-half">
          <span className="label" id="add-box-half-label">
            Width
          </span>
          <span className="add-box-half-row">
            <button
              type="button"
              className="btn half-toggle"
              aria-pressed={halved}
              aria-label="Half width"
              disabled={fixedHalf || (!halved && !halfChoice(halves).canTurnOn)}
              onClick={() => (halved ? set({ half: false }) : turnHalfOn())}
            >
              <span className="half-ico" aria-hidden>
                <i />
                <i />
              </span>
              Half width
            </button>
            {/* A wholly free unit: Half width is a toggle, and on it shows the side (Left first). */}
            {halved && !halves.left && !halves.right && (
              <span className="seg" role="group" aria-label="Which half">
                {(['left', 'right'] as Side[]).map((side) => (
                  <button
                    key={side}
                    type="button"
                    aria-pressed={values.side === side}
                    onClick={() => set({ side })}
                  >
                    {side === 'left' ? 'Left' : 'Right'}
                  </button>
                ))}
              </span>
            )}
          </span>
          <span className="hint" data-testid="add-box-half-hint">
            <Pieces
              pieces={halfHint({
                halved,
                fixed: fixedHalf,
                other:
                  request.half && top !== undefined
                    ? otherHalfName(
                        snapshot.equipment,
                        rackId,
                        top,
                        request.half,
                      )
                    : undefined,
              })}
            />
          </span>
        </div>
      )}
      {many && (
        <Field
          label="How many"
          hint={
            halved && count > 1
              ? `the two halves of ${unitText({ unit: top ?? 0 })}, left first`
              : count > 1
                ? `stacked down from ${unitText({ unit: top ?? 0 })}`
                : undefined
          }
        >
          {(id) => (
            <span className="add-box-stepper">
              <button
                type="button"
                className="btn"
                aria-label="One fewer"
                disabled={!(count > 1)}
                onClick={() => set({ count: String(count - 1) })}
              >
                −
              </button>
              <input
                id={id}
                type="text"
                inputMode="numeric"
                className="count-input"
                value={values.count}
                onChange={(e) => set({ count: e.target.value })}
              />
              <button
                type="button"
                className="btn"
                aria-label="One more"
                disabled={
                  !(count >= 1 && count < maxHowMany(halved, fixedHalf))
                }
                onClick={() => set({ count: String(count + 1) })}
              >
                +
              </button>
            </span>
          )}
        </Field>
      )}
      {names.length > 0 && (
        <p className="add-box-names" data-testid="add-box-names">
          {names.map((n, i) => (
            <span key={i}>
              {i > 0 && ' · '}
              <Name text={n} />
            </span>
          ))}
        </p>
      )}
      {refusal && (
        <span className="edit-error" role="alert" data-testid="add-box-refusal">
          {refusal}
        </span>
      )}
      <EditError message={action.error === refusal ? '' : action.error} />
      <WhyLine why={roleWhy} />
      <div className="form-actions">
        <button className="btn primary" disabled={!canAdd}>
          {count > 1 && many ? `Add ${count}` : 'Add'}
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <span className="hint">Enter adds · Esc cancels</span>
      </div>
    </form>
  )
  return createPortal(box, document.body)
}
