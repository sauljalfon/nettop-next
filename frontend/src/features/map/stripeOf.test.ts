import { describe, expect, it } from 'vitest'
import { stripeBackground, stripeOf } from './networkColors'

const colors = new Map([
  ['A', '#111111'],
  ['B', '#222222'],
  ['C', '#333333'],
  ['D', '#444444'],
])

describe('stripeOf', () => {
  it('has the colours of up to three networks, in order', () => {
    expect(stripeOf(colors, ['A'])).toEqual({ colors: ['#111111'] })
    expect(stripeOf(colors, ['A', 'B'])).toEqual({
      colors: ['#111111', '#222222'],
    })
    expect(stripeOf(colors, ['A', 'B', 'C'])).toEqual({
      colors: ['#111111', '#222222', '#333333'],
    })
  })
  it('counts four or more networks instead', () => {
    expect(stripeOf(colors, ['A', 'B', 'C', 'D'])).toEqual({ many: 4 })
  })
  it('has no colour for no network', () => {
    expect(stripeOf(colors, [])).toEqual({ colors: [] })
  })
  it('splits the stripe evenly, and is the passive grey for many', () => {
    expect(stripeBackground({ colors: ['#111111'] })).toBe('#111111')
    expect(stripeBackground({ colors: ['#111111', '#222222'] })).toBe(
      'linear-gradient(to bottom, #111111 0 50%, #222222 50% 100%)',
    )
    expect(stripeBackground({ many: 4 })).toBe('var(--steel-5)')
    expect(stripeBackground({ colors: [] })).toBe('var(--steel-5)')
  })
})
