import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Snapshot } from '../../shared/types'
import { acceptanceSnapshot } from '../map/acceptanceFixture'
import { campusSnapshot } from '../map/campusFixture'
import { withEndDevices } from '../map/endDeviceFixture'
import { indexSnapshot } from '../map/snapshotIndex'
import { equipmentWalks } from '../map/walks'
import { equipmentDeletePreview, lostWayUp } from './deletePreview'

// Count the full rebuilds: a new index, and the port walks a hierarchy is built from.
vi.mock('../map/snapshotIndex', async (load) => {
  const real = await load<typeof import('../map/snapshotIndex')>()
  return { ...real, indexSnapshot: vi.fn(real.indexSnapshot) }
})
vi.mock('../map/walks', async (load) => {
  const real = await load<typeof import('../map/walks')>()
  return { ...real, equipmentWalks: vi.fn(real.equipmentWalks) }
})
const indexed = vi.mocked(indexSnapshot)
const walked = vi.mocked(equipmentWalks)

/** Installed without these cables: the "after" a stale draft's removal was judged on before. */
const withoutCables = (s: Snapshot, ids: string[]): Snapshot => ({
  ...s,
  links: s.links.filter((l) => !ids.includes(l.id)),
})

/** Every equipment and cable a plan could remove. */
const removals = (s: Snapshot) => [
  ...s.equipment.map((e) => e.id),
  ...s.links.filter((l) => l.kind === 'cable').map((l) => l.id),
]

describe('lostWayUp on a stale draft (no drawn plan)', () => {
  beforeEach(() => {
    indexed.mockClear()
    walked.mockClear()
  })

  it.each([
    ['acceptance', acceptanceSnapshot()],
    ['end devices', withEndDevices()],
    ['campus', campusSnapshot()],
  ])(
    'judges every removal on %s exactly as on Installed rebuilt without its cables',
    (_, s) => {
      const index = indexSnapshot(s)
      for (const id of removals(s)) {
        const cables = index.equipment.has(id)
          ? equipmentDeletePreview(s, index, id)!.cableIds
          : [id]
        expect(lostWayUp(undefined, s, id), id).toEqual(
          lostWayUp(withoutCables(s, cables), s, id),
        )
      }
    },
  )

  it('40 removed cables rebuild no index and walk no port again, line by line', () => {
    const s = campusSnapshot()
    const cables = s.links.filter((l) => l.kind === 'cable').slice(0, 40)
    expect(cables).toHaveLength(40)
    lostWayUp(undefined, s, cables[0].id) // Installed's index and walks, once
    indexed.mockClear()
    walked.mockClear()
    const started = performance.now()
    for (const c of cables) lostWayUp(undefined, s, c.id)
    const elapsed = performance.now() - started
    expect(indexed).not.toHaveBeenCalled()
    expect(walked).not.toHaveBeenCalled()
    expect(elapsed).toBeLessThan(2000)
  })
})
