import { useSyncExternalStore } from 'react'

/** The dock's panels. The rail draws `RAIL` and `RAIL_FOOT`; Networks and History open from elsewhere. */
export type DockTab =
  | 'details'
  | 'explore'
  | 'add'
  | 'changes'
  | 'networks'
  | 'history'
  | 'settings'

/** What Details can show: the tree's node (or device), or the equipment's card. */
export type DetailsKind = 'node' | 'equipment'

export const RAIL: readonly DockTab[] = ['add', 'explore', 'details', 'changes']
export const RAIL_FOOT: readonly DockTab[] = ['settings']

export interface DockState {
  open: boolean
  tab: DockTab
  /** What Details shows: the kind chosen last. A jack on an equipment page never adds a panel (D50). */
  details?: DetailsKind
  /** The kinds that have something selected right now. */
  have?: readonly DetailsKind[]
  /** The last panel other than details, networks and history that was open, for leaving Details. */
  last?: DockTab
  /** The equipment whose History is open (set while `tab` is `history`). */
  historyFor?: string
}

export const initialDock: DockState = { open: false, tab: 'details' }

const remember = (s: DockState, tab: DockTab): DockTab | undefined =>
  tab === 'details' || tab === 'networks' || tab === 'history' ? s.last : tab

const without = (have: readonly DetailsKind[] | undefined, kind: DetailsKind) =>
  (have ?? []).filter((k) => k !== kind)
const withKind = (
  have: readonly DetailsKind[] | undefined,
  kind: DetailsKind,
) => [...without(have, kind), kind]

/** Opens on that panel (Details shows the kind chosen last, else one that has a selection). */
export function openTab(s: DockState, tab: DockTab): DockState {
  const details = tab === 'details' ? (s.details ?? s.have?.[0]) : s.details
  return { ...s, open: true, tab, details, last: remember(s, tab) }
}

/** The History of one equipment (the equipment page's ⋯ menu): it exists only while it is open. */
export function openHistory(s: DockState, equipmentId: string): DockState {
  return { ...openTab(s, 'history'), historyFor: equipmentId }
}

/** The same rail button again closes; another switches the panel. */
export function railClick(s: DockState, tab: DockTab): DockState {
  return s.open && s.tab === tab ? close(s) : openTab(s, tab)
}

export function close(s: DockState): DockState {
  return { ...s, open: false }
}

/** Something was chosen in the view (a click on the tree, Explore's choice): the dock opens on Details with that kind. */
export function detailsShown(s: DockState, kind: DetailsKind): DockState {
  return {
    ...s,
    open: true,
    tab: 'details',
    details: kind,
    have: withKind(s.have, kind),
  }
}

/**
 * A selection exists that did not come from a click in the view (Show on map, a deep
 * link, the equipment itself): the kind is there. The tree's node opens a closed dock
 * and becomes what Details shows unless Details is on screen with the other kind; the
 * equipment never opens the dock by itself.
 */
export function detailsAvailable(s: DockState, kind: DetailsKind): DockState {
  const have = withKind(s.have, kind)
  if (kind === 'equipment') {
    return s.details
      ? s.have?.includes(kind)
        ? s
        : { ...s, have }
      : { ...s, have, details: kind }
  }
  if (!s.open) return detailsShown(s, kind)
  if (s.tab === 'details' && s.details && s.details !== kind)
    return { ...s, have }
  return s.details === kind && s.have?.includes(kind)
    ? s
    : { ...s, have, details: kind }
}

/** Leaves the Details panel for the last other panel, else closes. */
export function leaveDetails(s: DockState): DockState {
  if (s.tab !== 'details') return s
  if (s.last && s.last !== 'details') return { ...s, tab: s.last }
  return { ...s, open: false }
}

/** A kind has nothing selected any more: Details falls back to the other kind if it still has one, else it goes (to the last other panel, else the dock closes). */
export function hideDetails(s: DockState, kind: DetailsKind): DockState {
  const have = without(s.have, kind)
  if (s.details !== kind) return s.have?.includes(kind) ? { ...s, have } : s
  const other = have[0]
  if (other) return { ...s, have, details: other }
  return detailsGone({ ...s, have })
}

/** The selection is gone: Details has nothing; on it, the dock goes to the last other panel, else closes. */
export function detailsGone(s: DockState): DockState {
  const { details: _gone, ...rest } = s
  void _gone
  if (s.tab !== 'details') return rest
  if (s.last && s.last !== 'details') return { ...rest, tab: s.last }
  return { ...rest, open: false, tab: initialDock.tab }
}

