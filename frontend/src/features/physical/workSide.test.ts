import { describe, expect, it } from 'vitest'
import { NARROW_WORK_PX, cardShown, sideOnDemand } from './workSide'

describe('the side column on demand at the rack level (the owner, 2026-12-14)', () => {
  it('is on demand only where asked and only in the narrow layout (the container query’s 1080px, inclusive)', () => {
    expect(NARROW_WORK_PX).toBe(1080)
    expect(sideOnDemand(true, 844)).toBe(true)
    expect(sideOnDemand(true, 1080)).toBe(true)
    expect(sideOnDemand(true, 1081)).toBe(false)
    // The equipment page keeps D50's column under the face.
    expect(sideOnDemand(false, 844)).toBe(false)
    // Not measured yet: beside, as the wide layout.
    expect(sideOnDemand(true, undefined)).toBe(false)
  })

  it('shows the jack card for the selected jack unless it was closed, and a jack chosen again opens it', () => {
    expect(cardShown(undefined, undefined)).toBe(false)
    expect(cardShown('edge-17:p1', undefined)).toBe(true)
    expect(cardShown('edge-17:p1', 'edge-17:p1')).toBe(false)
    // Another jack (a click, Go to peer, the other side) opens its card.
    expect(cardShown('edge-17:p2', 'edge-17:p1')).toBe(true)
  })
})
