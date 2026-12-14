import { describe, expect, it } from 'vitest'
import type { Equipment, Snapshot } from '../../shared/types'
import { piecesText } from '../../shared/textPieces'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { networksForm } from './networksModel'

// A small snapshot of its own: the fixture plus Network C, an installed RTR-01
// on Networks A and B, and FW-01 on Network A (made up for this test).
const base = acceptanceSnapshot()
const device = (
  id: string,
  name: string,
  deviceType: Equipment['deviceType'],
  unit: number,
): Equipment => ({
  id,
  name,
  kind: 'switch',
  role: 'backbone',
  deviceType,
  networkId: 'A',
  rackId: base.racks[0].id,
  unit,
  height: 1,
})
const snapshot: Snapshot = {
  ...base,
  networks: [
    ...base.networks,
    { id: 'C', name: 'Network C', color: '#16834b' },
  ],
  equipment: [
    ...base.equipment,
    device('rtr-01', 'RTR-01', 'router', 40),
    device('fw-01', 'FW-01', 'firewall', 41),
  ],
  equipmentNetworks: [{ equipmentId: 'rtr-01', networkId: 'B' }],
}
const index = indexSnapshot(snapshot)
const form = (id: string, ticked: string[]) =>
  networksForm(snapshot, index, id, new Set(ticked))

describe('networksForm', () => {
  it('reads the router by its type and name, in the dialog copy', () => {
    const f = form('rtr-01', ['A', 'B'])
    expect(piecesText(f.title)).toBe('Networks of RTR-01')
    expect(f.title).toContainEqual({ name: 'RTR-01' })
    expect(piecesText(f.intro)).toBe(
      "Router RTR-01 is on the tree of each network ticked, at the top. It keeps the router's ports and cables, and goes into this plan's Changes.",
    )
    expect(f.intro).toContainEqual({ name: 'RTR-01' })
  })

  it('says Firewall and firewall’s for a firewall', () => {
    const f = form('fw-01', ['A'])
    expect(piecesText(f.title)).toBe('Networks of FW-01')
    expect(piecesText(f.intro)).toBe(
      "Firewall FW-01 is on the tree of each network ticked, at the top. It keeps the firewall's ports and cables, and goes into this plan's Changes.",
    )
  })

  it('with nothing ticked: the error, and it cannot be saved', () => {
    const f = form('rtr-01', [])
    expect(f.error).toBe('Tick at least one network.')
    expect(f.canSave).toBe(false)
    expect(f.command).toBeUndefined()
  })

  it('with the ticks unchanged: no error, and it cannot be saved', () => {
    const f = form('rtr-01', ['B', 'A'])
    expect(f.error).toBeUndefined()
    expect(f.canSave).toBe(false)
    expect(f.command).toBeUndefined()
  })

  it('A and C: the set_networks command, in the snapshot’s network order', () => {
    const f = form('rtr-01', ['C', 'A'])
    expect(f.error).toBeUndefined()
    expect(f.canSave).toBe(true)
    expect(f.command).toEqual({
      type: 'set_networks',
      target: { id: 'rtr-01' },
      networkIds: ['A', 'C'],
    })
  })

  it('offers nothing for a device that is not a router or firewall', () => {
    const f = form('edge-17', ['A', 'B'])
    expect(f.canSave).toBe(false)
    expect(f.command).toBeUndefined()
  })
})
