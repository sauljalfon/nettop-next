import { describe, expect, it } from 'vitest'
import { buildAddress } from './appAddress'

const base = {
  view: 'conceptual' as const,
  plan: undefined,
  mapNetworkId: 'm',
  networkId: 'h',
  selection: undefined,
  place: { level: 'sites' as const },
  rackOf: () => undefined,
  list: 'ports' as const,
}

describe('buildAddress', () => {
  it("writes the map with the map's network", () => {
    expect(buildAddress(base)).toEqual({ view: 'map', net: 'm' })
  })
  it("writes Physical with the header's network and the place", () => {
    expect(
      buildAddress({
        ...base,
        view: 'physical',
        place: { level: 'rack', rackId: 'r1' },
      }),
    ).toEqual({
      view: 'physical',
      net: 'h',
      place: { level: 'rack', id: 'r1' },
    })
  })
  it('writes the plan, the selected equipment and the Inventory list', () => {
    expect(
      buildAddress({
        ...base,
        view: 'inventory',
        plan: 'p',
        networkId: undefined,
        selection: { kind: 'equipment', id: 'e1' },
      }),
    ).toEqual({ view: 'inventory', plan: 'p', sel: 'e1', list: 'ports' })
  })
  it('writes no selection for a card', () => {
    expect(
      buildAddress({
        ...base,
        selection: { kind: 'card', networkId: 'n', key: 'k' },
      }),
    ).toEqual({ view: 'map', net: 'm' })
  })
})

describe('buildAddress with an account page', () => {
  it('names the page as the view, keeps the plan, and nothing of the view under it', () => {
    for (const page of ['requests', 'users', 'audit'] as const)
      expect(
        buildAddress({
          ...base,
          view: 'physical',
          plan: 'p',
          place: { level: 'rack', rackId: 'r1' },
          page,
        }),
      ).toEqual({ view: page, plan: 'p' })
  })
})

describe('buildAddress with the Device models page', () => {
  it('names the page as the view, keeps the plan, and nothing of the view under it', () => {
    expect(
      buildAddress({
        ...base,
        view: 'physical',
        plan: 'p',
        place: { level: 'rack', rackId: 'r1' },
        page: 'models',
      }),
    ).toEqual({ view: 'models', plan: 'p' })
    expect(buildAddress({ ...base, page: 'models' })).toEqual({
      view: 'models',
    })
  })
})

describe('buildAddress: Review (4c, R9)', () => {
  it('writes view=review with the plan, over the view it came from', () => {
    expect(buildAddress({ ...base, review: true, plan: 'p1' })).toEqual({
      view: 'review',
      plan: 'p1',
      net: 'm',
    })
  })
  it('with no plan it writes the view under it', () => {
    expect(buildAddress({ ...base, review: true })).toEqual({
      view: 'map',
      net: 'm',
    })
  })
})
