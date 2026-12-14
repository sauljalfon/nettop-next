import { describe, expect, it } from 'vitest'
import { withEndDevices } from './endDeviceFixture'
import { endDevices, firstActive, mapTarget } from './endDevices'
import { hierarchyFixture } from './hierarchyFixture'
import { indexSnapshot } from './snapshotIndex'

const build = () =>
  hierarchyFixture()
    .site('s1', 'Main')
    .node('n1', 's1', 'Hall')
    .sw('AGG-03', 'aggregation', 'A')
    .sw('SW-A', 'access', 'A', 'n1')
    .sw('SW-B', 'access', 'A', 'n1')
    .sw('SW-C', 'access', 'A', 'n1')
    .panel('PP', 'n1')
    .sw('SRV', 'access', 'A', 'n1')
    .type('SRV', 'server')

describe('endDevices', () => {
  it('puts a server cabled to two switches behind both, in its own port order', () => {
    const f = build()
    // Port 1 goes to SW-B, port 2 to SW-A: its order, not the switches' names.
    f.run('SRV', 'SW-B')
    f.run('SRV', 'SW-A')
    const e = endDevices(indexSnapshot(f.snapshot()))
    expect(e.wayUp.get('SRV')).toEqual([
      { deviceId: 'SRV', switchId: 'SW-B', switchPort: 'SW-B:p1' },
      { deviceId: 'SRV', switchId: 'SW-A', switchPort: 'SW-A:p1' },
    ])
    expect(e.behind.get('SW-A')).toEqual([e.wayUp.get('SRV')![1]])
    expect(e.behind.get('SW-B')).toEqual([e.wayUp.get('SRV')![0]])
    expect(e.behind.has('SW-C')).toBe(false)
  })

  it('has the AGG a server is cabled straight to', () => {
    const f = build()
    f.run('SRV', 'AGG-03')
    const e = endDevices(indexSnapshot(f.snapshot()))
    expect(e.behind.get('AGG-03')?.map((l) => l.deviceId)).toEqual(['SRV'])
  })

  it('reaches the switch behind a panel', () => {
    const f = build()
    f.run('SRV', 'SW-C', ['PP'])
    const e = endDevices(indexSnapshot(f.snapshot()))
    expect(e.behind.get('SW-C')).toEqual([
      { deviceId: 'SRV', switchId: 'SW-C', switchPort: 'SW-C:p1' },
    ])
  })

  it('takes an other device too, a router as an active device, and never a switch as an end device', () => {
    const f = build().sw('RTR', 'backbone', 'A').type('RTR', 'router')
    f.sw('WLC', 'access', 'A', 'n1').type('WLC', 'other')
    f.run('WLC', 'RTR')
    f.run('SW-A', 'SW-B')
    const e = endDevices(indexSnapshot(f.snapshot()))
    expect(e.behind.get('RTR')?.map((l) => l.deviceId)).toEqual(['WLC'])
    expect(e.wayUp.has('SW-A')).toBe(false)
    expect(e.behind.has('SW-B')).toBe(false)
  })

  it('has nothing for an end device cabled to nothing, or to another end device', () => {
    const f = build().sw('SRV2', 'access', 'A', 'n1').type('SRV2', 'server')
    f.run('SRV', 'SRV2')
    f.deadEnd('SRV', 'PP')
    const e = endDevices(indexSnapshot(f.snapshot()))
    expect(e.behind.size).toBe(0)
    expect(e.wayUp.size).toBe(0)
  })

  it('is computed once per index', () => {
    const index = indexSnapshot(build().snapshot())
    expect(endDevices(index)).toBe(endDevices(index))
  })
})

describe('firstActive', () => {
  const index = indexSnapshot(withEndDevices())
  it('is a server’s first link’s switch', () => {
    expect(firstActive(index, 'SRV-01')).toBe('EDGE-17')
    expect(firstActive(index, 'SRV-02')).toBe('EDGE-17')
  })
  it('is the first active device a Lancast reaches', () => {
    expect(firstActive(index, 'LC-01')).toBe('EDGE-17')
  })
  it('is undefined for an uncabled server, a switch, a panel or an unknown ID', () => {
    expect(firstActive(index, 'SRV-09')).toBeUndefined()
    expect(firstActive(index, 'EDGE-17')).toBeUndefined()
    expect(firstActive(index, 'PANEL-A')).toBeUndefined()
    expect(firstActive(index, 'nothing')).toBeUndefined()
  })
})

describe('mapTarget', () => {
  const index = indexSnapshot(withEndDevices())
  it('is the equipment itself for a switch, a panel, an HDF or an unknown ID', () => {
    expect(mapTarget(index, 'EDGE-17')).toEqual({ id: 'EDGE-17' })
    expect(mapTarget(index, 'PANEL-A')).toEqual({ id: 'PANEL-A' })
    expect(mapTarget(index, 'HDF-01')).toEqual({ id: 'HDF-01' })
    expect(mapTarget(index, 'nothing')).toEqual({ id: 'nothing' })
  })
  it('is the first active device for a server or a Lancast, and says so', () => {
    expect(mapTarget(index, 'SRV-01')).toEqual({
      id: 'EDGE-17',
      through: 'SRV-01',
    })
    expect(mapTarget(index, 'LC-01')).toEqual({
      id: 'EDGE-17',
      through: 'LC-01',
    })
  })
  it('is none for a server on no tree', () => {
    expect(mapTarget(index, 'SRV-09')).toEqual({ none: 'SRV-09' })
  })
  it('is none for a server cabled only to another server (as Find AGG / BB says)', () => {
    const f = build().sw('SRV2', 'access', 'A', 'n1').type('SRV2', 'server')
    f.run('SRV', 'SRV2')
    const ix = indexSnapshot(f.snapshot())
    expect(firstActive(ix, 'SRV')).toBeUndefined()
    expect(mapTarget(ix, 'SRV')).toEqual({ none: 'SRV' })
  })
})
