import { useQueryClient } from '@tanstack/react-query'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { nodeRackLayoutKey, useSaveNodeRackLayout } from '../../shared/api'
import type { TextPiece } from '../../shared/textPieces'
import type { NodeRackLayout, RackPlace } from '../../shared/types'
import { statusLog } from '../frame/statusLog'
import { measure, playFlip, type Spots } from './arrangeMotion'
import {
  WORDS,
  canDropAt,
  draftWhy,
  dragPreview,
  drawnRows,
  dropOutcome,
  fitGrid,
  keyOutcome,
  placesToSave,
} from './arrangeModel'
import { arrangeSession } from './arrangeSession'
import {
  movedCount,
  type Grid,
  type GridDirection,
  type GridPlace,
  type GridRack,
} from './rackGrid'

/** The rack being dragged: where the pointer holds it and where it would land. */
export interface ArrangeDrag {
  rackId: string
  /** The pointer's offset inside the card, and the card's size. */
  dx: number
  dy: number
  width: number
  height: number
  /** Where the ghost starts (the card's place on the screen). */
  left: number
  top: number
  target?: GridPlace
}

const KEYS: Record<string, GridDirection> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}
/** A press becomes a drag after the pointer moves this far. */
const DRAG_PX = 5

/**
 * The place under the pointer, from the place boxes themselves (they never
 * move), so a card sliding away under the pointer never decides the target.
 */
const placeAt = (x: number, y: number): GridPlace | undefined => {
  const el = document
    .elementsFromPoint(x, y)
    .find((e): e is HTMLElement => e.matches('[data-place]'))
  const [row, col] = (el?.dataset.place ?? '').split(',').map(Number)
  return row && col ? { row, col } : undefined
}
/** A modal dialog (Find, the shortcuts, the discard question) is open: it takes Esc. */
const overlayOpen = () =>
  !!document.querySelector('[role="dialog"][aria-modal="true"], dialog[open]')
const sameSpot = (a?: GridPlace, b?: GridPlace) =>
  a?.row === b?.row && a?.col === b?.col

/**
 * The node screen's arrange mode (C2, the approved demo): enter, move by
 * pointer or arrow keys with a live preview, Done (one PUT), Cancel and Esc,
 * and the question before a leave drops unsaved moves. The state is
 * `arrangeSession`'s, so the frame dims and guards with it; this hook adds the
 * drag, the motion (FLIP), the focus and the polite announcements.
 */
