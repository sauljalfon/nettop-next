/** How far the tree sits from the strip above it and from the canvas's left edge (D66 R11). */
export const TREE_INSET = 24
/** A tree wider than the canvas is fitted to its width, never below this zoom. */
export const TREE_MIN_ZOOM = 0.5

export interface TreeBounds {
  x: number
  y: number
  width: number
  height: number
}

export interface TreeViewport {
  x: number
  y: number
  zoom: number
}

/** The part of the canvas left free (past a cover at its left edge), in pixels. */
export interface TreeRoom {
  left: number
  width: number
}

/** Where the first column goes on screen: 24 right of the dock when it is open, else centred (never left of 24). */
function treeLeft(
  bounds: TreeBounds,
  room: TreeRoom,
  zoom: number,
  dockOpen: boolean,
): number {
  const centred = (room.width - bounds.width * zoom) / 2
  return room.left + (dockOpen ? TREE_INSET : Math.max(TREE_INSET, centred))
}

/**
 * Where the tree sits on first show and on Fit: its top 24 px under the strip,
 * centred sideways (or 24 px right of an open dock), at zoom 1; a tree wider
 * than the canvas is fitted to its width, never below zoom 0.5. It is never
 * centred vertically: a long tree is scrolled down to.
 */
export function treeAnchor(
  bounds: TreeBounds,
  room: TreeRoom,
  dockOpen: boolean,
): TreeViewport {
  const free = room.width - 2 * TREE_INSET
  const zoom =
    bounds.width > 0 && free > 0
      ? Math.min(1, Math.max(TREE_MIN_ZOOM, free / bounds.width))
      : 1
  return {
    x: treeLeft(bounds, room, zoom, dockOpen) - bounds.x * zoom,
    y: TREE_INSET - bounds.y * zoom,
    zoom,
  }
}

/**
 * The dock opened or closed: the canvas pans sideways (never zooms, never
 * refits) so the first column is 24 px right of the dock, or back to the centre.
 * A manual pan since the last anchor is respected: nothing then. Undefined when
 * nothing moves.
 */
export function dockPan(
  bounds: TreeBounds,
  view: TreeViewport,
  room: TreeRoom,
  dockOpen: boolean,
  pannedByHand: boolean,
): TreeViewport | undefined {
  if (pannedByHand) return undefined
  const x = treeLeft(bounds, room, view.zoom, dockOpen) - bounds.x * view.zoom
  return Math.abs(x - view.x) < 0.5 ? undefined : { ...view, x }
}
