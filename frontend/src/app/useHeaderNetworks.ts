import { useState, useSyncExternalStore } from 'react'
import type { Snapshot } from '../shared/types'
import { inventorySession } from '../features/inventory/inventorySession'
import { mapSession, shownNetworks } from '../features/map/mapSession'
import type { MapView } from '../features/map/MapControls'
import { chosenNetwork } from './headerState'

/** The header's network: the one chosen, the map's own on Conceptual, and how many the Inventory's pill holds. */
export function useHeaderNetworks(
  view: MapView,
  topology: Snapshot | undefined,
  installed: Snapshot | undefined,
) {
  const [networkChoice, setNetworkChoice] = useState<string>()
  const networks = topology?.networks ?? installed?.networks ?? []
  const networkId = chosenNetwork(networks, networkChoice)
  // The Inventory's Network pill may hold several networks: the header says how many.
  const inventory = useSyncExternalStore(
    inventorySession.subscribe,
    inventorySession.getSnapshot,
  )
  const pillNetworks =
    view === 'inventory'
      ? (inventory.lists[inventory.list].filters.net?.length ?? 0)
      : 0
  // On Conceptual the header shows the network the map shows (D39).
  const mapNetworks = useSyncExternalStore(
    mapSession.subscribe,
    mapSession.networks,
  )
  const mapNetworkId = shownNetworks(mapNetworks, networks)[0]
  return {
    setNetworkChoice,
    networks,
    networkId,
    inventoryList: inventory.list,
    pillNetworks,
    mapNetworkId,
  }
}
