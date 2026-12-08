import { describe, expect, it, vi } from 'vitest'
import { chosenUnit, createPhysicalSession } from './physicalSession'
import { SITES, type PhysicalLocation } from './location'

const site: PhysicalLocation = { level: 'site', siteId: 'site-main' }
const node: PhysicalLocation = {
  level: 'node',
  siteId: 'site-main',
  nodeId: 'node-sm',
}

describe('PHY-01 the physical session keeps location and history outside the Workspace', () => {
  it('starts at Sites with no history', () => {
    const s = createPhysicalSession()
    expect(s.location()).toEqual(SITES)
    expect(s.history().back).toHaveLength(0)
  })

  it('navigate pushes and back restores the exact location', () => {
    const s = createPhysicalSession()
    s.navigate(site)
    s.navigate(node)
    expect(s.location()).toEqual(node)
    expect(s.history().back).toHaveLength(2)
    s.back()
    expect(s.location()).toEqual(site)
    s.back()
    expect(s.location()).toEqual(SITES)
    s.back()
    expect(s.location()).toEqual(SITES)
  })

  it('replace swaps the location without growing the history', () => {
    const s = createPhysicalSession()
    s.navigate(site)
    s.replace(node)
    expect(s.location()).toEqual(node)
    expect(s.history().back).toHaveLength(1)
    s.back()
    expect(s.location()).toEqual(SITES)
  })

  it('notifies subscribers on a change and not on a no-op', () => {
    const s = createPhysicalSession()
    const listener = vi.fn()
    const off = s.subscribe(listener)
    s.navigate(site)
    expect(listener).toHaveBeenCalledTimes(1)
    s.navigate({ ...site })
    s.back()
    s.back() // nothing left to go back to
    expect(listener).toHaveBeenCalledTimes(2)
    off()
    s.navigate(node)
    expect(listener).toHaveBeenCalledTimes(2)
  })

  it('returns a new history object on each change (a store snapshot)', () => {
    const s = createPhysicalSession()
    const before = s.history()
    expect(s.history()).toBe(before)
    s.navigate(site)
    expect(s.history()).not.toBe(before)
  })

  it('keeps separate sessions apart', () => {
    const a = createPhysicalSession()
    const b = createPhysicalSession()
    a.navigate(site)
    expect(b.location()).toEqual(SITES)
  })
})

describe('a site screen fits once per site per session', () => {
  it('needs a fit until it is marked, per site', () => {
    const s = createPhysicalSession()
    expect(s.needsFit('site-main')).toBe(true)
    s.markFitted('site-main')
    expect(s.needsFit('site-main')).toBe(false)
    expect(s.needsFit('site-dr')).toBe(true)
  })

  it('a layout reset asks for one more fit of that site only', () => {
    const s = createPhysicalSession()
    s.markFitted('site-main')
    s.markFitted('site-dr')
    s.requestRefit('site-main')
    expect(s.needsFit('site-main')).toBe(true)
    expect(s.needsFit('site-dr')).toBe(false)
  })
})

describe('a site screen remembers its viewport for the session', () => {
  it('keeps one viewport per site, never persisted', () => {
    const s = createPhysicalSession()
    expect(s.viewport('site-main')).toBeUndefined()
    s.setViewport('site-main', { x: 1, y: 2, zoom: 0.5 })
    expect(s.viewport('site-main')).toEqual({ x: 1, y: 2, zoom: 0.5 })
    expect(s.viewport('site-dr')).toBeUndefined()
  })

  it('a refit request forgets that site’s viewport only', () => {
    const s = createPhysicalSession()
    s.setViewport('site-main', { x: 1, y: 2, zoom: 1 })
    s.setViewport('site-dr', { x: 3, y: 4, zoom: 1 })
    s.requestRefit('site-main')
    expect(s.viewport('site-main')).toBeUndefined()
    expect(s.viewport('site-dr')).toEqual({ x: 3, y: 4, zoom: 1 })
  })
})

