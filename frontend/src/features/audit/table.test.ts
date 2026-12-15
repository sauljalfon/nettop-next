import { describe, expect, it } from 'vitest'
import { ROW, rowWindow } from './table'

describe('rowWindow: the Audit rows drawn around the visible ones', () => {
  it('draws the visible rows and eight more on each side', () => {
    expect(ROW).toBe(48)
    expect(rowWindow(1000, 0, 480)).toEqual({ from: 0, to: 18 })
    expect(rowWindow(1000, 48 * 100, 480)).toEqual({ from: 92, to: 118 })
  })
  it('never goes past the rows there are', () => {
    expect(rowWindow(5, 0, 480)).toEqual({ from: 0, to: 5 })
    expect(rowWindow(0, 0, 480)).toEqual({ from: 0, to: 0 })
    expect(rowWindow(20, 48 * 50, 480)).toEqual({ from: 11, to: 20 })
  })
})
