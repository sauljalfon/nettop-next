import { describe, expect, it } from 'vitest'
import { dockPan, TREE_INSET, TREE_MIN_ZOOM, treeAnchor } from './hierarchyFit'

// The tree's bounds as the canvas measures them: the column heads start at y 14.
const tree = { x: 0, y: 14, width: 760, height: 900 }
const room = { left: 0, width: 1232 }

describe('D66 R11 where the tree sits (first show and Fit)', () => {
  it('is anchored at the top, 24 px under the strip, centred sideways, at zoom 1', () => {
    const v = treeAnchor(tree, room, false)
    expect(TREE_INSET).toBe(24)
    expect(v.zoom).toBe(1)
    expect(v.y + tree.y * v.zoom).toBe(24)
    expect(v.x + (tree.x + tree.width / 2) * v.zoom).toBe(1232 / 2)
  })

  it('never centres vertically, however short the tree', () => {
    const short = { ...tree, height: 60 }
    expect(treeAnchor(short, room, false).y).toBe(24 - 14)
  })

  it('fits a tree wider than the canvas to its width, never below zoom 0.5', () => {
    const wide = { ...tree, width: 1600 }
    const v = treeAnchor(wide, room, false)
    expect(v.zoom).toBeCloseTo((1232 - 48) / 1600)
    expect(v.x + wide.x * v.zoom).toBeCloseTo(24)
    expect(v.y + wide.y * v.zoom).toBeCloseTo(24)
    const wider = { ...tree, width: 4000 }
    const w = treeAnchor(wider, room, false)
    expect(TREE_MIN_ZOOM).toBe(0.5)
    expect(w.zoom).toBe(0.5)
    // Still too wide at 0.5: it starts at the left inset, never cut on the left.
    expect(w.x + wider.x * w.zoom).toBe(24)
  })

  it('with the dock open, puts the first column 24 px right of the dock', () => {
    const v = treeAnchor(tree, { left: 0, width: 852 }, true)
    expect(v.zoom).toBe(1)
    expect(v.x + tree.x).toBe(24)
  })

  it('measures from the part of the canvas a cover leaves', () => {
    const v = treeAnchor(tree, { left: 48, width: 1184 }, true)
    expect(v.x + tree.x).toBe(48 + 24)
  })
})

describe('D66 R11 the dock pan', () => {
  const view = { x: 236, y: 10, zoom: 1 }

  it('pans the first column to dock + 24 when the dock opens; zoom and y stay', () => {
    const v = dockPan(tree, view, { left: 0, width: 852 }, true, false)!
    expect(v.zoom).toBe(view.zoom)
    expect(v.y).toBe(view.y)
    expect(v.x + tree.x * v.zoom).toBe(24)
  })

  it('pans back to the centre when it closes, at the zoom the user has', () => {
    const zoomed = { x: 24, y: -40, zoom: 0.8 }
    const v = dockPan(tree, zoomed, room, false, false)!
    expect(v.zoom).toBe(0.8)
    expect(v.y).toBe(-40)
    expect(v.x + (tree.x + tree.width / 2) * 0.8).toBeCloseTo(1232 / 2)
  })

  it('never zooms, even for a tree wider than the canvas', () => {
    const wide = { ...tree, width: 3000 }
    const v = dockPan(wide, { x: 0, y: 0, zoom: 1 }, room, true, false)!
    expect(v.zoom).toBe(1)
    expect(v.x + wide.x).toBe(24)
  })

  it('respects a manual pan since the last anchor: no pan then', () => {
    expect(dockPan(tree, view, { left: 0, width: 852 }, true, true)).toBe(
      undefined,
    )
  })

  it('does nothing when the tree is already there', () => {
    expect(
      dockPan(tree, { x: 24, y: 0, zoom: 1 }, room, true, false),
    ).toBeUndefined()
  })
})
