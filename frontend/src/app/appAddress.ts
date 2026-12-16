import { placeAddress, type Address } from '../features/frame/address'
import type { Selection } from '../features/map/hierarchySelection'
import type {
  AddressPage,
  MapView,
  PageView,
} from '../features/map/MapControls'
import type { InventoryList } from '../features/inventory/columns'
import type { PhysicalLocation } from '../features/physical/location'

/**
 * Where the app is, for the address bar (D57). `view` is the view under any full
 * page; the map writes its own network, the other views the header's. Review
 * (4c, R9) is written as `view=review` while it has a plan.
 */
export function buildAddress(input: {
  view: Exclude<MapView, PageView>
  /** Review's page is open (over `view`). */
  review?: boolean
  plan: string | undefined
  mapNetworkId: string | undefined
  networkId: string | undefined
  selection: Selection | undefined
  place: PhysicalLocation
  rackOf: (equipmentId: string) => string | undefined
  list: InventoryList
  /** A page open over the view (M7's, Device models): the address names the page as its view (with the plan), nothing of the view under it. */
  page?: AddressPage
}): Address {
  const { view } = input
  if (input.page)
    return { view: input.page, ...(input.plan ? { plan: input.plan } : {}) }
  const net = view === 'conceptual' ? input.mapNetworkId : input.networkId
  return {
    view:
      input.review && input.plan
        ? 'review'
        : view === 'conceptual'
          ? 'map'
          : view,
    ...(input.plan ? { plan: input.plan } : {}),
    ...(net ? { net } : {}),
    ...(input.selection?.kind === 'equipment'
      ? { sel: input.selection.id }
      : {}),
    ...placeAddress(input.place, input.rackOf),
    ...(view === 'inventory' && !(input.review && input.plan)
      ? { list: input.list }
      : {}),
  }
}
