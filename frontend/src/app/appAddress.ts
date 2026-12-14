import { placeAddress, type Address } from '../features/frame/address'
import type { Selection } from '../features/map/hierarchySelection'
import type {
  AccountPage,
  MapView,
  PageView,
} from '../features/map/MapControls'
import type { InventoryList } from '../features/inventory/columns'
import type { PhysicalLocation } from '../features/physical/location'

/**
 * Where the app is, for the address bar (D57). `view` is the view under any full
 * page; the map writes its own network, the other views the header's.
 */
export function buildAddress(input: {
  view: Exclude<MapView, PageView>
  plan: string | undefined
  mapNetworkId: string | undefined
  networkId: string | undefined
  selection: Selection | undefined
  place: PhysicalLocation
  rackOf: (equipmentId: string) => string | undefined
  list: InventoryList
  /** An account page open over the view: the address names the page as its view (with the plan), nothing of the view under it. */
  page?: AccountPage
}): Address {
  const { view } = input
  if (input.page)
    return { view: input.page, ...(input.plan ? { plan: input.plan } : {}) }
  const net = view === 'conceptual' ? input.mapNetworkId : input.networkId
  return {
    view: view === 'conceptual' ? 'map' : view,
    ...(input.plan ? { plan: input.plan } : {}),
    ...(net ? { net } : {}),
    ...(input.selection?.kind === 'equipment'
      ? { sel: input.selection.id }
      : {}),
    ...placeAddress(input.place, input.rackOf),
    ...(view === 'inventory' ? { list: input.list } : {}),
  }
}
