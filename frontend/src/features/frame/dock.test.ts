import { describe, expect, it } from 'vitest'
import {
  RAIL,
  RAIL_FOOT,
  close,
  detailsAvailable,
  detailsGone,
  detailsShown,
  dockSession,
  forContext,
  hideDetails,
  initialDock,
  openHistory,
  openTab,
  panelTitle,
  railClick,
  tabTitle,
  type DockState,
} from './dock'

const open = (tab: DockState['tab']): DockState => ({
  open: true,
  tab,
  last: tab,
})

describe('the rail', () => {
  it('is Add, Explore, Details, Changes and Settings at the foot', () => {
    expect(RAIL).toEqual(['add', 'explore', 'details', 'changes'])
    expect(RAIL_FOOT).toEqual(['settings'])
  })
  it('a rail click opens that panel', () => {
    expect(railClick(initialDock, 'explore')).toMatchObject({
      open: true,
      tab: 'explore',
    })
  })
  it('a rail click on the open panel closes it, another switches', () => {
    const once = railClick(initialDock, 'explore')
    expect(railClick(once, 'explore').open).toBe(false)
    expect(railClick(once, 'details')).toMatchObject({
      open: true,
      tab: 'details',
    })
  })
  it('openTab opens and close closes', () => {
    const s = openTab(initialDock, 'changes')
    expect(s).toMatchObject({ open: true, tab: 'changes' })
    expect(close(s).open).toBe(false)
  })
  it('Settings is a panel of its own', () => {
    expect(openTab(initialDock, 'settings')).toMatchObject({
      open: true,
      tab: 'settings',
    })
    expect(panelTitle('settings')).toBe('Settings')
  })
  it('titles are one noun per panel', () => {
    expect(
      RAIL.concat(RAIL_FOOT, 'networks', 'history').map(panelTitle),
    ).toEqual([
      'Add equipment',
      'Explore',
      'Details',
      'Changes',
      'Settings',
      'Networks',
      'History',
    ])
  })
})

describe('one Details panel', () => {
  it('a tree selection then the inspector shows the equipment', () => {
    const tree = detailsShown(initialDock, 'node')
    expect(tree).toMatchObject({ open: true, tab: 'details', details: 'node' })
    const both = detailsShown(tree, 'equipment')
    expect(both).toMatchObject({ tab: 'details', details: 'equipment' })
  })
  it('the inspector then the tree shows the node', () => {
    const s = detailsShown(detailsShown(initialDock, 'equipment'), 'node')
    expect(s.details).toBe('node')
  })
  it('hiding the node while an equipment is still chosen falls back to it, still open', () => {
    const s = detailsShown(detailsShown(initialDock, 'equipment'), 'node')
    expect(hideDetails(s, 'node')).toMatchObject({
      open: true,
      tab: 'details',
      details: 'equipment',
    })
  })
  it('hiding the only kind on Details goes to the last other panel', () => {
    const s = detailsShown(openTab(initialDock, 'explore'), 'node')
    const gone = hideDetails(s, 'node')
    expect(gone).toMatchObject({ open: true, tab: 'explore' })
    expect(gone.details).toBeUndefined()
  })
  it('hiding the only kind with no other panel closes the dock', () => {
    const gone = hideDetails(detailsShown(initialDock, 'node'), 'node')
    expect(gone.open).toBe(false)
    expect(gone.details).toBeUndefined()
  })
  it('hiding a kind while on another panel only drops it', () => {
    const s = openTab(detailsShown(initialDock, 'node'), 'explore')
    expect(hideDetails(s, 'node')).toMatchObject({ open: true, tab: 'explore' })
  })
  it('details gone while on another panel only removes it', () => {
    const s = openTab(detailsShown(initialDock, 'node'), 'explore')
    const gone = detailsGone(s)
    expect(gone).toMatchObject({ open: true, tab: 'explore' })
    expect(gone.details).toBeUndefined()
  })
  it('Details with nothing selected still opens', () => {
    expect(railClick(initialDock, 'details')).toMatchObject({
      open: true,
      tab: 'details',
    })
    expect(tabTitle(railClick(initialDock, 'details'), 'details')).toBe(
      'Details',
    )
  })
})

describe('detailsAvailable', () => {
  it('a node opens a closed dock and keeps another open panel', () => {
    expect(detailsAvailable(initialDock, 'node')).toMatchObject({
      open: true,
      tab: 'details',
      details: 'node',
    })
    const explore = openTab(initialDock, 'explore')
    expect(detailsAvailable(explore, 'node')).toMatchObject({
      open: true,
      tab: 'explore',
      details: 'node',
    })
  })
  it('an equipment never opens the dock by itself', () => {
    expect(detailsAvailable(initialDock, 'equipment')).toMatchObject({
      open: false,
      details: 'equipment',
    })
  })
  it('a node does not take Details from the equipment on screen', () => {
    const on = detailsShown(initialDock, 'equipment')
    expect(detailsAvailable(on, 'node').details).toBe('equipment')
  })
  it('already there: nothing changes', () => {
    const there = detailsShown(initialDock, 'node')
    expect(detailsAvailable(there, 'node')).toBe(there)
  })
})

describe('context and History', () => {
  it('Installed turns Add into Changes', () => {
    expect(forContext(open('add'), false)).toMatchObject({
      open: true,
      tab: 'changes',
    })
    expect(forContext(open('add'), true).tab).toBe('add')
  })
  it('History opens for one equipment and is never what leaving Details returns to', () => {
    const s = openHistory(open('details'), 'edge-17')
    expect(s).toMatchObject({
      open: true,
      tab: 'history',
      historyFor: 'edge-17',
    })
    const d = detailsShown(openHistory(initialDock, 'edge-17'), 'node')
    expect(hideDetails(d, 'node').open).toBe(false)
  })
})

describe('dockSession', () => {
  it('notifies, and sends Add to Changes outside a plan', () => {
    dockSession.reset()
    let calls = 0
    const off = dockSession.subscribe(() => calls++)
    dockSession.rail('add')
    expect(dockSession.get()).toMatchObject({ open: true, tab: 'changes' })
    dockSession.setPlanned(true)
    dockSession.open('add')
    expect(dockSession.get().tab).toBe('add')
    dockSession.setPlanned(false)
    expect(dockSession.get().tab).toBe('changes')
    dockSession.close()
    expect(dockSession.get().open).toBe(false)
    expect(calls).toBeGreaterThan(3)
    off()
  })

  it('closeDetails calls the shown kind’s close and goes to the last other panel', () => {
    dockSession.reset()
    dockSession.rail('explore')
    let closed = 0
    dockSession.setDetailsCloser('node', () => {
      closed++
      dockSession.hideDetails('node')
    })
    dockSession.showDetails('node')
    dockSession.closeDetails()
    expect(closed).toBe(1)
    expect(dockSession.get()).toMatchObject({ open: true, tab: 'explore' })
    dockSession.reset()
  })

  it('closeDetails on the equipment’s card closes the dock even with another panel before it', () => {
    dockSession.reset()
    dockSession.rail('explore')
    dockSession.showDetails('equipment')
    dockSession.closeDetails()
    expect(dockSession.get().open).toBe(false)
    dockSession.reset()
  })
})
