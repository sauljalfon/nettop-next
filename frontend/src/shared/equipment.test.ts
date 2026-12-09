import { describe, expect, it } from 'vitest'
import {
  hasPorts,
  isEndDevice,
  isOnTree,
  isPassiveEquipment,
  typeLabel,
} from './equipment'

it('treats panels and HDFs as passive and only switches as active devices', () => {
  expect(isPassiveEquipment({ kind: 'switch' })).toBe(false)
  expect(isPassiveEquipment({ kind: 'panel' })).toBe(true)
  expect(isPassiveEquipment({ kind: 'hdf' })).toBe(true)
})

it('RI-09 a rack item is neither passive nor a device with ports', () => {
  expect(isPassiveEquipment({ kind: 'rack_item' })).toBe(false)
  expect(hasPorts({ kind: 'rack_item' })).toBe(false)
  for (const kind of ['switch', 'panel', 'hdf'] as const)
    expect(hasPorts({ kind })).toBe(true)
})

describe('typeLabel', () => {
  it('names each device type', () => {
    expect(typeLabel({ kind: 'switch', deviceType: 'switch' })).toBe('Switch')
    expect(typeLabel({ kind: 'switch', deviceType: 'router' })).toBe('Router')
    expect(typeLabel({ kind: 'switch', deviceType: 'firewall' })).toBe(
      'Firewall',
    )
    expect(typeLabel({ kind: 'switch', deviceType: 'server' })).toBe('Server')
    expect(typeLabel({ kind: 'panel', deviceType: 'panel' })).toBe('Panel')
    expect(typeLabel({ kind: 'panel', deviceType: 'lancast' })).toBe('Lancast')
    expect(typeLabel({ kind: 'hdf' })).toBe('HDF')
    expect(typeLabel({ kind: 'rack_item' })).toBe('Rack item')
  })

  it('names an Other device by what it is', () => {
    expect(
      typeLabel({ kind: 'switch', deviceType: 'other', deviceText: 'Camera' }),
    ).toBe('Camera')
    expect(typeLabel({ kind: 'switch', deviceType: 'other' })).toBe(
      'Other device',
    )
  })

  it('reads a missing type as switch or panel by kind', () => {
    expect(typeLabel({ kind: 'switch' })).toBe('Switch')
    expect(typeLabel({ kind: 'panel' })).toBe('Panel')
  })
})

describe('isEndDevice and isOnTree', () => {
  it('an end device is a server or an other device', () => {
    expect(isEndDevice({ kind: 'switch', deviceType: 'server' })).toBe(true)
    expect(isEndDevice({ kind: 'switch', deviceType: 'other' })).toBe(true)
    for (const deviceType of ['switch', 'router', 'firewall'] as const)
      expect(isEndDevice({ kind: 'switch', deviceType })).toBe(false)
    expect(isEndDevice({ kind: 'switch' })).toBe(false)
    expect(isEndDevice({ kind: 'panel', deviceType: 'lancast' })).toBe(false)
    expect(isEndDevice({ kind: 'hdf' })).toBe(false)
  })

  it('on the tree are a switch, a router and a firewall', () => {
    for (const deviceType of ['switch', 'router', 'firewall'] as const)
      expect(isOnTree({ kind: 'switch', deviceType })).toBe(true)
    expect(isOnTree({ kind: 'switch' })).toBe(true)
    expect(isOnTree({ kind: 'switch', deviceType: 'server' })).toBe(false)
    expect(isOnTree({ kind: 'switch', deviceType: 'other' })).toBe(false)
    expect(isOnTree({ kind: 'panel' })).toBe(false)
    expect(isOnTree({ kind: 'rack_item' })).toBe(false)
  })

  it('a Lancast stays passive', () => {
    expect(isPassiveEquipment({ kind: 'panel' })).toBe(true)
  })
})
