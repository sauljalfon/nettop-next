import type { ElevationRow } from './elevation'
import { historyReducer, initialHistory, type PhysicalHistory } from './history'
import { sameLocation, type PhysicalLocation } from './location'
import type { Viewport } from '../map/mapSession'

/**
 * Session-only state of the physical explorer: where it is, where Back goes,
 * and which site screens have been fitted. It lives outside the Workspace (like
 * mapSession), so switching Installed/Plan or the view keeps it, and nothing
 * here is persisted: a reload starts at Sites.
 */
export interface PhysicalSession {
  /** Replaced on every change, so it works as a store snapshot. */
  history(): PhysicalHistory
  location(): PhysicalLocation
  /**
   * Opening a rack (a crumb, Explore, a search, the node level) shows the rack
   * alone, so it forgets that rack's chosen unit (D52); `back` keeps it.
   */
  navigate(to: PhysicalLocation): void
  /** Replaces the current location without a history entry. */
  replace(to: PhysicalLocation): void
  back(): void
  /**
   * The browser's Back or Forward arrived at this place: when it is the Back
   * target this is `back()`, so the app's ← Back and the browser agree;
   * otherwise it navigates (Forward, or Back past several places), so ← Back
   * then shows the place the app was at.
   */
  restore(to: PhysicalLocation): void
  /** True until the site's screen has been fitted: it fits once per session. */
  needsFit(siteId: string): boolean
  markFitted(siteId: string): void
  /** A layout reset asks for one more fit of that site. */
  requestRefit(siteId: string): void
  /** The pan and zoom last used on a site's screen; absent until recorded. */
  viewport(siteId: string): Viewport | undefined
  setViewport(siteId: string, viewport: Viewport): void
  /** The rack level's chosen unit and its selected jack; replaced on every change (a store snapshot). */
  rackView(rackId: string): RackView
  /** Choosing another unit drops the jack; the same unit keeps it. */
  chooseUnit(rackId: string, equipmentId: string): void
  /** Back to the rack alone (D52): a click on its empty space or Esc. */
  clearUnit(rackId: string): void
  selectJack(rackId: string, endpointId: string | undefined): void
  /** Show on the equipment page that equipment's Edit details open (INV-26). */
  requestEdit(equipmentId: string): void
  /** Whether Edit details was asked for on this equipment's page. */
  wantsEdit(equipmentId: string): boolean
  /** True once for the equipment asked for; the request is then spent. */
  takeEdit(equipmentId: string): boolean
  /**
   * Show the card of this cable on the page that opens or is open (Find, D57): the
   * subscribers are told. Any navigation drops a request nobody took.
   */
  requestCable(cableId: string): void
  /** True once for the cable asked for; the request is then spent. */
  takeCable(cableId: string): boolean
  subscribe(listener: () => void): () => void
}

/** What the rack level shows beside the rack: absent until something is chosen. */
export interface RackView {
  equipmentId?: string
  endpointId?: string
}

const NO_VIEW: RackView = {}

/**
 * The unit the rack level shows beside the rack (D52): the one that was clicked,
 * while it is still in the rack; none otherwise. A rack item can be chosen (it
 * shows "No ports").
 */
export function chosenUnit(
  view: RackView,
  rows:
    | readonly { kind: string; [key: string]: unknown }[]
    | readonly ElevationRow[],
): string | undefined {
  // An equipment row, or either half of a shared unit.
  type Cell = { equipmentId?: unknown }
  const ids = rows.flatMap((r) => {
    if (r.kind === 'equipment' && 'equipmentId' in r)
      return [String((r as Cell).equipmentId)]
    if (r.kind === 'shared') {
      const pair = r as { left?: Cell; right?: Cell }
      return [pair.left, pair.right].flatMap((c) =>
        c ? [String(c.equipmentId)] : [],
      )
    }
    return []
  })
  return view.equipmentId && ids.includes(view.equipmentId)
    ? view.equipmentId
    : undefined
}

/** The deepest place of a location: its level and that level's ID. */
export function placeKey(l: PhysicalLocation): string {
  const id =
    l.level === 'equipment'
      ? l.equipmentId
      : l.level === 'rack'
        ? l.rackId
        : l.level === 'node'
          ? l.nodeId
          : l.level === 'site'
            ? l.siteId
            : ''
  return `${l.level}:${id ?? ''}`
}

export function createPhysicalSession(): PhysicalSession {
  let history = initialHistory()
  const fitted = new Set<string>()
  const viewports = new Map<string, Viewport>()
  const racks = new Map<string, RackView>()
  let wantEdit: string | undefined
  let wantCable: string | undefined
  const listeners = new Set<() => void>()
  const setRack = (rackId: string, next: RackView) => {
    racks.set(rackId, next)
    for (const listener of listeners) listener()
  }
  const set = (next: PhysicalHistory) => {
    if (next === history) return
    history = next
    for (const listener of listeners) listener()
  }
  return {
    history: () => history,
    location: () => history.current,
    navigate(to) {
      const next = historyReducer(history, { type: 'navigate', to })
      if (next !== history) wantCable = undefined
      if (next !== history && to.level === 'rack' && to.rackId)
        racks.delete(to.rackId)
      set(next)
    },
    replace: (to) => set(historyReducer(history, { type: 'replace', to })),
    back() {
      const next = historyReducer(history, { type: 'back' })
      if (next !== history) wantCable = undefined
      set(next)
    },
    restore(to) {
      const target = history.back[history.back.length - 1]
      if (target && placeKey(target) === placeKey(to)) {
        wantCable = undefined
        set(historyReducer(history, { type: 'back' }))
        if (!sameLocation(history.current, to))
          set(historyReducer(history, { type: 'replace', to }))
      } else {
        // Forward, or a Back that skipped entries: a step of the app too, so ← Back agrees.
        if (!sameLocation(history.current, to)) wantCable = undefined
        set(historyReducer(history, { type: 'navigate', to }))
      }
    },
    needsFit: (siteId) => !fitted.has(siteId),
    markFitted: (siteId) => void fitted.add(siteId),
    requestRefit(siteId) {
      fitted.delete(siteId)
      viewports.delete(siteId)
    },
    viewport: (siteId) => viewports.get(siteId),
    setViewport: (siteId, v) =>
      void viewports.set(siteId, { x: v.x, y: v.y, zoom: v.zoom }),
    rackView: (rackId) => racks.get(rackId) ?? NO_VIEW,
    chooseUnit(rackId, equipmentId) {
      const now = racks.get(rackId)
      if (now?.equipmentId === equipmentId) return
      setRack(rackId, { equipmentId })
    },
    clearUnit(rackId) {
      if (!racks.get(rackId)?.equipmentId) return
      setRack(rackId, NO_VIEW)
    },
    selectJack(rackId, endpointId) {
      const now = racks.get(rackId)
      if (!now?.equipmentId || now.endpointId === endpointId) return
      setRack(
        rackId,
        endpointId
          ? { equipmentId: now.equipmentId, endpointId }
          : { equipmentId: now.equipmentId },
      )
    },
    requestEdit(equipmentId) {
      wantEdit = equipmentId
    },
    wantsEdit: (equipmentId) => wantEdit === equipmentId,
    takeEdit(equipmentId) {
      if (wantEdit !== equipmentId) return false
      wantEdit = undefined
      return true
    },
    requestCable(cableId) {
      wantCable = cableId
      for (const listener of listeners) listener()
    },
    takeCable(cableId) {
      if (wantCable !== cableId) return false
      wantCable = undefined
      return true
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}

/** The one session store for the running app. */
export const physicalSession = createPhysicalSession()
