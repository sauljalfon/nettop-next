import { describe, expect, it } from 'vitest'
import type { Equipment, Snapshot } from '../../shared/types'
import { indexSnapshot } from '../map/snapshotIndex'
import { compactRack, rackElevation } from './elevation'
import { buildInventory, rackEquipment, type Inventory } from './inventory'
import { rackFill } from './rackFill'
import { physicalSnapshot } from './testFixture'

const device = (e: Partial<Equipment> & { id: string }): Equipment => ({
  name: e.id,
  kind: 'switch',
  role: 'access',
  networkId: 'A',
  rackId: 'rack-sm01',
  unit: 8,
  height: 1,
  deviceType: 'server',
  ...e,
})

const withDevices = (list: Equipment[], extra: Partial<Snapshot> = {}) => {
  const s = physicalSnapshot()
  const next: Snapshot = {
    ...s,
    equipment: [...s.equipment, ...list],
    ...extra,
  }
  const index = indexSnapshot(next)
  return { s: next, index, inv: buildInventory(next, index) }
}

const SRV = device({ id: 'SRV-01', unit: 8, half: 'left' })
const WLC = device({
  id: 'WLC-01',
  unit: 8,
  half: 'right',
  deviceType: 'other',
})

describe('a shared unit is one row with two halves', () => {
  it('has SRV-01 on the left and the right half free', () => {
    const { inv } = withDevices([SRV])
    const rows = rackElevation(inv, 'rack-sm01')
    const shared = rows.filter((r) => r.kind === 'shared')
    expect(shared).toHaveLength(1)
    expect(shared[0]).toMatchObject({ kind: 'shared', unit: 8 })
    const row = shared[0] as Extract<(typeof rows)[number], { kind: 'shared' }>
    expect(row.left?.equipmentId).toBe('SRV-01')
    expect(row.right).toBeUndefined()
    // The unit appears once, and the rows still add up to the rack.
    expect(
      rows.reduce(
        (n, r) => n + (r.kind === 'free' || r.kind === 'shared' ? 1 : r.height),
        0,
      ),
    ).toBe(12)
  })

  it('has both sides when two halves share the unit', () => {
    const { inv } = withDevices([SRV, WLC])
    const row = rackElevation(inv, 'rack-sm01').find(
      (r) => r.kind === 'shared',
    ) as Extract<ReturnType<typeof rackElevation>[number], { kind: 'shared' }>
    expect(row.left?.equipmentId).toBe('SRV-01')
    expect(row.right?.equipmentId).toBe('WLC-01')
    expect(row.left).toMatchObject({
      onRoute: false,
      selected: false,
      proposed: false,
      muted: false,
    })
  })

  it('marks the selected half and a proposed half on its own side', () => {
    const { inv } = withDevices([SRV, WLC])
    const row = rackElevation(inv, 'rack-sm01', {
      selectedEquipmentId: 'WLC-01',
      installedIds: new Set(['SRV-01']),
    }).find((r) => r.kind === 'shared') as Extract<
      ReturnType<typeof rackElevation>[number],
      { kind: 'shared' }
    >
    expect(row.left).toMatchObject({ selected: false, proposed: false })
    expect(row.right).toMatchObject({ selected: true, proposed: true })
  })

  it('leaves the full rows as they were', () => {
    const { inv } = withDevices([SRV])
    const plain = rackElevation(
      buildInventory(physicalSnapshot(), indexSnapshot(physicalSnapshot())),
      'rack-sm01',
    )
    const rows = rackElevation(inv, 'rack-sm01')
    expect(rows.filter((r) => r.kind === 'equipment')).toEqual(
      plain.filter((r) => r.kind === 'equipment'),
    )
  })

  it('keeps a shared row in a compact rack', () => {
    const { inv } = withDevices([SRV])
    const compact = compactRack(rackElevation(inv, 'rack-sm01'), true)
    expect(compact.filter((r) => r.kind === 'shared')).toHaveLength(1)
  })
})

const fillOf = (inv: Inventory, rackId: string) =>
  rackFill(inv.racks.get(rackId)!.units, rackEquipment(inv, rackId))

describe('free units count a free half as a half', () => {
  it('reads 11.5 free in a 12 unit rack with one half used', () => {
    const empty = physicalSnapshot()
    const s: Snapshot = {
      ...empty,
      equipment: empty.equipment.filter((e) => e.rackId !== 'rack-core-03'),
    }
    const withHalf: Snapshot = {
      ...s,
      equipment: [
        ...s.equipment,
        device({ id: 'S', rackId: 'rack-core-03', half: 'left' }),
      ],
    }
    const inv = buildInventory(withHalf, indexSnapshot(withHalf))
    const fill = fillOf(inv, 'rack-core-03')
    expect(fill.used).toBe(0.5)
    expect(fill.free).toBe(11.5)
  })

  it('counts two halves of one unit as one unit', () => {
    const { inv } = withDevices([SRV, WLC])
    const before = buildInventory(
      physicalSnapshot(),
      indexSnapshot(physicalSnapshot()),
    )
    expect(fillOf(inv, 'rack-sm01').used).toBe(
      fillOf(before, 'rack-sm01').used + 1,
    )
  })
})

describe('a router of two networks is muted only when none is the chosen one', () => {
  const rtr = device({
    id: 'RTR-01',
    unit: 9,
    deviceType: 'router',
    role: 'backbone',
    networkId: 'A',
  })
  const extras = {
    equipmentNetworks: [{ equipmentId: 'RTR-01', networkId: 'B' }],
  }
  const plainA = device({ id: 'SW-A', unit: 10, deviceType: 'switch' })
  const find = (rows: ReturnType<typeof rackElevation>, id: string) =>
    rows.find((r) => r.kind === 'equipment' && r.equipmentId === id)

  it('is not muted with Network B chosen, nor with A', () => {
    const { inv } = withDevices([rtr, plainA], extras)
    expect(
      find(rackElevation(inv, 'rack-sm01', { networkId: 'B' }), 'RTR-01'),
    ).toMatchObject({ muted: false })
    expect(
      find(rackElevation(inv, 'rack-sm01', { networkId: 'A' }), 'RTR-01'),
    ).toMatchObject({ muted: false })
  })
  it('is muted with a network it is not on, and a plain A switch with B chosen', () => {
    const { inv } = withDevices([rtr, plainA], extras)
    const rows = rackElevation(inv, 'rack-sm01', { networkId: 'B' })
    expect(find(rows, 'SW-A')).toMatchObject({ muted: true })
    expect(
      find(rackElevation(inv, 'rack-sm01', { networkId: 'C' }), 'RTR-01'),
    ).toMatchObject({ muted: true })
  })
})