/** Add exists only in a plan: in Installed it becomes Changes. */
export function forContext(s: DockState, planned: boolean): DockState {
  if (planned) return s
  return {
    ...s,
    tab: s.tab === 'add' ? 'changes' : s.tab,
    last: s.last === 'add' ? 'changes' : s.last,
  }
}

/** The panel's title (its heading), unless the panel passes its own (Details: the selected name). */
export function panelTitle(tab: DockTab): string {
  const titles: Record<DockTab, string> = {
    details: 'Details',
    explore: 'Explore',
    add: 'Add equipment',
    changes: 'Changes',
    networks: 'Networks',
    history: 'History',
    settings: 'Settings',
  }
  return titles[tab]
}

/** The rail's caption under the icon. */
export function railCaption(tab: DockTab): string {
  const captions: Record<DockTab, string> = {
    details: 'Details',
    explore: 'Explore',
    add: 'Add',
    changes: 'Changes',
    networks: 'Networks',
    history: 'History',
    settings: 'Settings',
  }
  return captions[tab]
}

/** The dock's accessible name for the open panel. */
export function tabTitle(s: DockState, tab: DockTab): string {
  if (tab === 'details')
    return s.details === 'node'
      ? 'Node details'
      : s.details === 'equipment'
        ? 'Equipment inspector'
        : 'Details'
  const titles: Record<Exclude<DockTab, 'details'>, string> = {
    explore: 'Explore infrastructure',
    add: 'Equipment library',
    changes: 'Changes & plans',
    networks: 'Manage networks',
    history: 'Equipment history',
    settings: 'Settings',
  }
  return titles[tab]
}

/** The line under the title; one plain line per panel. */
export const TAB_SUBTITLES: Partial<Record<DockTab, string>> = {
  explore: 'Site → node → rack → equipment',
  add: 'Drag onto a free unit, or click an item and then a unit.',
  changes: 'Proposals stay separate from installed infrastructure',
  networks: 'Networks are shared by every view.',
}

/** Details with nothing selected. */
export const DETAILS_EMPTY =
  'Select a node on the map or any equipment to see it here.'

type Listener = () => void

/** Session-only store of the dock, outside React like `mapSession`: never persisted, never fed to traversal. */
function createDockSession() {
  let state: DockState = initialDock
  let planned = false
  /** What the feature that shows each kind does for the × and Esc (clear its selection). */
  const closers = new Map<DetailsKind, () => void>()
  const listeners = new Set<Listener>()
  const set = (next: DockState) => {
    if (next === state) return
    state = next
    listeners.forEach((l) => l())
  }
  const guard = (tab: DockTab): DockTab =>
    tab === 'add' && !planned ? 'changes' : tab
  return {
    subscribe(listener: Listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    get: () => state,
    rail: (tab: DockTab) => set(railClick(state, guard(tab))),
    open: (tab: DockTab) => set(openTab(state, guard(tab))),
    /** The equipment page's ⋯ History: the tab opens on that equipment. */
    openHistory: (equipmentId: string) => set(openHistory(state, equipmentId)),
    close: () => set(close(state)),
    showDetails: (kind: DetailsKind) => set(detailsShown(state, kind)),
    /** Selected from elsewhere: the kind is there, the dock keeps its panel (a node opens a closed dock). */
    availableDetails: (kind: DetailsKind) => set(detailsAvailable(state, kind)),
    hideDetails: (kind: DetailsKind) => set(hideDetails(state, kind)),
    /** The feature that shows a kind registers its close (the tree's clear); pass undefined to drop it. */
    setDetailsCloser(kind: DetailsKind, fn: (() => void) | undefined) {
      if (fn) closers.set(kind, fn)
      else closers.delete(kind)
    },
    /** The × (or Esc) on Details: the shown kind's own close (the tree clears its selection), then the panel goes. */
    closeDetails() {
      const kind = state.details
      // The tree's node goes back to the panel before it; the equipment's card just closes the dock.
      set(kind === 'node' ? leaveDetails(state) : close(state))
      if (kind) closers.get(kind)?.()
    },
    setPlanned(next: boolean) {
      planned = next
      set(forContext(state, next))
    },
    /** For tests. */
    reset() {
      planned = false
      closers.clear()
      set(initialDock)
    },
  }
}

export const dockSession = createDockSession()

export function useDock(): DockState {
  return useSyncExternalStore(dockSession.subscribe, dockSession.get)
}
