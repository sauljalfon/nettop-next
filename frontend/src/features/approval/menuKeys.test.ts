import { expect, it } from 'vitest'
import { menuKey } from './menuKeys'

it('review minor 10: the Plan menu keys (arrows wrap, Home, End, Escape, Tab)', () => {
  // Four entries, focus on the second (index 1).
  expect(menuKey('ArrowDown', 1, 4)).toEqual({ focus: 2 })
  expect(menuKey('ArrowDown', 3, 4)).toEqual({ focus: 0 })
  expect(menuKey('ArrowUp', 0, 4)).toEqual({ focus: 3 })
  expect(menuKey('ArrowUp', 2, 4)).toEqual({ focus: 1 })
  // Nothing focused yet: down goes to the first, up to the last.
  expect(menuKey('ArrowDown', -1, 4)).toEqual({ focus: 0 })
  expect(menuKey('ArrowUp', -1, 4)).toEqual({ focus: 3 })
  expect(menuKey('Home', 2, 4)).toEqual({ focus: 0 })
  expect(menuKey('End', 0, 4)).toEqual({ focus: 3 })
  expect(menuKey('Escape', 1, 4)).toEqual({ close: 'to-button' })
  expect(menuKey('Tab', 1, 4)).toEqual({ close: 'let-go' })
  expect(menuKey('a', 1, 4)).toBeUndefined()
  expect(menuKey('ArrowDown', -1, 0)).toBeUndefined()
})
