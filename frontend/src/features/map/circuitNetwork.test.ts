import { describe, expect, it } from 'vitest'
import { cableNetwork } from './circuitNetwork'
import { hierarchyFixture } from './hierarchyFixture'
import { indexSnapshot } from './snapshotIndex'

const fixture = () =>
  hierarchyFixture()
    .site('s', 'S')
    .node('n', 's')
    .sw('A1', 'access', 'A', 'n')
    .sw('A2', 'aggregation', 'A', 'n')
    .sw('B1', 'access', 'B', 'n')
    .sw('C1', 'access', 'C', 'n')
    .sw('RTR', 'backbone', 'A', 'n')
    .router('RTR', ['A', 'B'])
    .panel('P', 'n')

describe('cableNetwork', () => {
  it('gives the shared network when both ends are single and equal', () => {
    const f = fixture()
    const [c] = f.run('A1', 'A2')
    const link = f.snapshot().links.find((l) => l.id === c)!
    const index = indexSnapshot(f.snapshot())
    expect(cableNetwork(index, link.a, link.b)).toEqual({
      network: 'A',
      mixed: false,
    })
  })

  it('is mixed when two single-network ends differ', () => {
    const f = fixture()
    const [c] = f.run('A1', 'B1')
    const link = f.snapshot().links.find((l) => l.id === c)!
    const index = indexSnapshot(f.snapshot())
    expect(cableNetwork(index, link.a, link.b)).toEqual({
      network: undefined,
      mixed: true,
    })
  })

  it('takes the shared network of a router of A and B and a B switch, from either end', () => {
    const f = fixture()
    const [c] = f.run('RTR', 'B1')
    const link = f.snapshot().links.find((l) => l.id === c)!
    const index = indexSnapshot(f.snapshot())
    expect(cableNetwork(index, link.a, link.b)).toEqual({
      network: 'B',
      mixed: false,
    })
    expect(cableNetwork(index, link.b, link.a)).toEqual({
      network: 'B',
      mixed: false,
    })
  })

  it('is mixed between a router of A and B and a C switch', () => {
    const f = fixture()
    const [c] = f.run('RTR', 'C1')
    const link = f.snapshot().links.find((l) => l.id === c)!
    const index = indexSnapshot(f.snapshot())
    expect(cableNetwork(index, link.a, link.b).mixed).toBe(true)
  })

  it('takes the other end when one end is a passive with no resolved circuit', () => {
    const f = fixture()
    const c = f.deadEnd('A1', 'P')
    const link = f.snapshot().links.find((l) => l.id === c)!
    const index = indexSnapshot(f.snapshot())
    expect(cableNetwork(index, link.a, link.b)).toEqual({
      network: 'A',
      mixed: false,
    })
  })

  it('takes the circuit network of a passive end that has one', () => {
    const f = fixture()
    const [c] = f.run('A1', 'A2', ['P'])
    const link = f.snapshot().links.find((l) => l.id === c)!
    const index = indexSnapshot(f.snapshot())
    expect(cableNetwork(index, link.a, link.b)).toEqual({
      network: 'A',
      mixed: false,
    })
  })
})