export function useArrange({
  nodeId,
  shown: onNode,
  grid,
  racks,
  saved,
  planName,
}: {
  nodeId: string
  /** The node level is on screen: arranging ends when it goes. */
  shown: boolean
  /** The node's grid as saved (and filled by name). */
  grid: Grid
  racks: GridRack[]
  /** The node's saved places: Done keeps those of installed racks a plan hides. */
  saved: readonly RackPlace[]
  planName?: string
}) {
  const state = useSyncExternalStore(
    arrangeSession.subscribe,
    arrangeSession.get,
  )
  const mine = state.arranging?.nodeId === nodeId ? state.arranging : undefined
  const working = useMemo(
    () => (mine ? fitGrid(mine.grid, racks) : undefined),
    [mine, racks],
  )
  const entry = useMemo(
    () => (mine ? fitGrid(mine.entry, racks) : undefined),
    [mine, racks],
  )
  const names = useMemo(
    () => new Map(racks.map((r) => [r.rackId, r.name])),
    [racks],
  )
  const nameOf = useCallback((id: string) => names.get(id) ?? id, [names])
  const draft = useCallback(
    (id: string) => racks.some((r) => r.rackId === id && r.draftOnly),
    [racks],
  )

  const room = useRef<HTMLDivElement>(null)
  const ghost = useRef<HTMLElement>(null)
  const [drag, setDrag] = useState<ArrangeDrag>()
  const [error, setError] = useState('')
  const save = useSaveNodeRackLayout(nodeId)
  const client = useQueryClient()

  // The polite live region: emptied, then filled, so the same words are heard again.
  const [live, setLive] = useState<readonly TextPiece[]>()
  const liveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const announce = useCallback((pieces?: readonly TextPiece[]) => {
    if (!pieces) return
    setLive(undefined)
    clearTimeout(liveTimer.current)
    liveTimer.current = setTimeout(() => setLive(pieces), 30)
  }, [])
  useEffect(() => () => clearTimeout(liveTimer.current), [])

  // FLIP: places taken before a change, played after the commit; focus likewise.
  const flip = useRef<Spots>(undefined)
  const focusBar = useRef<string>(undefined)
  const focusEntry = useRef(false)
  const capture = () => {
    if (room.current) flip.current = measure(room.current)
  }
  useLayoutEffect(() => {
    const el = room.current
    if (focusBar.current && el) {
      const bar = el.querySelector<HTMLElement>(
        `[data-bar="${CSS.escape(focusBar.current)}"]`,
      )
      bar?.focus({ preventScroll: true })
      bar
        ?.closest('[data-place]')
        ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
      focusBar.current = undefined
    }
    if (focusEntry.current) {
      document.querySelector<HTMLElement>('[data-arrange-entry]')?.focus()
      focusEntry.current = false
    }
    if (flip.current && el) playFlip(el, flip.current)
    flip.current = undefined
  })

  // Arranging ends, unsaved, when the node screen goes (a node, a level, a remount).
  useEffect(() => {
    if (!onNode) return
    return () => {
      if (arrangeSession.get().arranging?.nodeId === nodeId)
        arrangeSession.stop()
    }
  }, [nodeId, onNode])
  useEffect(() => {
    const other = arrangeSession.get().arranging
    if (other && (!onNode || other.nodeId !== nodeId)) arrangeSession.stop()
  }, [nodeId, onNode])

  const enter = () => {
    setError('')
    arrangeSession.start(nodeId, grid)
    const first = [...grid.places]
      .filter(([id]) => !grid.draftOnly.has(id))
      .sort(([, a], [, b]) => a.row - b.row || a.col - b.col)[0]
    focusBar.current = first?.[0]
    announce([{ text: WORDS.entered }])
  }
  const cancel = () => {
    if (save.isPending) return
    if (arrangeSession.moved() > 0) capture()
    putDrag(undefined)
    setError('')
    arrangeSession.stop()
    focusEntry.current = true
    announce([{ text: WORDS.cancelled }])
  }
  const done = async () => {
    if (!working || !entry || save.isPending) return
    if (movedCount(entry, working) === 0) {
      arrangeSession.stop()
      focusEntry.current = true
      announce([{ text: WORDS.nothingToSave }])
      return
    }
    setError('')
    const places = placesToSave(working, racks, saved)
    try {
      await save.mutateAsync(places)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      return
    }
    // The saved places are the ones shown: no flash of the old arrangement.
    client.setQueryData<NodeRackLayout>(nodeRackLayoutKey(nodeId), {
      nodeId,
      places,
    })
    arrangeSession.stop()
    focusEntry.current = true
    statusLog.push([{ text: WORDS.saved }], 'ok')
    announce([{ text: WORDS.savedAnnounce }])
  }

  // The pointer: a press on a name bar, a drag once it moves, a drop on release.
  // The drag lives in a ref (read by the window listeners at once) and in state (drawn).
  const press = useRef<{
    rackId: string
    pointerId: number
    x: number
    y: number
    el: Element
  }>(undefined)
  const dragRef = useRef<ArrangeDrag>(undefined)
  const pointerRef = useRef<number>(undefined)
  const putDrag = (d: ArrangeDrag | undefined) => {
    dragRef.current = d
    setDrag(d)
  }
  const latest = useRef({
    working,
    draft,
    nameOf,
    saving: false,
    putDrag,
  })
  latest.current = {
    working,
    draft,
    nameOf,
    saving: save.isPending,
    putDrag,
  }
  const drop = useCallback(
    (commit: boolean) => {
      const d = dragRef.current
      const { working: w, nameOf: name } = latest.current
      if (!d || !w) return
      const el = room.current
      if (el) {
        const first = measure(el)
        const g = ghost.current?.getBoundingClientRect()
        const o = el.getBoundingClientRect()
        // The rack settles from under the pointer into its place.
        if (g)
          first.set(d.rackId, { left: g.left - o.left, top: g.top - o.top })
        flip.current = first
      }
      pointerRef.current = undefined
      latest.current.putDrag(undefined)
      focusBar.current = d.rackId
      if (commit && d.target) {
        const outcome = dropOutcome(w, d.rackId, d.target, name)
        arrangeSession.move(outcome.grid)
        announce(outcome.message)
      }
    },
    [announce],
  )
  const arranging = !!mine
  useEffect(() => {
    if (!arranging) return
    const onMove = (e: globalThis.PointerEvent) => {
      const d = dragRef.current
      const w = latest.current.working
      if (d && w) {
        if (e.pointerId !== pointerRef.current) return
        // The release was swallowed (a context menu, another window): the drag ends where it began.
        if (e.buttons === 0) {
          drop(false)
          return
        }
        const g = ghost.current
        if (g) {
          g.style.left = `${e.clientX - d.dx}px`
          g.style.top = `${e.clientY - d.dy}px`
        }
        let target = placeAt(e.clientX, e.clientY)
        if (target && !canDropAt(w, d.rackId, target)) target = undefined
        if (sameSpot(target, d.target)) return
        if (room.current) flip.current = measure(room.current)
        latest.current.putDrag({
          ...d,
          target,
          left: e.clientX - d.dx,
          top: e.clientY - d.dy,
        })
        return
      }
      const p = press.current
      if (!p || e.pointerId !== p.pointerId) return
      if (e.buttons === 0) {
        press.current = undefined
        return
      }
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_PX) return
      press.current = undefined
      if (latest.current.draft(p.rackId)) {
        announce(draftWhy(latest.current.nameOf(p.rackId), planName))
        return
      }
      const card = p.el.closest('[data-flip]')?.getBoundingClientRect()
      if (!card) return
      pointerRef.current = p.pointerId
      latest.current.putDrag({
        rackId: p.rackId,
        dx: p.x - card.left,
        dy: p.y - card.top,
        width: card.width,
        height: card.height,
        left: e.clientX - (p.x - card.left),
        top: e.clientY - (p.y - card.top),
      })
    }
    const onUp = (e: globalThis.PointerEvent) => {
      if (press.current?.pointerId === e.pointerId) press.current = undefined
      if (dragRef.current && e.pointerId === pointerRef.current) drop(true)
    }
    const onCancel = (e: globalThis.PointerEvent) => {
      if (press.current?.pointerId === e.pointerId) press.current = undefined
      if (dragRef.current && e.pointerId === pointerRef.current) drop(false)
    }
    const onBlur = () => {
      press.current = undefined
      if (dragRef.current) drop(false)
    }
    // Esc: a drag in progress ends where it started; otherwise Esc is Cancel,
    // unless an overlay is open (it takes its own Esc) or the save is on its way.
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      if (overlayOpen()) return
      const t = e.target as Element | null
      if (t?.closest?.('.status-line')) return
      e.preventDefault()
      e.stopPropagation()
      if (dragRef.current) drop(false)
      else if (!latest.current.saving) cancelRef.current()
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('blur', onBlur)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [arranging, drop, announce, planName])
  const cancelRef = useRef(cancel)
  cancelRef.current = cancel

  const onBarPointerDown = (rackId: string, e: PointerEvent<HTMLElement>) => {
    if (!mine || e.button !== 0 || dragRef.current || state.leaving) return
    press.current = {
      rackId,
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      el: e.currentTarget,
    }
  }
  const onBarKeyDown = (rackId: string, e: KeyboardEvent<HTMLElement>) => {
    const dir = KEYS[e.key]
    if (!working || dragRef.current || !dir || state.leaving) return
    e.preventDefault()
    if (draft(rackId)) {
      announce(draftWhy(nameOf(rackId), planName))
      return
    }
    const outcome = keyOutcome(working, rackId, dir, nameOf)
    if (outcome.grid !== working) {
      capture()
      arrangeSession.move(outcome.grid)
      focusBar.current = rackId
    }
    announce(outcome.message)
  }
  /** While arranging a click never opens a rack; a draft-only one says why. */
  const onBarClick = (rackId: string) => {
    if (draft(rackId)) announce(draftWhy(nameOf(rackId), planName))
  }

  const preview =
    working && drag ? dragPreview(working, drag.rackId, drag.target) : undefined
  const shown = preview?.shown ?? working ?? grid
  return {
    arranging,
    /** How many racks moved since arrange mode was entered. */
    moved: working && entry ? movedCount(entry, working) : 0,
    /** The grid drawn: saved, the working copy, or the drag's preview. */
    shown,
    rows: drawnRows(working ?? grid, shown, arranging),
    /** Rows from this number on are the empty row at the bottom (New row). */
    newRowFrom: (working ?? grid).rows + 1,
    drag,
    refusedAt: preview?.refusedBy ? drag?.target : undefined,
    refusedBy: preview?.refusedBy,
    room,
    ghost,
    live,
    error,
    saving: save.isPending,
    leaving: !!state.leaving && arranging,
    enter,
    cancel,
    done: () => void done(),
    /** Go, or ask first when it would drop unsaved moves. */
    leave: (go: () => void) => arrangeSession.leave(go),
    keep: () => arrangeSession.keep(),
    discard: () => arrangeSession.discard(),
    onBarPointerDown,
    onBarKeyDown,
    onBarClick,
  }
}

export type Arrange = ReturnType<typeof useArrange>
