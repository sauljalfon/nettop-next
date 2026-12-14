import { describe, expect, it, vi } from 'vitest'
import { createArrangeSession } from './arrangeSession'
import { moveRack, placeRacks } from './rackGrid'

const grid = placeRacks(
  [
    { rackId: 'a', name: 'A', draftOnly: false },
    { rackId: 'b', name: 'B', draftOnly: false },
  ],
  [],
)
const moved = moveRack(grid, 'a', { row: 1, col: 3 })

describe('arrange mode, outside React (the frame dims and guards with it)', () => {
  it('starts on a node with the grid as it was, and counts moves', () => {
    const s = createArrangeSession()
    expect(s.get().arranging).toBeUndefined()
    s.start('n1', grid)
    expect(s.get().arranging).toEqual({ nodeId: 'n1', entry: grid, grid })
    expect(s.moved()).toBe(0)
    s.move(moved)
    expect(s.get().arranging?.grid).toBe(moved)
    expect(s.get().arranging?.entry).toBe(grid)
    expect(s.moved()).toBe(1)
    s.stop()
    expect(s.get()).toEqual({})
  })

  it('tells its listeners and gives a new snapshot on every change', () => {
    const s = createArrangeSession()
    const heard = vi.fn()
    s.subscribe(heard)
    const before = s.get()
    s.start('n1', grid)
    expect(heard).toHaveBeenCalledTimes(1)
    expect(s.get()).not.toBe(before)
    s.move(grid) // nothing changed
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('leaving without arranging, or with no moves, just goes (arranging ends)', () => {
    const s = createArrangeSession()
    const go = vi.fn()
    s.leave(go)
    expect(go).toHaveBeenCalledTimes(1)
    s.start('n1', grid)
    s.leave(go)
    expect(go).toHaveBeenCalledTimes(2)
    expect(s.get().arranging).toBeUndefined()
  })

  it('leaving with moves asks first: Keep arranging stays, Discard ends and goes', () => {
    const s = createArrangeSession()
    const go = vi.fn()
    s.start('n1', grid)
    s.move(moved)
    s.leave(go)
    expect(go).not.toHaveBeenCalled()
    expect(s.get().leaving).toBe(go)
    s.keep()
    expect(s.get().leaving).toBeUndefined()
    expect(s.get().arranging?.grid).toBe(moved)
    s.leave(go)
    s.discard()
    expect(go).toHaveBeenCalledTimes(1)
    expect(s.get()).toEqual({})
  })
})
