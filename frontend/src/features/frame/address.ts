import type { InventoryList } from '../inventory/columns'
import { ADDRESS_PAGES, type AddressPage } from '../map/MapControls'
import type { Snapshot } from '../../shared/types'
import type { TextPiece } from '../../shared/textPieces'
import type { PhysicalLocation, PhysicalLevel } from '../physical/location'

/**
 * Where the app is, as the address bar says it (D57). Query parameters only.
 * Only the deepest place is written; `resolveLocation` fills the rest.
 */
export interface Address {
  /** A view, a page (M7's Requested drafts, Users, Audit; Device models), or `review` (4c, R9: Review's page; it needs a plan), which the address names as views. */
  view: 'map' | 'physical' | 'inventory' | AddressPage | 'review'
  plan?: string
  net?: string
  /** The tree's selected equipment. */
  sel?: string
  place?: { level: Exclude<PhysicalLevel, 'sites'>; id: string }
  /**
   * The rack of the page's equipment, written beside `eq` so a link to equipment that
   * is gone can still open its rack. Never a step by itself.
   */
  rack?: string
  side?: 'front' | 'rear'
  jack?: string
  list?: InventoryList
}

const VIEWS = [
  'map',
  'physical',
  'inventory',
  ...ADDRESS_PAGES,
  'review',
] as const
const LISTS: readonly InventoryList[] = [
  'equipment',
  'ports',
  'cables',
  'racks',
  'problems',
  'work',
]
const PLACE_KEYS = [
  ['eq', 'equipment'],
  ['rack', 'rack'],
  ['node', 'node'],
  ['site', 'site'],
] as const

