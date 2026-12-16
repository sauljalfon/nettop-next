import { describe, expect, it } from 'vitest'
import { nextLabel } from './nextLabel'

describe('PT-12 nextLabel: the next cable is offered the label after the last one', () => {
  it('counts up the trailing number', () => {
    expect(nextLabel('C-101', [])).toBe('C-102')
    expect(nextLabel('7', [])).toBe('8')
  })
  it('keeps zero padding', () => {
    expect(nextLabel('A3-07', [])).toBe('A3-08')
    expect(nextLabel('C-099', [])).toBe('C-100')
    expect(nextLabel('C-0009', [])).toBe('C-0010')
  })
  it('grows past the padding: 99 → 100', () => {
    expect(nextLabel('C-99', [])).toBe('C-100')
    expect(nextLabel('C-999', [])).toBe('C-1000')
  })
  it('only a number at the end counts', () => {
    expect(nextLabel('A3-07B', [])).toBeUndefined()
    expect(nextLabel('Uplink', [])).toBeUndefined()
    expect(nextLabel('', [])).toBeUndefined()
    expect(nextLabel(undefined, [])).toBeUndefined()
  })
  it('skips labels already used in Installed or the draft, case ignored', () => {
    expect(nextLabel('c-101', ['C-102', 'c-103'])).toBe('c-104')
    expect(nextLabel('A3-07', ['a3-08'])).toBe('A3-09')
    expect(nextLabel('A3-07', ['A3-09'])).toBe('A3-08')
  })
  it('keeps the text before the number as typed', () => {
    expect(nextLabel('Rack 2 / 41', [])).toBe('Rack 2 / 42')
  })
  it('a long number keeps its digits', () => {
    expect(nextLabel('L-12345678901234567890', [])).toBe(
      'L-12345678901234567891',
    )
  })
})
