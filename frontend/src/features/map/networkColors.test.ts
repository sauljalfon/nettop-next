import { describe, expect, it } from 'vitest'
import {
  UNRESOLVED_COLOR,
  colorOf,
  networkColors,
  numberColors,
  numberOf,
  numberOn,
} from './networkColors'

const nets = [
  { id: 'A', name: 'Network A', color: '#2f6fdb' },
  { id: 'B', name: 'Network B', color: '#67b4f4' },
]

describe('POL-17 network colors', () => {
  it('returns each network its stored colour', () => {
    const colors = networkColors(nets)
    expect(colors.get('A')).toBe('#2f6fdb')
    expect(colors.get('B')).toBe('#67b4f4')
  })

  it('is stable: a network keeps its colour when later networks are added', () => {
    const more = [...nets, { id: 'C', color: '#288520' }]
    expect(networkColors(more).get('A')).toBe(networkColors(nets).get('A'))
  })

  it('uses grey for an unresolved or unknown network', () => {
    const colors = networkColors(nets)
    expect(colorOf(colors, '')).toBe(UNRESOLVED_COLOR)
    expect(colorOf(colors, 'ZZ')).toBe(UNRESOLVED_COLOR)
    expect(colorOf(colors, 'A')).toBe('#2f6fdb')
  })
})

describe('C1 readable numbers', () => {
  it('picks white on dark colours and ink on light ones', () => {
    expect(numberOn('#67b4f4')).toBe('#1c2b3a')
    expect(numberOn('#2f6fdb')).toBe('#ffffff')
  })
  it('maps every network, defaulting to white', () => {
    const m = numberColors(nets)
    expect(numberOf(m, 'A')).toBe('#ffffff')
    expect(numberOf(m, 'B')).toBe('#1c2b3a')
    expect(numberOf(m, 'ZZ')).toBe('#ffffff')
  })
})
