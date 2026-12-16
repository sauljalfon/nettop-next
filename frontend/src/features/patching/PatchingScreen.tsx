import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { hasSide } from '../../shared/ports'
import type { Plan, Snapshot } from '../../shared/types'
import type { SnapshotIndex } from '../map/snapshotIndex'
import { endpointTooltip, faceFor } from '../physical/equipmentModel'
import { PATCHING_COLUMNS } from '../physical/faces'
import FaceView, { type JackMark } from '../physical/FaceView'
import { useNumberingOf } from '../physical/hdfNumbering'
import NumberingSwitch from '../physical/NumberingSwitch'
import '../physical/physical.css'
import { EditError } from '../planning/ConfirmShell'
import {
  useLastEdit,
  type EditCommand,
  type PlanEdit,
} from '../planning/editing'
import { MAX_RANGE, rangeCommands, rangePairs, runOf } from '../planning/range'
import { useAsyncAction } from '../planning/useAsyncAction'
import LocationPicker from './LocationPicker'
import FarFind from './FarFind'
import { cableDetails, labelAfter, rangeLabels, usedLabels } from './nextLabel'
import {
  farDefault,
  farSide,
  freeCount,
  jackLabel,
  locationTree,
  nextFree,
  enterConnects,
  pairChips,
  pairMarks,
  pairsWaitingText,
  sideText,
  type FarTarget,
  type PendingPair,
  type Side,
} from './patching'
import MadeHere, { type MadeRow, type PreviewRow } from './MadeHere'
import { useSidewaysMore } from './useSidewaysMore'
import { jackMax } from '../physical/useFaceFit'
import Icon from '../../shared/ui/Icon'
import { patchingSession, type PatchRequest } from './patchingSession'
import '../planning/editing.css'
import './patching.css'
import { useInlineDialog } from '../planning/useInlineDialog'
import Name from '../../shared/ui/Name'

/** A cable made in this screen: Undo removes it by its plan change key. */
interface Made {
  linkId: string
  near: string
  far: string
  label?: string
}

const madeBetween = (plan: Plan, a: string, b: string): Made => {
  const link = plan.links.find(
    (l) =>
      l.kind === 'cable' &&
      ((l.a === a && l.b === b) || (l.a === b && l.b === a)),
  )
  return { linkId: link?.id ?? '', near: a, far: b, label: link?.label }
}

/**
 * The patching screen: the near equipment's faceplate on the left, the far
 * one on the right (chosen as Site › Node › Rack › Equipment). One at a time,
 * a click on a free far jack makes the cable at once and both sides move on to
 * their next free jack (Enter makes the next one). In Range, a count (or Shift
 * and a click on the last near jack) and a click on the far start number the
 * pairs on both faceplates; Connect N sends them as one batch. Every edit goes
 * through the one PlanEdit; the server's refusal shows here in its words.
 */
