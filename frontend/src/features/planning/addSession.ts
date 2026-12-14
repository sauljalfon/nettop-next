import { useSyncExternalStore } from 'react'
import type { NewItem } from './boxModel'

/**
 * The library's session-only state (D51): the entry picked by a click (waiting
 * for a free unit), the open box (the item, the rack and the unit it was
 * opened at) and what the last panel and HDF were, so the box starts there.
 * Outside the Workspace like `physicalSession`; nothing is persisted.
 */
export interface BoxRequest {
  /** A new one opens the box again (a drop on the same unit twice). */
  token: number
  item: NewItem
  rackId: string
  /** The highest unit of the first device; absent when dropped on a rack: the first that fits. */
  unit?: number
  /** The half the box was opened from (a click on a free half): Half width starts on and fixed there. */
  half?: 'left' | 'right'
  /** Opened with no entry picked: the box lets the user choose what to add. */
  choose?: boolean
}

interface State {
  picked?: NewItem
  /** Whether the picked entry can be half width (1U, not an HDF): a free unit shows its halves on hover. */
  pickedCanHalf?: boolean
  box?: BoxRequest
  /** Something is being dragged (a library entry or an equipment block), from drag start to drag end or drop. */
  dragging?: Dragging
}

/** What is dragged: whether it can take a half, and the side of a half device (it keeps it on a whole-unit drop). */
export interface Dragging {
  canHalf: boolean
  half?: 'left' | 'right'
}

let state: State = {}
let nextToken = 1
let lastPanel: number | undefined
let lastHdf: { rows: number; height: number } | undefined
const listeners = new Set<() => void>()
const set = (next: State) => {
  state = next
  listeners.forEach((l) => l())
}

export const addSession = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
  get: () => state,
  /** A click on a library entry, or undefined to let the pick go (the caller compares with `sameItem`). */
  pick(item: NewItem | undefined, canHalf?: boolean) {
    set(
      item && canHalf !== undefined
        ? { picked: item, pickedCanHalf: canHalf }
        : { picked: item },
    )
  },
  /** A drag starts: whether what is dragged can take a half. */
  startDrag(dragging: Dragging) {
    set({ ...state, dragging })
  },
  /** The drag ends (a drop, or let go anywhere). */
  endDrag() {
    if (state.dragging) set({ ...state, dragging: undefined })
  },
  openBox(request: Omit<BoxRequest, 'token'>) {
    set({ box: { ...request, token: nextToken++ } })
  },
  /**
   * The box at a unit (or a free half of it) with nothing chosen yet: it starts
   * from the picked entry when there is one, else from a Lancast, and shows a
   * choice of what to add.
   */
  openAt(rackId: string, unit: number, half?: 'left' | 'right') {
    set({
      ...state,
      box: {
        item: state.picked ?? { type: 'lancast' },
        rackId,
        unit,
        ...(half ? { half } : {}),
        ...(state.picked ? {} : { choose: true }),
        token: nextToken++,
      },
    })
  },
  closeBox() {
    if (state.box) set({ ...state, box: undefined })
  },
  /** Nothing picked, no box. */
  clear() {
    if (state.picked || state.box) set({})
  },
  lastPanel: () => lastPanel,
  lastHdf: () => lastHdf,
  rememberPanel(positions: number) {
    lastPanel = positions
  },
  rememberHdf(rows: number, height: number) {
    lastHdf = { rows, height }
  },
}

export const useAddSession = () =>
  useSyncExternalStore(addSession.subscribe, addSession.get)

export const sameItem = (a: NewItem | undefined, b: NewItem): boolean =>
  !!a &&
  a.type === b.type &&
  (a.type !== 'model' || a.modelId === (b as typeof a).modelId) &&
  (a.type !== 'rack_item' || a.itemType === (b as typeof a).itemType)
