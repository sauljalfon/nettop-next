import { describe, expect, it } from 'vitest'
import { halfZone, landing, litHalves, showHalves } from './halfZones'

describe('halfZone', () => {
  it('the outer thirds are the halves, the middle third the whole unit', () => {
    expect(halfZone(0, 300)).toBe('left')
    expect(halfZone(60, 300)).toBe('left')
    expect(halfZone(150, 300)).toBe('whole')
    expect(halfZone(240, 300)).toBe('right')
    expect(halfZone(300, 300)).toBe('right')
  })
  it('is the whole unit when there is no width', () => {
    expect(halfZone(0, 0)).toBe('whole')
  })
})

describe('showHalves', () => {
  it('never in Installed', () => {
    expect(showHalves({ canEdit: false, hover: true })).toBe(false)
    expect(
      showHalves({ canEdit: false, hover: true, dragging: { canHalf: true } }),
    ).toBe(false)
  })
  it('in a plan while the pointer is over the unit', () => {
    expect(showHalves({ canEdit: true, hover: true })).toBe(true)
    expect(showHalves({ canEdit: true, hover: false })).toBe(false)
  })
  it('not while a 2U switch or an HDF is dragged over it', () => {
    expect(
      showHalves({ canEdit: true, hover: true, dragging: { canHalf: false } }),
    ).toBe(false)
  })
  it('while a 1U server is dragged over it', () => {
    expect(
      showHalves({ canEdit: true, hover: true, dragging: { canHalf: true } }),
    ).toBe(true)
    expect(
      showHalves({ canEdit: true, hover: false, dragging: { canHalf: true } }),
    ).toBe(false)
  })
  it('not on hover with a picked entry that cannot be half width', () => {
    expect(
      showHalves({ canEdit: true, hover: true, picked: { canHalf: false } }),
    ).toBe(false)
    expect(
      showHalves({ canEdit: true, hover: true, picked: { canHalf: true } }),
    ).toBe(true)
  })
  it('while the box is open on the unit with a half-capable item, never with an HDF', () => {
    expect(
      showHalves({ canEdit: true, hover: false, box: { canHalf: true } }),
    ).toBe(true)
    expect(
      showHalves({ canEdit: true, hover: true, box: { canHalf: false } }),
    ).toBe(false)
  })
})

describe('litHalves', () => {
  it('lights the zone: one half, or both for the whole unit', () => {
    expect(litHalves('left')).toEqual({ left: true, right: false })
    expect(litHalves('right')).toEqual({ left: false, right: true })
    expect(litHalves('whole')).toEqual({ left: true, right: true })
    expect(litHalves(undefined)).toEqual({ left: false, right: false })
  })
})

describe('landing', () => {
  it('a full-width item lands on the zone', () => {
    expect(landing('left', { canHalf: true })).toBe('left')
    expect(landing('whole', { canHalf: true })).toBe('whole')
    expect(landing('right', undefined)).toBe('right')
  })
  it('a half device dragged over the middle lands on its own side', () => {
    expect(landing('whole', { canHalf: true, half: 'right' })).toBe('right')
    expect(landing('left', { canHalf: true, half: 'right' })).toBe('left')
  })
})
