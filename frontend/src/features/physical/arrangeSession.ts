import { useSyncExternalStore } from 'react'
import { movedCount, type Grid } from './rackGrid'

/**
 * Arrange mode (C2) outside React, like `physicalSession`: the node screen runs
 * it, and the frame reads it to dim and make inert everything else, and to ask
 * before a change of view, plan or place drops unsaved moves. Nothing here is
 * saved: Done saves through the API, then `stop`s.
 */
export interface Arranging {
  nodeId: string
  /** The grid when arrange mode was entered: Cancel restores it. */
  entry: Grid
  /** The working grid. */
  grid: Grid
}
export interface ArrangeState {
  arranging?: Arranging
  /** A leave that waits for "Discard the new arrangement?". */
  leaving?: () => void
}

export function createArrangeSession() {
  let state: ArrangeState = {}
  const listeners = new Set<() => void>()
  const set = (next: ArrangeState) => {
    state = next
    listeners.forEach((l) => l())
  }
  const moved = () =>
    state.arranging
      ? movedCount(state.arranging.entry, state.arranging.grid)
      : 0
  const stop = () => {
    if (state.arranging || state.leaving) set({})
  }
  return {
    /** A new object on every change (a store snapshot). */
    get: (): ArrangeState => state,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    start: (nodeId: string, grid: Grid) =>
      set({ arranging: { nodeId, entry: grid, grid } }),
    move(grid: Grid) {
      if (!state.arranging || state.arranging.grid === grid) return
      set({ ...state, arranging: { ...state.arranging, grid } })
    },
    stop,
    moved,
    /** Go now, unless moves would be lost: then ask first. */
    leave(go: () => void) {
      if (state.arranging && moved() > 0) {
        set({ ...state, leaving: go })
        return
      }
      stop()
      go()
    },
    keep() {
      if (state.leaving) set({ arranging: state.arranging })
    },
    discard() {
      const go = state.leaving
      stop()
      go?.()
    },
  }
}

export type ArrangeSession = ReturnType<typeof createArrangeSession>

/** The one arrange session of the running app. */
export const arrangeSession = createArrangeSession()

/** For the frame: whether a node's racks are being arranged (it dims and makes inert the rest). */
export const useArranging = () =>
  useSyncExternalStore(
    arrangeSession.subscribe,
    () => !!arrangeSession.get().arranging,
  )
