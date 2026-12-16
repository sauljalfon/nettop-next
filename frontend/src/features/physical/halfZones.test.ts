import { describe, expect, it } from 'vitest'
import { dropZone, litHalves, showHalves } from './halfZones'

describe('dropZone', () => {
  it('a wholly free unit is the whole unit wherever the pointer is', () => {
    for (const x of [0, 60, 150, 240, 300])
      expect(dropZone(x, 300, undefined)).toBe('whole')
  })
  it('a 1U item that is not a half device lands full width, wherever it is dropped', () => {
    expect(dropZone(10, 300, {})).toBe('whole')
    expect(dropZone(290, 300, {})).toBe('whole')
  })
  it('a half device lands on the half it is dropped on, whatever its own side', () => {
    expect(dropZone(10, 300, { half: 'right' })).toBe('left')
    expect(dropZone(290, 300, { half: 'left' })).toBe('right')
    expect(dropZone(140, 300, { half: 'right' })).toBe('left')
    expect(dropZone(160, 300, { half: 'left' })).toBe('right')
    expect(dropZone(150, 300, { half: 'left' })).toBe('right')
  })
  it('keeps the half device’s side when there is no width', () => {
    expect(dropZone(0, 0, { half: 'right' })).toBe('right')
  })
})

describe('showHalves', () => {
  it('never in Installed', () => {
    expect(
      showHalves({ canEdit: false, hover: true, dragging: { half: 'left' } }),
    ).toBe(false)
    expect(showHalves({ canEdit: false, hover: true, boxHalf: 'left' })).toBe(
      false,
    )
  })
  it('never on a plain hover: the whole unit lights', () => {
    expect(showHalves({ canEdit: true, hover: true })).toBe(false)
  })
  it('not while a full-width item is dragged over it', () => {
    expect(showHalves({ canEdit: true, hover: true, dragging: {} })).toBe(false)
  })
  it('while a half device is dragged over it', () => {
    expect(
      showHalves({ canEdit: true, hover: true, dragging: { half: 'left' } }),
    ).toBe(true)
    expect(
      showHalves({ canEdit: true, hover: false, dragging: { half: 'left' } }),
    ).toBe(false)
  })
  it('while the add box is open on it with Half width on, not with it off', () => {
    expect(showHalves({ canEdit: true, hover: false, boxHalf: 'right' })).toBe(
      true,
    )
    expect(showHalves({ canEdit: true, hover: true })).toBe(false)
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
