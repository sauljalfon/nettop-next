import { describe, expect, it } from 'vitest'
import { sideLabel, sideWord, unitNumberText, unitText } from './equipment'

describe('unitText', () => {
  it('writes a full unit, a left half and a right half', () => {
    expect(unitText({ unit: 7, height: 1 })).toBe('U7')
    expect(unitText({ unit: 7 })).toBe('U7')
    expect(unitText({ unit: 7, height: 1, half: 'left' })).toBe('U7 left')
    expect(unitText({ unit: 7, height: 1, half: 'right' })).toBe('U7 right')
  })
  it('writes a tall device’s range low to high with one U', () => {
    expect(unitText({ unit: 7, height: 3 })).toBe('U7–9')
    expect(unitText({ unit: 10, height: 2 })).toBe('U10–11')
  })
  it('has a number-only form for the Inventory’s U column', () => {
    expect(unitNumberText({ unit: 7, height: 1 })).toBe('7')
    expect(unitNumberText({ unit: 7, height: 1, half: 'right' })).toBe(
      '7 right',
    )
  })
})

describe('sideLabel', () => {
  it('names a Lancast’s sides by their medium', () => {
    expect(sideLabel({ deviceType: 'lancast' }, 'front')).toBe('Front · copper')
    expect(sideLabel({ deviceType: 'lancast' }, 'rear')).toBe('Rear · fiber')
  })
  it('has a lower-case form inside a sentence', () => {
    expect(sideWord({ deviceType: 'lancast' }, 'front')).toBe('front · copper')
    expect(sideWord({ deviceType: 'lancast' }, 'rear')).toBe('rear · fiber')
    expect(sideWord({ deviceType: 'panel' }, 'rear')).toBe('rear')
  })
  it('keeps Front and Rear for any other panel or HDF', () => {
    expect(sideLabel({ deviceType: 'panel' }, 'front')).toBe('Front')
    expect(sideLabel({}, 'rear')).toBe('Rear')
  })
})
