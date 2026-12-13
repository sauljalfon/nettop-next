import { describe, expect, it } from 'vitest'
import type { Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { jackLabel, sideText } from './patching'

const base = acceptanceSnapshot()
const snapshot: Snapshot = {
  ...base,
  equipment: [
    ...base.equipment,
    {
      id: 'LC-01',
      name: 'LC-01',
      kind: 'panel',
      role: 'passive',
      deviceType: 'lancast',
      rackId: base.racks[0].id,
      unit: 7,
      height: 1,
    },
  ],
  endpoints: [
    ...base.endpoints,
    {
      id: 'LC-01:1:f',
      equipmentId: 'LC-01',
      label: '1 front',
      position: 1,
      side: 'front',
    },
    {
      id: 'LC-01:1:r',
      equipmentId: 'LC-01',
      label: '1 rear',
      position: 1,
      side: 'rear',
    },
  ],
}
const index = indexSnapshot(snapshot)

describe('patching names a Lancast’s sides by their medium', () => {
  it('has the side text of a far target', () => {
    expect(sideText(index, 'LC-01', 'front')).toBe('Front · copper')
    expect(sideText(index, 'LC-01', 'rear')).toBe('Rear · fiber')
    expect(sideText(index, 'PANEL-A', 'front')).toBe('Front')
  })
  it('has it in a jack’s label by pigtails, and the stored label by pairs', () => {
    const jack = index.lookup.endpoints.get('LC-01:1:f')!
    expect(jackLabel(index, jack, 'pigtails')).toBe('1,2 · Front · copper')
    expect(jackLabel(index, jack, 'pairs')).toBe('1 front')
  })
})
