import { expect, it } from 'vitest'
import type { Equipment, Plan, Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { physicalSnapshot } from '../physical/testFixture'
import { planSummary } from './summary'

const base = acceptanceSnapshot()
const rackOf = (name: string) => base.racks.find((r) => r.name === name)!.id
const a03 = rackOf('Rack A03')
const core03 = rackOf('Rack Core 03')

const srv: Equipment = {
  id: 'srv-01',
  name: 'SRV-01',
  kind: 'switch',
  role: 'access',
  deviceType: 'server',
  networkId: base.networks[0].id,
  rackId: a03,
  unit: 5,
  height: 1,
  half: 'left',
}
const empty: Plan = {
  id: 'plan-1',
  name: 'P',
  baseRevision: 'b',
  revision: '1',
  status: 'draft',
  equipment: [],
  subpanels: [],
  endpoints: [],
  links: [],
}

it('an added half device reads its side in the Changes line', () => {
  const lines = planSummary({ ...empty, equipment: [srv] }, base)
  expect(lines.find((l) => l.key === 'add_equipment:srv-01')?.text).toContain(
    'Rack A03 U5 left',
  )
})

it('a move of a half device reads its side from and to, in one style', () => {
  const installed: Snapshot = { ...base, equipment: [...base.equipment, srv] }
  const lines = planSummary(
    {
      ...empty,
      placements: [
        { equipmentId: 'srv-01', rackId: core03, unit: 3, half: 'left' },
      ],
    },
    installed,
  )
  expect(lines.find((l) => l.key === 'place_equipment:srv-01')?.text).toBe(
    'SRV-01 · Rack A03 U5 left → Rack Core 03 U3 left',
  )
})

it('a move of a tall device reads the same range form from and to', () => {
  const phys = physicalSnapshot()
  const rack = (name: string) => phys.racks.find((r) => r.name === name)!.id
  const lines = planSummary(
    {
      ...empty,
      placements: [
        { equipmentId: 'HDF-02', rackId: rack('Rack Core 03'), unit: 3 },
      ],
    },
    phys,
  )
  expect(lines.find((l) => l.key === 'place_equipment:HDF-02')?.text).toBe(
    'HDF-02 · Rack Core 01 U4–6 → Rack Core 03 U3–5',
  )
})
