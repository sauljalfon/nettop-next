import { describe, expect, it } from 'vitest'
import { cableCardModel } from './cableRows'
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