export default function PatchingScreen({
  snapshot,
  index,
  colors,
  edit,
  request,
  planName,
  onClose,
}: {
  snapshot: Snapshot
  index: SnapshotIndex
  colors: ReadonlyMap<string, string>
  edit: PlanEdit | undefined
  request: PatchRequest
  /** The draft's name, shown in the top bar. */
  planName?: string
  onClose: () => void
}) {
  const live = useLastEdit(edit)
  const action = useAsyncAction()
  const panel = useRef<HTMLDivElement>(null)
  const nearEquipmentId = index.owner.get(request.nearEndpointId) ?? ''
  const nearEquipment = index.equipment.get(nearEquipmentId)
  const tree = useMemo(() => locationTree(snapshot), [snapshot])
  const sides = useSyncExternalStore(
    patchingSession.subscribe,
    patchingSession.sides,
  )
  const numberingOf = useNumberingOf()
  const [made, setMade] = useState<Made[]>([])
  const madeIds = useMemo(
    () => new Set(made.flatMap((m) => [m.near, m.far])),
    [made],
  )
  const taken = useCallback(
    (id: string) => index.cabled.has(id) || madeIds.has(id),
    [index, madeIds],
  )
  const [mode, setMode] = useState(request.mode)
  const [countText, setCountText] = useState(String(request.count))
  const count = /^\d+$/.test(countText.trim()) ? Number(countText.trim()) : 0
  const countOk = count >= 1 && count <= MAX_RANGE
  const firstNear = index.lookup.endpoints.get(request.nearEndpointId)
  const [nearSide, setNearSide] = useState<Side | undefined>(
    firstNear && hasSide(firstNear) ? firstNear.side : undefined,
  )
  const [nearSel, setNearSel] = useState<string | undefined>(() =>
    taken(request.nearEndpointId)
      ? nextFree(snapshot, nearEquipmentId, nearSide, taken)
      : request.nearEndpointId,
  )
  const [far, setFar] = useState<FarTarget | undefined>(() => {
    const target =
      request.far ??
      farDefault(
        snapshot,
        index,
        request.nearEndpointId,
        patchingSession.recent(),
        patchingSession.sides(),
      )
    if (!target) return undefined
    return {
      equipmentId: target.equipmentId,
      side:
        target.side ??
        farSide(index, request.nearEndpointId, target.equipmentId, sides),
    }
  })
  const [farNext, setFarNext] = useState<string | undefined>(() =>
    far ? nextFree(snapshot, far.equipmentId, far.side, taken) : undefined,
  )
  const [farStart, setFarStart] = useState<string>()
  const [skip, setSkip] = useState(false)
  const [asking, setAsking] = useState(false)
  /** The Label field: the next cable's label, empty for none (the owner, 2026-12-16). */
  const [labelText, setLabelText] = useState('')
  const labelInput = useRef<HTMLInputElement>(null)
  /** Bumped when the field is filled with the next label: it takes the focus, its text selected. */
  const [offered, setOffered] = useState(0)
  useEffect(() => {
    if (!offered) return
    labelInput.current?.focus()
    labelInput.current?.select()
  }, [offered])
  /** The two jacks of the Made here row pointed at. */
  const [lit, setLit] = useState<ReadonlySet<string>>()
  // Each column's face scrolls sideways below the readable jack; a fade marks the cut edge.
  const nearBody = useRef<HTMLDivElement>(null)
  const farBody = useRef<HTMLDivElement>(null)
  const nearMore = useSidewaysMore(nearBody, `${nearSide ?? ''}`)
  const farMore = useSidewaysMore(farBody, `${far?.equipmentId}|${far?.side}`)
  // A jack lit from a Made here row may be in the cut part of a face: bring it in.
  useEffect(() => {
    if (!lit) return
    for (const body of [nearBody.current, farBody.current])
      body
        ?.querySelector<HTMLElement>("[data-lit='true']")
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [lit])
  const farEquipment = far ? index.equipment.get(far.equipmentId) : undefined
  // The far end is one button in the To head; the picker is a popover under it,
  // open from the start only when there is no far end yet.
  const [pickerOpen, setPickerOpen] = useState(!far)
  const farButton = useRef<HTMLButtonElement>(null)
  const farPopover = useRef<HTMLDivElement>(null)
  const farFind = useRef<HTMLInputElement>(null)
  // Opened from the button, the picker starts in its find box.
  useEffect(() => {
    if (pickerOpen && document.activeElement === farButton.current)
      farFind.current?.focus()
  }, [pickerOpen])
  const closePicker = () => {
    setPickerOpen(false)
    queueMicrotask(() => farButton.current?.focus())
  }
  useEffect(() => {
    if (!pickerOpen) return
    const away = (event: MouseEvent) => {
      const target = event.target as Node
      if (
        farPopover.current?.contains(target) ||
        farButton.current?.contains(target)
      )
        return
      setPickerOpen(false)
      queueMicrotask(() => {
        const a = document.activeElement
        if (!a || a === document.body) farButton.current?.focus()
      })
    }
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [pickerOpen])

  const chooseFar = (equipmentId: string, side?: Side) => {
    const next: FarTarget = {
      equipmentId,
      side:
        index.equipment.get(equipmentId)?.kind === 'switch'
          ? undefined
          : (side ??
            farSide(
              index,
              nearSel ?? request.nearEndpointId,
              equipmentId,
              sides,
            )),
    }
    setFar(next)
    setFarStart(undefined)
    setSkip(false)
    setFarNext(nextFree(snapshot, next.equipmentId, next.side, taken))
    action.clear()
  }

  const pairs = useMemo(
    () =>
      mode === 'range' && nearSel && farStart && countOk
        ? rangePairs(snapshot, index, nearSel, farStart, count)
        : [],
    [mode, nearSel, farStart, countOk, snapshot, index, count],
  )
  const marks = useMemo(() => pairMarks(pairs), [pairs])
  const blocked = pairs.filter((p) => p.problem).length
  const makeable = pairs.length - blocked

  const remember = () => far && patchingSession.remember(far)

  /** Labels in Installed and the draft (the refreshed topology may lag: the saved plan's and this screen's too). */
  const usedNow = (saved: Plan, more: (string | undefined)[] = []) =>
    usedLabels(
      [...snapshot.links, ...saved.links].filter((l) => l.kind === 'cable'),
      [...made.map((m) => m.label), ...more],
    )
  /** After a make: the field offers the next label, selected, or empties and the focus stays in the screen. */
  const offerAfter = (next: string) => {
    setLabelText(next)
    if (next) setOffered((n) => n + 1)
    // The clicked jack is now disabled: keep focus in the screen so Enter makes the next one.
    else panel.current?.focus()
  }

  const connectOne = async (a: string, b: string) => {
    if (!live || !far || action.pending) return
    const details = cableDetails(labelText)
    const saved = await action.run(() =>
      live({
        type: 'add_cable',
        cable: details ? { a, b, details } : { a, b },
      }),
    )
    if (!saved) return
    const entry = madeBetween(saved, a, b)
    setMade((m) => [...m, entry])
    remember()
    // The refreshed topology may not be here yet: count these two as taken.
    const after = (id: string) => taken(id) || id === a || id === b
    setNearSel(nextFree(snapshot, nearEquipmentId, nearSide, after, a))
    setFarNext(nextFree(snapshot, far.equipmentId, far.side, after, b))
    offerAfter(
      details ? labelAfter(details.label, usedNow(saved, [details.label])) : '',
    )
  }

  const connectRange = async (): Promise<boolean> => {
    if (!live || action.pending) return false
    const ok = pairs.filter((p) => !p.problem && p.near && p.far)
    const before = usedLabels(
      snapshot.links.filter((l) => l.kind === 'cable'),
      made.map((m) => m.label),
    )
    const labels = rangeLabels(labelText, ok.length, before)
    const saved = await action.run(() =>
      live({
        type: 'batch',
        batch: { commands: rangeCommands(pairs, labels) },
      }),
    )
    if (!saved) return false
    const lastLabel = labels.filter(Boolean).at(-1)
    offerAfter(lastLabel ? labelAfter(lastLabel, usedNow(saved, labels)) : '')
    const entries = ok.map((p) => madeBetween(saved, p.near!.id, p.far!.id))
    setMade((m) => [...m, ...entries])
    remember()
    const used = new Set(entries.flatMap((e) => [e.near, e.far]))
    const after = (id: string) => taken(id) || used.has(id)
    const last = entries.at(-1)
    if (last)
      setNearSel(
        nextFree(snapshot, nearEquipmentId, nearSide, after, last.near),
      )
    setFarStart(undefined)
    setSkip(false)
    return true
  }

  /**
   * After an Undo the focus stays in the screen, so Enter and Escape keep working:
   * where it was if that is still there, else the next row's Undo, else the screen.
   */
  const refocus = (row: number) =>
    window.setTimeout(() => {
      const root = panel.current
      if (!root) return
      const a = document.activeElement as HTMLButtonElement | null
      if (a && a !== document.body && root.contains(a) && !a.disabled) return
      const undos = root.querySelectorAll<HTMLElement>(
        '[data-undo]:not(:disabled)',
      )
      ;(undos[Math.min(row, undos.length - 1)] ?? root).focus()
    })
  /** Undo one cable made here (Undo last: the newest); the newest also gives its jacks back as the next pair. */
  const undo = async (entry: Made | undefined) => {
    if (!live || !entry?.linkId || action.pending) return
    const command = {
      type: 'remove_change',
      change: { key: `add_cable:${entry.linkId}` },
    } as EditCommand
    if (!(await action.run(() => live(command)))) return
    const newest = made.at(-1)?.linkId === entry.linkId
    // Its row in Made here, newest first: the focus goes on to the row that takes its place.
    const row =
      made.length - 1 - made.findIndex((x) => x.linkId === entry.linkId)
    setMade((m) => m.filter((x) => x.linkId !== entry.linkId))
    setLit(undefined)
    refocus(row)
    if (!newest) return
    const nearEndpoint = index.lookup.endpoints.get(entry.near)
    if (nearEndpoint && hasSide(nearEndpoint)) setNearSide(nearEndpoint.side)
    setNearSel(entry.near)
    if (index.owner.get(entry.far) === far?.equipmentId) setFarNext(entry.far)
  }

  // Focus: into the screen when it opens, back to the button that opened it.
  useEffect(() => {
    const el = panel.current
    el?.focus()
    const back = request.returnTo
    return () => {
      if (!back) return
      queueMicrotask(() => {
        // StrictMode's rehearsal unmount leaves the screen in place: nothing closed.
        if (el?.isConnected) return
        document.querySelector<HTMLElement>(back)?.focus()
      })
    }
  }, [request.returnTo])

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented) return
    if (event.key === 'Escape') {
      event.preventDefault()
      leave()
      return
    }
    if (event.key !== 'Enter') return
    // Enter does what Connect does, in either mode, while Connect is on (D43).
    const does = enterConnects({
      mode,
      tag: (event.target as HTMLElement).tagName,
      connectOn: !connectDisabled,
    })
    if (!does) return
    event.preventDefault()
    connect()
  }
  /** What Connect does: the pair shown in One at a time, the previewed pairs in Range. */
  const connect = () => {
    if (mode === 'one') {
      if (nearSel && farNext) void connectOne(nearSel, farNext)
    } else void connectRange()
  }

  if (!nearEquipment) return null
  /** A jack as patching names it ("Port 14", "1A/5 front"); its equipment is said elsewhere. */
  const labelOf = (id: string) => {
    const p = index.lookup.endpoints.get(id)
    return p ? jackLabel(index, p, numberingOf(p.equipmentId)) : id
  }
  const nearFace = faceFor(index, nearEquipment, nearSide, {
    selectedEndpointId: nearSel,
  })
  const farFace = farEquipment
    ? faceFor(index, farEquipment, far?.side, {})
    : undefined

  const nearMark = (id: string): JackMark | undefined => {
    const pair = marks.near.get(id)
    if (pair)
      return {
        tone: pair.problem ? 'blocked' : 'preview',
        badge: pair.n,
        note: pair.problem ?? `pair ${pair.n}`,
      }
    if (madeIds.has(id))
      return { tone: 'made', disabled: true, note: 'made here' }
    if (taken(id)) return { disabled: true }
    return undefined
  }
  const farMark = (id: string): JackMark | undefined => {
    const pair = marks.far.get(id)
    if (pair)
      return {
        // Each To of a Range is a next To (amber, dashed); a From is the ink key.
        tone: pair.problem ? 'blocked' : 'next',
        badge: pair.n,
        note: pair.problem ?? `pair ${pair.n}`,
        disabled: taken(id),
      }
    if (madeIds.has(id))
      return { tone: 'made', disabled: true, note: 'made here' }
    if (taken(id)) return { disabled: true }
    if (mode === 'one' && id === farNext) return { tone: 'next', note: 'next' }
    return undefined
  }

  const pickNear = (id: string, shift: boolean) => {
    if (taken(id)) return
    action.clear()
    if (mode === 'range' && shift && nearSel) {
      // Shift-click: the count runs from the selected jack to this one.
      const run = runOf(snapshot, nearEquipmentId, nearSide)
      const from = run.findIndex((e) => e.id === nearSel)
      const to = run.findIndex((e) => e.id === id)
      if (from >= 0 && to >= from) {
        setCountText(String(to - from + 1))
        return
      }
    }
    setNearSel(id)
  }
  const pickFar = (id: string) => {
    if (taken(id)) return
    action.clear()
    if (mode === 'one') {
      if (!nearSel) {
        action.fail('Choose a free jack on the left first.')
        return
      }
      setFarNext(id)
      void connectOne(nearSel, id)
    } else {
      setFarStart(id)
      setSkip(false)
      // The far start set: the focus leaves the jack, so Enter connects the range.
      panel.current?.focus()
    }
  }

  const sideSwitch = (
    face: { kind: string },
    equipmentId: string,
    side: Side | undefined,
    onSide: (s: Side) => void,
  ) =>
    face.kind !== 'switch' && (
      <div className="seg side-switch" role="group" aria-label="Side">
        {(['front', 'rear'] as const).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={side === s}
            onClick={() => onSide(s)}
          >
            {sideText(index, equipmentId, s)}
          </button>
        ))}
      </div>
    )

  const connectDisabled =
    mode === 'one'
      ? action.pending || !live || !nearSel || !farNext
      : !live || action.pending || makeable === 0 || (blocked > 0 && !skip)
  /** Pairs previewed and ready: Done asks before they are lost. */
  const waiting = mode === 'range' && !connectDisabled
  /** Escape, × and Done: pairs waiting ask first, nothing waiting closes at once. */
  const leave = () => (waiting ? setAsking(true) : onClose())
  const connectLabel =
    mode === 'one' || pairs.length === 0 ? 'Connect' : `Connect ${makeable}`
  const nearName = nearEquipment.name
  const farName = farEquipment?.name ?? ''
  const pending: PendingPair | undefined =
    mode === 'one'
      ? nearSel && farNext && farEquipment
        ? {
            fromName: nearName,
            toName: farName,
            from: [labelOf(nearSel)],
            to: [labelOf(farNext)],
          }
        : undefined
      : pairs.length > 0
        ? {
            fromName: nearName,
            toName: farName,
            from: pairs.flatMap((p) => (p.near ? [labelOf(p.near.id)] : [])),
            to: pairs.flatMap((p) => (p.far ? [labelOf(p.far.id)] : [])),
          }
        : undefined
  const chips = pairChips(mode, pending)
  /** With nothing pending in One at a time, why: no free jack left on a side. */
  const noFree =
    mode === 'one' && !nearSel
      ? { pieces: ['No free jack left on this side of ', nearName, ''] }
      : mode === 'one' && !farNext && farEquipment
        ? {
            pieces: [
              'No free jack left on ',
              farName,
              `${far?.side ? ` · ${far.side}` : ''}: choose other equipment`,
            ],
          }
        : undefined
  const noneText = noFree ? (
    <>
      {noFree.pieces[0]}
      <Name text={noFree.pieces[1]} />
      {noFree.pieces[2]}
    </>
  ) : chips.kind === 'none' ? (
    chips.text
  ) : null
  const noneTitle = noFree
    ? noFree.pieces.join('')
    : chips.kind === 'none'
      ? chips.text
      : undefined
  /** Range's hint (only the missing step) or a count out of range; a refusal is shown apart. */
  const hint =
    mode !== 'range'
      ? undefined
      : !countOk
        ? `Count must be between 1 and ${MAX_RANGE}.`
        : !farStart
          ? 'Then click the first position on the right. Shift-click sets the count.'
          : undefined
  const skipText = `Skip the ${blocked} pair${blocked === 1 ? '' : 's'} that can’t be made`
  const madeRows: MadeRow[] = made.map((m) => ({
    key: m.linkId || `${m.near}-${m.far}`,
    from: labelOf(m.near),
    to: labelOf(m.far),
    label: m.label,
    ends: [m.near, m.far],
  }))
  const previewRows: PreviewRow[] = pairs.map((p) => ({
    key: `pair-${p.n}`,
    n: p.n,
    from: p.near ? labelOf(p.near.id) : '—',
    to: p.far ? labelOf(p.far.id) : '—',
    ends: [p.near?.id, p.far?.id].filter((id): id is string => !!id),
    problem: p.problemPieces,
  }))
  /** Where an equipment stands: only its rack on screen, the whole place in the tooltip. */
  const rackLine = (equipmentId: string) => {
    const parts = (index.locationParts.get(equipmentId) ?? []).filter(Boolean)
    const rack = parts.at(-1)
    return (
      rack && (
        <span className="rk" title={parts.join(' › ')}>
          <bdi dir="auto" className="name-cut">
            {rack}
          </bdi>
        </span>
      )
    )
  }
  return createPortal(
    <div
      ref={panel}
      className="patching"
      role="dialog"
      aria-modal="true"
      aria-label="Patching"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-testid="patching"
    >
      <header className={`patching-head${planName ? ' in-plan' : ''}`}>
        <h2>Patching</h2>
        {planName && (
          <span className="patching-sub">
            in plan <Name text={planName} className="name-cut" />
          </span>
        )}
        <NumberingSwitch
          equipmentIds={[nearEquipmentId, far?.equipmentId ?? '']}
        />
        <button
          type="button"
          className="btn quiet icon patching-close"
          aria-label="Close patching"
          title="Close"
          onClick={leave}
        >
          <Icon name="close" />
        </button>
      </header>

      <div className="patching-bar">
        <div className="seg patching-mode" role="group" aria-label="Mode">
          {(
            [
              ['one', 'One at a time'],
              ['range', 'Range'],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => {
                setMode(m)
                setFarStart(undefined)
                setSkip(false)
                action.clear()
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {mode === 'range' && (
          <label className="patching-count">
            Count
            <input
              type="text"
              inputMode="numeric"
              aria-label="Count"
              value={countText}
              onChange={(e) => {
                setCountText(e.target.value)
                action.clear()
              }}
            />
          </label>
        )}
        {mode === 'range' && blocked > 0 && (
          <label className="patching-skip" title={skipText}>
            <input
              type="checkbox"
              checked={skip}
              onChange={(e) => setSkip(e.target.checked)}
              aria-label={skipText}
            />
            Skip {blocked} blocked
          </label>
        )}
        <label
          className="patching-label"
          title={
            mode === 'range'
              ? 'The first cable’s label; the others count up from it. Leave empty for none.'
              : 'The next cable’s label. After a label that ends in a number, the next one is offered. Leave empty for none.'
          }
        >
          Label
          <input
            ref={labelInput}
            type="text"
            aria-label="Label"
            value={labelText}
            onChange={(e) => setLabelText(e.target.value)}
            onKeyDown={(e) => {
              // The field's own Enter makes the cable, so a label typed over the offer goes straight on.
              if (e.key !== 'Enter' || connectDisabled) return
              e.preventDefault()
              connect()
            }}
          />
        </label>
        <div
          className="patching-pair"
          data-testid="patching-next"
          title="After each cable both sides move to their next free jack. Enter makes the next one."
        >
          {chips.kind === 'pair' && !noneText ? (
            <>
              <span
                className="patching-chip"
                title={`${chips.from.name} ${chips.from.port}`}
              >
                <Name text={chips.from.name} className="name-cut" />
                <span className="port"> {chips.from.port}</span>
              </span>
              <i className="patching-wire" aria-hidden="true" />
              <span
                className="patching-chip to"
                title={`${chips.to.name} ${chips.to.port}`}
              >
                <Name text={chips.to.name} className="name-cut" />
                <span className="port"> {chips.to.port}</span>
              </span>
            </>
          ) : (
            <span
              className={`patching-chip none${noFree ? ' state' : ''}`}
              title={noneTitle}
            >
              <span className="none-text">{noneText}</span>
            </span>
          )}
        </div>
        <button
          type="button"
          className="btn primary"
          disabled={connectDisabled}
          onClick={connect}
        >
          {connectLabel}
          <kbd aria-hidden="true">⏎</kbd>
        </button>
        {action.error ? (
          <div className="patching-status error" title={action.error}>
            <EditError message={action.error} />
          </div>
        ) : (
          <div className="patching-status" aria-live="polite">
            {hint && (
              <span className="status-text" title={hint}>
                {hint}
              </span>
            )}
          </div>
        )}
        <button
          type="button"
          className="btn"
          disabled={!made.at(-1)?.linkId || action.pending || !live}
          onClick={() => void undo(made.at(-1))}
        >
          <Icon name="undo" />
          Undo last
        </button>
        <button
          type="button"
          className="btn"
          data-opener="patching-done"
          onClick={leave}
        >
          Done
        </button>
        {asking && waiting && (
          <DoneConfirm
            waiting={makeable}
            pending={action.pending}
            onStay={() => setAsking(false)}
            onClose={onClose}
            onConnect={async () => {
              if (await connectRange()) onClose()
              else setAsking(false)
            }}
          />
        )}
      </div>

      <div className="patching-main">
        <section className="patching-pane" aria-label="From">
          <div className="patching-col-head">
            <div className="who">
              <span className="k">From</span>
              <Name text={nearName} className="name-cut n" />
              {rackLine(nearEquipment.id)}
            </div>
            <span className="free">
              {freeCount(index, nearEquipmentId)} free
            </span>
            {sideSwitch(nearFace, nearEquipmentId, nearSide, (s) => {
              setNearSide(s)
              setNearSel(nextFree(snapshot, nearEquipmentId, s, taken))
              setFarStart(undefined)
            })}
          </div>
          <div
            ref={nearBody}
            className="patching-body"
            data-more={nearMore || undefined}
          >
            <FaceView
              equipment={nearEquipment}
              face={nearFace}
              side={nearSide}
              meta=""
              networks={snapshot.networks}
              colors={colors}
              tooltip={(cell, ordinal) =>
                endpointTooltip(index, nearEquipment, cell, ordinal, nearSide)
              }
              onSelect={(id, event) => pickNear(id, !!event?.shiftKey)}
              onSide={() => undefined}
              decorate={nearMark}
              lit={lit}
              legend={false}
              bare
              columns={PATCHING_COLUMNS}
              fit={{
                maxJack: jackMax(nearFace.kind === 'hdf'),
                sideways: true,
              }}
              plateLabel="From"
            />
          </div>
        </section>
        <section
          className="patching-pane"
          aria-label="To"
          onKeyDown={(event) => {
            // Escape closes the open picker first; the page stays open.
            if (event.key === 'Escape' && pickerOpen) {
              event.preventDefault()
              closePicker()
            }
          }}
        >
          <div className="patching-col-head">
            <div className="who">
              <span className="k">To</span>
              {farEquipment ? (
                <Name text={farName} className="name-cut n" />
              ) : (
                <span className="n none">Choose the far end</span>
              )}
              {farEquipment && rackLine(farEquipment.id)}
            </div>
            <button
              ref={farButton}
              type="button"
              className="btn sm patching-far"
              aria-label="Change far end"
              aria-expanded={pickerOpen}
              title="Choose the far end"
              onClick={() => (pickerOpen ? closePicker() : setPickerOpen(true))}
            >
              {farEquipment
                ? `${freeCount(index, farEquipment.id)} free`
                : 'Choose'}
            </button>
            {farFace &&
              farEquipment &&
              sideSwitch(farFace, farEquipment.id, far?.side, (s) =>
                chooseFar(farEquipment.id, s),
              )}
            {pickerOpen && (
              <div className="patching-far-popover" ref={farPopover}>
                <FarFind
                  tree={tree}
                  exclude={nearEquipmentId}
                  freeOf={(id) => freeCount(index, id)}
                  inputRef={farFind}
                  onChoose={(id) => {
                    chooseFar(id)
                    closePicker()
                  }}
                >
                  <LocationPicker
                    tree={tree}
                    equipmentId={far?.equipmentId}
                    exclude={nearEquipmentId}
                    freeOf={(id) => freeCount(index, id)}
                    onChange={(id) => chooseFar(id)}
                    onPicked={closePicker}
                  />
                </FarFind>
              </div>
            )}
          </div>
          <div
            ref={farBody}
            className="patching-body"
            data-more={farMore || undefined}
          >
            {farEquipment && farFace ? (
              <FaceView
                equipment={farEquipment}
                face={farFace}
                side={far?.side}
                meta=""
                networks={snapshot.networks}
                colors={colors}
                tooltip={(cell, ordinal) =>
                  endpointTooltip(index, farEquipment, cell, ordinal, far?.side)
                }
                onSelect={(id) => pickFar(id)}
                onSide={() => undefined}
                decorate={farMark}
                lit={lit}
                legend={false}
                bare
                columns={PATCHING_COLUMNS}
                fit={{
                  maxJack: jackMax(farFace.kind === 'hdf'),
                  sideways: true,
                }}
                plateLabel="To"
              />
            ) : (
              <p className="quiet">Choose the far equipment above.</p>
            )}
          </div>
        </section>
      </div>

      <MadeHere
        made={madeRows}
        previews={mode === 'range' ? previewRows : []}
        range={mode === 'range'}
        canUndo={!action.pending && !!live}
        onUndo={(key) =>
          void undo(
            made.find((m) => (m.linkId || `${m.near}-${m.far}`) === key),
          )
        }
        onPoint={(ends) => setLit(ends ? new Set(ends) : undefined)}
      />
    </div>,
    document.body,
  )
}

/** Done with pairs still only a preview: asks before they are lost. */
function DoneConfirm({
  waiting,
  pending,
  onStay,
  onClose,
  onConnect,
}: {
  waiting: number
  pending: boolean
  onStay: () => void
  onClose: () => void
  onConnect: () => void
}) {
  const dialog = useInlineDialog<HTMLDivElement>(onStay, 'patching-done')
  return (
    <div
      {...dialog}
      className="inline-confirm patching-done-confirm"
      role="dialog"
      aria-label="Pairs not connected"
    >
      <p>{pairsWaitingText(waiting)}</p>
      <p>
        The numbered pairs are a preview. Nothing is saved until you connect
        them.
      </p>
      <div className="patching-done-buttons">
        <button type="button" className="btn" onClick={onStay}>
          Cancel
        </button>
        <button type="button" className="btn" onClick={onClose}>
          Close without connecting
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={pending}
          onClick={onConnect}
        >
          Connect {waiting} and close
        </button>
      </div>
    </div>
  )
}
