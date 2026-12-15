import { describe, expect, it } from 'vitest'
import { opensChosen, type LastPick } from './secondClick'

const last: LastPick = { id: 'agg-03', x: 100, y: 200, t: 1000 }
const click = (
  over: Partial<{ detail: number; x: number; y: number; t: number }> = {},
) => ({
  detail: 2,
  x: 100,
  y: 200,
  t: 1300,
  ...over,
})

describe('opensChosen: the second click of a double-click on a unit of the rack alone', () => {
  it('opens the unit the first click chose, whatever lies under the pointer now', () => {
    expect(opensChosen(last, click(), 'agg-03')).toBe(true)
  })
  it('needs the first click to have chosen that unit', () => {
    expect(opensChosen(last, click(), 'hdf-02')).toBe(false)
    expect(opensChosen(last, click(), null)).toBe(false)
    expect(opensChosen(null, click(), 'agg-03')).toBe(false)
  })
  it('needs a double-click at the same spot within 700 ms', () => {
    expect(opensChosen(last, click({ detail: 1 }), 'agg-03')).toBe(false)
    expect(opensChosen(last, click({ t: 1700 }), 'agg-03')).toBe(false)
    expect(opensChosen(last, click({ x: 110 }), 'agg-03')).toBe(false)
    expect(opensChosen(last, click({ x: 104, y: 204 }), 'agg-03')).toBe(true)
  })
})
