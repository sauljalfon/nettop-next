import { describe, expect, it } from 'vitest'
import { piecesText } from '../../shared/textPieces'
import {
  fillPieces,
  gapText,
  rackFacts,
  rackFill,
  usedFree,
  usedShare,
} from './rackFill'

describe('rackFill', () => {
  it('an empty rack is one free gap from bottom to top', () => {
    expect(rackFill(24, [])).toEqual({
      units: 24,
      used: 0,
      free: 24,
      largest: { bottom: 1, top: 24, size: 24 },
    })
  })

  it('Rack A03’s shape: a 2U device at the bottom, 1U devices and one at the top', () => {
    // UPS U1–2, EDGE-17 U8, PANEL-A U11, CM U12 in 12U.
    const fill = rackFill(12, [
      { unit: 1, height: 2 },
      { unit: 8, height: 1 },
      { unit: 11 },
      { unit: 12, height: 1 },
    ])
    expect(fill).toEqual({
      units: 12,
      used: 5,
      free: 7,
      largest: { bottom: 3, top: 7, size: 5 },
    })
  })

  it('a half counts 0.5, and its unit is not part of the largest gap', () => {
    const fill = rackFill(24, [{ unit: 5, height: 1, half: 'left' }])
    expect(fill.used).toBe(0.5)
    expect(fill.free).toBe(23.5)
    expect(fill.largest).toEqual({ bottom: 6, top: 24, size: 19 })
  })

  it('two halves of one unit count as one unit', () => {
    const fill = rackFill(24, [
      { unit: 5, height: 1, half: 'left' },
      { unit: 5, height: 1, half: 'right' },
    ])
    expect(fill.used).toBe(1)
    expect(fill.free).toBe(23)
  })

  it('ignores equipment past the top of the rack, and overlaps count once', () => {
    const fill = rackFill(12, [
      { unit: 11, height: 4 },
      { unit: 20, height: 1 },
      { unit: 4, height: 4 },
      { unit: 5, height: 2 },
    ])
    expect(fill.used).toBe(6) // U4–7 and U11–12
    // U1–3 and U8–10 are equal: the lowest.
    expect(fill.largest).toEqual({ bottom: 1, top: 3, size: 3 })
  })

  it('takes the lowest of equal gaps', () => {
    expect(rackFill(5, [{ unit: 3 }]).largest).toEqual({
      bottom: 1,
      top: 2,
      size: 2,
    })
  })

  it('a full rack has no largest gap', () => {
    const fill = rackFill(4, [{ unit: 1, height: 4 }])
    expect(fill).toEqual({ units: 4, used: 4, free: 0 })
    expect(fill.largest).toBeUndefined()
  })
})

describe('fillPieces and gapText', () => {
  it('read the heading’s facts', () => {
    const fill = rackFill(24, [
      { unit: 1, height: 2 },
      { unit: 11, height: 7 },
    ])
    expect(piecesText(fillPieces(fill))).toBe(
      '24U · 9U used · 15U free · largest gap 8U (U3–10)',
    )
    expect(gapText(fill)).toBe('8U, U3–10')
  })

  it('count halves as 0.5 and write a one-unit gap as one unit', () => {
    const fill = rackFill(3, [
      { unit: 1, height: 1, half: 'left' },
      { unit: 2, height: 1 },
    ])
    expect(piecesText(fillPieces(fill))).toBe(
      '3U · 1.5U used · 1.5U free · largest gap 1U (U3)',
    )
    expect(gapText(fill)).toBe('1U, U3')
  })

  it('say none for a full rack, and Full in the Inventory', () => {
    const fill = rackFill(2, [{ unit: 1, height: 2 }])
    expect(piecesText(fillPieces(fill))).toBe(
      '2U · 2U used · 0U free · largest gap none',
    )
    expect(gapText(fill)).toBe('Full')
  })
})

describe('rackFacts (R6, the rack head’s facts strip)', () => {
  it('reads the demo’s 42U rack', () => {
    // UPS U1–2, HDF U33–35, four 1U devices U39–42: 9U used, the gap U3–32.
    const fill = rackFill(42, [
      { unit: 1, height: 2 },
      { unit: 33, height: 3 },
      { unit: 39 },
      { unit: 40 },
      { unit: 41 },
      { unit: 42 },
    ])
    expect(rackFacts(fill)).toEqual([
      { value: '42U', label: 'height' },
      { value: '9U', label: 'used' },
      { value: '33U', label: 'free' },
      { value: '30U', label: 'largest gap (U3–32)' },
    ])
  })

  it('a one-unit gap is one unit, halves count 0.5, a full rack has none', () => {
    const half = rackFill(3, [
      { unit: 1, height: 1, half: 'left' },
      { unit: 2, height: 1 },
    ])
    expect(rackFacts(half).slice(1)).toEqual([
      { value: '1.5U', label: 'used' },
      { value: '1.5U', label: 'free' },
      { value: '1U', label: 'largest gap (U3)' },
    ])
    expect(rackFacts(rackFill(2, [{ unit: 1, height: 2 }])).at(-1)).toEqual({
      value: 'none',
      label: 'largest gap',
    })
  })
})

describe('the rack card’s used and free (Task 13)', () => {
  it('reads "5U used · 37U free", a half as 0.5', () => {
    expect(usedFree(rackFill(42, [{ unit: 1, height: 5 }]))).toBe(
      '5U used · 37U free',
    )
    const half = rackFill(42, [
      { unit: 1, height: 2 },
      { unit: 3, height: 1, half: 'left' },
    ])
    expect(usedFree(half)).toBe('2.5U used · 39.5U free')
  })

  it('gives the bar’s used share, 0 for a rack of no units', () => {
    expect(usedShare(rackFill(42, [{ unit: 1, height: 21 }]))).toBe(0.5)
    expect(usedShare(rackFill(0, []))).toBe(0)
  })
})
