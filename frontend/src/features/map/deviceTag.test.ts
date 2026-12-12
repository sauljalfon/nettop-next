import { describe, expect, it } from 'vitest'
import { deviceTag, drawerChip } from './cardRole'

describe('deviceTag', () => {
  const r = { kind: 'switch', deviceType: 'router' } as const
  const fw = { kind: 'switch', deviceType: 'firewall' } as const
  it('is the type, then the count of the other networks', () => {
    expect(deviceTag(r, 1)).toBe('Router')
    expect(deviceTag(r, 2)).toBe('Router · +1 network')
    expect(deviceTag(r, 3)).toBe('Router · +2 networks')
    expect(deviceTag(fw, 3)).toBe('Firewall · +2 networks')
  })
  it('is nothing for a plain switch', () => {
    expect(
      deviceTag({ kind: 'switch', deviceType: 'switch' }, 1),
    ).toBeUndefined()
    expect(deviceTag({ kind: 'switch' }, 1)).toBeUndefined()
  })
})

describe('drawerChip', () => {
  it('reads the type for a router or firewall, never BB', () => {
    expect(
      drawerChip({ kind: 'switch', role: 'backbone', deviceType: 'router' }),
    ).toBe('Router')
    expect(
      drawerChip({ kind: 'switch', role: 'backbone', deviceType: 'firewall' }),
    ).toBe('Firewall')
  })
  it('reads the type of a server, an other device and a Lancast', () => {
    expect(
      drawerChip({ kind: 'switch', role: 'access', deviceType: 'server' }),
    ).toBe('Server')
    expect(
      drawerChip({
        kind: 'switch',
        role: 'access',
        deviceType: 'other',
        deviceText: 'Wireless controller',
      }),
    ).toBe('Wireless controller')
    expect(
      drawerChip({ kind: 'panel', role: 'passive', deviceType: 'lancast' }),
    ).toBe('Lancast')
    expect(
      drawerChip({ kind: 'panel', role: 'passive', deviceType: 'panel' }),
    ).toBe('Panel')
  })
  it('keeps the chip of a switch and of a passive', () => {
    expect(drawerChip({ kind: 'switch', role: 'backbone' })).toBe('BB')
    expect(drawerChip({ kind: 'switch', role: 'aggregation' })).toBe('AGG')
    expect(drawerChip({ kind: 'switch', role: 'access' })).toBe('Switch')
    expect(drawerChip({ kind: 'panel', role: 'passive' })).toBe('Panel')
    expect(drawerChip({ kind: 'hdf', role: 'passive' })).toBe('HDF')
  })
})