describe('D50 the rack level keeps its chosen unit and jack per rack, session-only', () => {
  const rows = [
    { kind: 'equipment' as const, equipmentId: 'rack-item' },
    { kind: 'free' as const, unit: 11 },
    { kind: 'equipment' as const, equipmentId: 'agg-03' },
    { kind: 'equipment' as const, equipmentId: 'hdf-02' },
  ]

  it('starts empty and notifies when a unit is chosen', () => {
    const s = createPhysicalSession()
    expect(s.rackView('r1')).toEqual({})
    const listener = vi.fn()
    s.subscribe(listener)
    s.chooseUnit('r1', 'agg-03')
    expect(s.rackView('r1')).toEqual({ equipmentId: 'agg-03' })
    expect(listener).toHaveBeenCalledTimes(1)
    s.chooseUnit('r1', 'agg-03')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('keeps the choice and the jack per rack, and a new unit drops the jack', () => {
    const s = createPhysicalSession()
    s.chooseUnit('r1', 'agg-03')
    s.selectJack('r1', 'agg-03:p1')
    s.chooseUnit('r2', 'hdf-02')
    expect(s.rackView('r1')).toEqual({
      equipmentId: 'agg-03',
      endpointId: 'agg-03:p1',
    })
    expect(s.rackView('r2')).toEqual({ equipmentId: 'hdf-02' })
    s.chooseUnit('r1', 'agg-03') // the same unit keeps its jack
    expect(s.rackView('r1').endpointId).toBe('agg-03:p1')
    s.chooseUnit('r1', 'hdf-02')
    expect(s.rackView('r1')).toEqual({ equipmentId: 'hdf-02' })
    s.selectJack('r1', undefined)
    expect(s.rackView('r1')).toEqual({ equipmentId: 'hdf-02' })
  })

  it('D52 no unit is chosen unless one was clicked; a choice that left the rack is none', () => {
    expect(chosenUnit({}, rows)).toBeUndefined()
    expect(chosenUnit({ equipmentId: 'hdf-02' }, rows)).toBe('hdf-02')
    // A rack item can be chosen (it shows "No ports").
    expect(chosenUnit({ equipmentId: 'rack-item' }, rows)).toBe('rack-item')
    expect(chosenUnit({ equipmentId: 'gone' }, rows)).toBeUndefined()
    expect(chosenUnit({}, [{ kind: 'free' as const, unit: 1 }])).toBeUndefined()
  })

  it('D52 a click on empty space or Esc clears the unit and its jack', () => {
    const s = createPhysicalSession()
    const listener = vi.fn()
    s.chooseUnit('r1', 'agg-03')
    s.selectJack('r1', 'agg-03:p1')
    s.subscribe(listener)
    s.clearUnit('r1')
    expect(s.rackView('r1')).toEqual({})
    expect(listener).toHaveBeenCalledTimes(1)
    s.clearUnit('r1') // nothing to clear: no notification
    s.clearUnit('never-seen')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('D52 opening a rack by navigating shows only the rack; Back keeps the unit', () => {
    const s = createPhysicalSession()
    const rack: PhysicalLocation = {
      level: 'rack',
      siteId: 'site-main',
      nodeId: 'node-sm',
      rackId: 'r1',
    }
    const page: PhysicalLocation = {
      ...rack,
      level: 'equipment',
      equipmentId: 'agg-03',
    }
    s.chooseUnit('r1', 'agg-03')
    s.navigate(rack) // a breadcrumb, Explore or a search
    expect(s.rackView('r1')).toEqual({})
    // The node level's block click: navigate, then choose.
    s.chooseUnit('r1', 'agg-03')
    s.navigate(page)
    s.back()
    expect(s.location()).toEqual(rack)
    expect(s.rackView('r1')).toEqual({ equipmentId: 'agg-03' })
  })
})

describe('AD-02 restore makes the browser and the app agree', () => {
  it('restoring the Back target is back()', () => {
    const s = createPhysicalSession()
    s.navigate(site)
    s.navigate(node)
    s.restore(site)
    expect(s.location()).toEqual(site)
    expect(s.history().back).toEqual([SITES])
  })

  it('restoring anywhere else is a navigation: the app’s Back then shows where it was', () => {
    const s = createPhysicalSession()
    s.navigate(site)
    s.restore(node)
    expect(s.location()).toEqual(node)
    expect(s.history().back).toEqual([SITES, site])
    s.back()
    expect(s.location()).toEqual(site)
  })

  it('rack A, rack B, browser Back, Forward: the app’s Back shows A', () => {
    const s = createPhysicalSession()
    const a = { level: 'rack' as const, rackId: 'A' }
    const b = { level: 'rack' as const, rackId: 'B' }
    s.navigate(a)
    s.navigate(b)
    s.restore(a)
    s.restore(b)
    expect(s.location()).toEqual(b)
    s.back()
    expect(s.location()).toEqual(a)
  })

  it('restoring where we already are changes nothing', () => {
    const s = createPhysicalSession()
    s.navigate(site)
    const before = s.history()
    s.restore(site)
    expect(s.history()).toBe(before)
  })
})

describe('FD-02 a cable asked for by Find is taken once', () => {
  it('asking tells subscribers, and any navigation drops a request still waiting', () => {
    const s = createPhysicalSession()
    let told = 0
    s.subscribe(() => told++)
    s.requestCable('A03')
    expect(told).toBe(1)
    s.navigate(site)
    expect(s.takeCable('A03')).toBe(false)
    s.requestCable('A03')
    s.back()
    expect(s.takeCable('A03')).toBe(false)
  })

  it('takeCable answers true once, and only for the cable asked for', () => {
    const s = createPhysicalSession()
    s.requestCable('A03')
    expect(s.takeCable('A04')).toBe(false)
    expect(s.takeCable('A03')).toBe(true)
    expect(s.takeCable('A03')).toBe(false)
  })
})
