import { describe, expect, it } from 'vitest'
import { endDeviceLine } from './hierarchyDetails'
import { hierarchyFixture } from './hierarchyFixture'
import { indexSnapshot } from './snapshotIndex'

const fixture = (servers: number, others: number) => {
  const f = hierarchyFixture()
    .node('n1', 's1')
    .sw('SW', 'access', 'A', 'n1')
    .sw('OTHER-X', 'access', 'A', 'n1')
  for (let i = 1; i <= servers; i++) {
    f.sw(`S${i}`, 'access', 'A', 'n1').type(`S${i}`, 'server')
    f.run(`S${i}`, 'SW')
  }
  f.type('OTHER-X', 'other')
  if (others > 0) f.run('OTHER-X', 'SW')
  for (let i = 2; i <= others; i++) {
    f.sw(`O${i}`, 'access', 'A', 'n1').type(`O${i}`, 'other')
    f.run(`O${i}`, 'SW')
  }
  return indexSnapshot(f.snapshot())
}

describe('endDeviceLine', () => {
  it('says nothing when none is behind the switch', () => {
    expect(endDeviceLine(fixture(0, 0), 'SW')).toBeUndefined()
  })
  it('counts servers, then other devices, singular and plural exactly', () => {
    expect(endDeviceLine(fixture(1, 0), 'SW')?.text).toBe('1 server')
    expect(endDeviceLine(fixture(2, 0), 'SW')?.text).toBe('2 servers')
    expect(endDeviceLine(fixture(0, 1), 'SW')?.text).toBe('1 other device')
    expect(endDeviceLine(fixture(0, 2), 'SW')?.text).toBe('2 other devices')
    expect(endDeviceLine(fixture(2, 1), 'SW')?.text).toBe(
      '2 servers, 1 other device',
    )
  })
  it('lists the servers first, by name, then the other devices', () => {
    expect(endDeviceLine(fixture(2, 2), 'SW')?.ids).toEqual([
      'S1',
      'S2',
      'O2',
      'OTHER-X',
    ])
  })
})
