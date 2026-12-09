import { describe, expect, it } from 'vitest'
import { cableCardModel } from './cableRows'
import { hierarchyFixture } from '../map/hierarchyFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { indexOf } from './testSnapshots'

describe('D52 the cable card rows', () => {
  it('names the cable by its ID, with its network and both ends as equipment and port', () => {
    const index = indexOf()
    const m = cableCardModel(index, 'A01')!
    expect(m.title).toBe('A01')
    expect(m.id).toBe('A01')
    expect(m.network?.id).toBeTruthy()
    expect(m.network?.name).toBe(index.networkNames.get(m.network!.id))
    expect(m.ends.map((e) => e.side)).toEqual(['A', 'B'])
    expect(m.ends[0]).toMatchObject({ equipmentName: 'EDGE-17' })
    expect(m.ends[1]).toMatchObject({ equipmentName: 'PANEL-A' })
    expect(m.ends[0].port).toBeTruthy()
  })

  it('reads Network B on a cable between a router of A and B and a B switch, whichever end is A', () => {
    const f = hierarchyFixture()
      .site('s', 'S')
      .node('n', 's')
      .sw('RTR', 'backbone', 'A', 'n')
      .router('RTR', ['A', 'B'])
      .sw('B1', 'access', 'B', 'n')
    const [fromRouter] = f.run('RTR', 'B1')
    const [fromSwitch] = f.run('B1', 'RTR')
    const index = indexSnapshot(f.snapshot())
    expect(cableCardModel(index, fromRouter)?.network?.id).toBe('B')
    expect(cableCardModel(index, fromSwitch)?.network?.id).toBe('B')
  })

  it('shows the label as the title when there is one, with status and notes', () => {
    const index = indexOf((s) => ({
      ...s,
      links: s.links.map((l) =>
        l.id === 'A01'
          ? {
              ...l,
              label: 'Uplink to panel',
              status: 'testing',
              notes: 'Re-patched',
            }
          : l,
      ),
    }))
    const m = cableCardModel(index, 'A01')!
    expect(m.title).toBe('Uplink to panel')
    expect(m.id).toBe('A01')
    expect(m.status).toBe('Testing')
    expect(m.notes).toBe('Re-patched')
  })

  it('has no notes and a dash for an unset status; an unknown cable has no card', () => {
    const m = cableCardModel(indexOf(), 'A02')!
    expect(m.notes).toBe('')
    expect(m.status).toBe('')
    expect(cableCardModel(indexOf(), 'nope')).toBeUndefined()
  })
})
