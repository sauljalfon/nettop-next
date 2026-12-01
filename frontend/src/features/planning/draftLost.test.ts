import { describe, expect, it } from 'vitest'
import { lostLine } from './draftLost'

describe('lostLine', () => {
  it('is singular for one change', () => {
    expect(lostLine(1)).toBe('Its 1 change is lost. Installed does not change.')
  })
  it('is plural otherwise', () => {
    expect(lostLine(2)).toBe(
      'Its 2 changes are lost. Installed does not change.',
    )
    expect(lostLine(0)).toBe(
      'Its 0 changes are lost. Installed does not change.',
    )
  })
})
