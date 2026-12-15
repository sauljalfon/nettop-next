import { describe, expect, it } from 'vitest'
import { pageTitle, placeName } from './pageTitle'

describe('pageTitle', () => {
  it('names the place, the view and the plan', () => {
    expect(
      pageTitle({
        place: [{ name: 'EDGE-17' }],
        view: 'Physical',
        planName: 'Expansion',
      }),
    ).toBe('EDGE-17 · Physical · Plan “Expansion” — Net-Top')
  })
  it('names Review and its plan (4c, R9)', () => {
    expect(pageTitle({ view: 'Review', planName: 'Expansion' })).toBe(
      'Review · Plan “Expansion” — Net-Top',
    )
  })
  it('is the view alone without a place', () => {
    expect(pageTitle({ view: 'Map' })).toBe('Map — Net-Top')
  })
  it('starts with DEV or TEST in a development environment', () => {
    expect(pageTitle({ view: 'Map', env: 'DEV' })).toBe('DEV · Map — Net-Top')
    expect(pageTitle({ view: 'Map', env: 'TEST' })).toBe('TEST · Map — Net-Top')
  })
  it('passes a Hebrew name through unchanged', () => {
    expect(
      pageTitle({ place: [{ text: 'אולם-מזרחי 3' }], view: 'Physical' }),
    ).toBe('אולם-מזרחי 3 · Physical — Net-Top')
  })
})

describe('placeName', () => {
  const snapshot = {
    sites: [{ id: 's1', name: 'Campus' }],
    nodes: [],
    racks: [{ id: 'r1', name: 'Rack A03' }],
    equipment: [{ id: 'e1', name: 'EDGE-17' }],
  }
  it('is the deepest object shown', () => {
    expect(
      placeName(snapshot, { level: 'equipment', equipmentId: 'e1' }),
    ).toEqual([{ name: 'EDGE-17' }])
    expect(placeName(snapshot, { level: 'rack', rackId: 'r1' })).toEqual([
      { name: 'Rack A03' },
    ])
  })
  it('is nothing at Sites or when the object is gone', () => {
    expect(placeName(snapshot, { level: 'sites' })).toBeUndefined()
    expect(
      placeName(snapshot, { level: 'equipment', equipmentId: 'x' }),
    ).toBeUndefined()
  })
})