export function toSearch(a: Address): string {
  const p = new URLSearchParams()
  if (a.view !== 'map') p.set('view', a.view)
  if (a.plan) p.set('plan', a.plan)
  if (a.net) p.set('net', a.net)
  if (a.sel) p.set('sel', a.sel)
  if (a.place) {
    const key = PLACE_KEYS.find(([, level]) => level === a.place!.level)![0]
    p.set(key, a.place.id)
    if (a.place.level === 'equipment' && a.rack) p.set('rack', a.rack)
  }
  if (a.side) p.set('side', a.side)
  if (a.jack) p.set('jack', a.jack)
  if (a.list) p.set('list', a.list)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export function fromSearch(search: string): Address {
  const p = new URLSearchParams(search)
  const plan = p.get('plan')
  const found = VIEWS.find((v) => v === p.get('view')) ?? 'map'
  // Review with no draft opens where the plan would (the map).
  const view = found === 'review' && !plan ? 'map' : found
  const a: Address = { view }
  if (plan) a.plan = plan
  const net = p.get('net')
  if (net) a.net = net
  const sel = p.get('sel')
  if (sel) a.sel = sel
  for (const [key, level] of PLACE_KEYS) {
    const id = p.get(key)
    if (id) {
      a.place = { level, id }
      break
    }
  }
  const rack = p.get('rack')
  if (rack && a.place?.level === 'equipment') a.rack = rack
  const side = p.get('side')
  if (side === 'front' || side === 'rear') a.side = side
  const jack = p.get('jack')
  if (jack) a.jack = jack
  const list = LISTS.find((l) => l === p.get('list'))
  if (list) a.list = list
  return a
}

/** A change of plan, view or place is a step of the browser's history; the rest only updates the address. */
export function isStep(from: Address, to: Address): boolean {
  return (
    from.plan !== to.plan ||
    from.view !== to.view ||
    from.place?.level !== to.place?.level ||
    from.place?.id !== to.place?.id
  )
}

/**
 * A step that returns to the entry before it: leaving Review for where Changes
 * was (4c, R9), or a change of place alone. The app then goes Back in the
 * browser's history rather than adding an entry.
 */
export function isBackStep(from: Address, to: Address): boolean {
  return (
    from.plan === to.plan &&
    (from.view === to.view || (from.view === 'review' && to.view !== 'review'))
  )
}

/** The address without its plan (gone, or Installed): Review needs one, so it becomes the map. */
export function withoutPlan(a: Address): Address {
  const out: Address = { ...a, view: a.view === 'review' ? 'map' : a.view }
  delete out.plan
  return out
}

const placeIds = (s: Snapshot, level: Address['place'] & object) =>
  level.level === 'equipment'
    ? s.equipment
    : level.level === 'rack'
      ? s.racks
      : level.level === 'node'
        ? s.nodes
        : s.sites

/** The deepest place of a location, as the address writes it, and its side and jack. */
export function placeAddress(
  location: PhysicalLocation,
  rackOf?: (equipmentId: string) => string | undefined,
): Pick<Address, 'place' | 'side' | 'jack' | 'rack'> {
  const at =
    location.level === 'equipment' && location.equipmentId
      ? { level: 'equipment' as const, id: location.equipmentId }
      : location.level === 'rack' && location.rackId
        ? { level: 'rack' as const, id: location.rackId }
        : location.level === 'node' && location.nodeId
          ? { level: 'node' as const, id: location.nodeId }
          : location.level === 'site' && location.siteId
            ? { level: 'site' as const, id: location.siteId }
            : undefined
  if (!at) return {}
  if (at.level !== 'equipment') return { place: at }
  const rack = location.rackId ?? rackOf?.(at.id)
  return {
    place: at,
    ...(rack ? { rack } : {}),
    ...(location.side ? { side: location.side } : {}),
    ...(location.endpointId ? { jack: location.endpointId } : {}),
  }
}

/** The location an address names (ancestors are filled by `resolveLocation`). */
export function addressLocation(a: Address): PhysicalLocation {
  if (!a.place) return { level: 'sites' }
  const { level, id } = a.place
  const at: PhysicalLocation =
    level === 'equipment'
      ? { level, equipmentId: id }
      : level === 'rack'
        ? { level, rackId: id }
        : level === 'node'
          ? { level, nodeId: id }
          : { level, siteId: id }
  if (level === 'equipment') {
    if (a.jack) at.endpointId = a.jack
    if (a.side) at.side = a.side
  }
  return at
}

/**
 * An address from a link, kept to what the shown snapshot has: a place that is
 * not there opens Sites (the nearest place that exists, since only the deepest
 * place is written), a selection that is not there is dropped, and each says so.
 */
export function resolveAddress(
  a: Address,
  snapshot: Snapshot,
): { address: Address; missing: TextPiece[][] } {
  const where = snapshot.context === 'planned' ? 'this plan' : 'Installed'
  const missing: TextPiece[][] = []
  const gone = (id: string) =>
    missing.push([{ name: id }, { text: ` is not in ${where}.` }])
  const address: Address = { ...a }
  if (
    a.place &&
    !placeIds(snapshot, a.place).some((x) => x.id === a.place!.id)
  ) {
    gone(a.place.id)
    delete address.place
    delete address.side
    delete address.jack
    // Only the equipment's rack is knowable from a link: open it when it is still there.
    if (
      a.place.level === 'equipment' &&
      a.rack &&
      snapshot.racks.some((r) => r.id === a.rack)
    )
      address.place = { level: 'rack', id: a.rack }
  }
  delete address.rack
  if (address.jack) {
    const owner = address.place?.id
    if (
      !snapshot.endpoints.some(
        (e) => e.id === address.jack && e.equipmentId === owner,
      )
    )
      delete address.jack
  }
  if (address.place?.level !== 'equipment') {
    delete address.side
    delete address.jack
  }
  if (a.sel && !snapshot.equipment.some((e) => e.id === a.sel)) {
    gone(a.sel)
    delete address.sel
  }
  if (a.net && !snapshot.networks.some((n) => n.id === a.net))
    delete address.net
  return { address, missing }
}

/**
 * What to do about the plan a link asks for. `wanted` is the link's plan (none: Installed),
 * `current` the plan the app shows, `drafts` the open drafts (undefined while they load) and
 * `asked` whether the app was already told to go. A plan that is not an open draft (recorded
 * or deleted) is `gone`: the app opens Installed and says so, so Back never loops.
 */
export function planGate(
  wanted: string | undefined,
  current: string | undefined,
  drafts: ReadonlySet<string> | undefined,
  asked: boolean,
): 'ok' | 'wait' | 'ask' | 'gone' {
  if (wanted === current) return 'ok'
  if (wanted) {
    if (!drafts) return 'wait'
    if (!drafts.has(wanted)) return 'gone'
  }
  return asked ? 'wait' : 'ask'
}
