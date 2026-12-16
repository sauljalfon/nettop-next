import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { Context } from '../shared/types'
import type { InventoryList } from '../features/inventory/columns'
import { useAddress } from '../features/frame/useAddress'
import { addressLocation } from '../features/frame/address'
import { inventorySession } from '../features/inventory/inventorySession'
import { mapSession } from '../features/map/mapSession'
import {
  isAccountPage,
  isAddressPage,
  isPage,
  type AccountPage,
  type MapView,
  type PageView,
} from '../features/map/MapControls'
import { indexSnapshot } from '../features/map/snapshotIndex'
import { physicalSession } from '../features/physical/physicalSession'
import { resolveLocation } from '../features/physical/location'
import { addSession } from '../features/planning/addSession'
import { buildAddress } from './appAddress'
import type { PlanData } from './usePlanData'

/** The address bar (D57): where the app is, and the browser's Back and Forward. */
export function useAppAddress({
  data,
  view,
  pageBack,
  setView,
  openPage,
  openModelsPage,
  mapNetworkId,
  networkId,
  setNetworkChoice,
  inventoryList,
  openPlan,
  setMode,
}: {
  data: PlanData
  view: MapView
  pageBack: Exclude<MapView, PageView>
  setView: (view: MapView) => void
  /** Opens an account page over the view shown. */
  openPage: (page: AccountPage) => void
  /** Opens the Device models page over the view shown. */
  openModelsPage: () => void
  mapNetworkId: string | undefined
  networkId: string | undefined
  setNetworkChoice: (id: string | undefined) => void
  inventoryList: InventoryList
  openPlan: (id: string) => void
  setMode: (next: Context) => void
}) {
  const {
    context,
    planID,
    setPlanID,
    plans,
    installed,
    topology,
    draftIds,
    selectedPlan,
    stale,
  } = data
  const physicalAt = useSyncExternalStore(
    physicalSession.subscribe,
    physicalSession.location,
  )
  const treeSelection = useSyncExternalStore(
    mapSession.subscribe,
    mapSession.selection,
  )
  const addressView = isPage(view) ? pageBack : view
  const page = isAddressPage(view) ? view : undefined
  const shownPlan = context === 'planned' ? selectedPlan?.id : undefined
  const rackOf = useCallback(
    (equipmentId: string) =>
      topology.data?.equipment.find((e) => e.id === equipmentId)?.rackId,
    [topology.data],
  )
  const address = useMemo(
    () =>
      buildAddress({
        view: addressView,
        review: view === 'review',
        plan: shownPlan,
        mapNetworkId,
        networkId,
        selection: treeSelection,
        place: physicalAt,
        rackOf,
        list: inventoryList,
        page,
      }),
    [
      page,
      addressView,
      view,
      shownPlan,
      mapNetworkId,
      networkId,
      treeSelection,
      physicalAt,
      rackOf,
      inventoryList,
    ],
  )
  useAddress({
    address,
    // From the drafts only: a plan that is gone is never "current", so a link to it is answered.
    currentPlan: context === 'planned' ? selectedPlan?.id : undefined,
    drafts: draftIds,
    snapshot:
      topology.data ??
      (context === 'planned' &&
      plans.data &&
      installed.data &&
      (!selectedPlan || stale)
        ? null
        : undefined),
    applyPlan: (plan) => {
      addSession.clear()
      if (plan) openPlan(plan)
      else {
        // A plan id that is no draft (a link to a recorded plan) is forgotten.
        if (planID && draftIds && !draftIds.has(planID)) setPlanID('')
        setMode('installed')
      }
    },
    apply: (a, snap, initial) => {
      // A page named by the address opens over the view shown (the Map at
      // first); the view under it, its network and place stay as they are.
      if (isAccountPage(a.view)) {
        openPage(a.view)
        return
      }
      if (a.view === 'models') {
        openModelsPage()
        return
      }
      setView(a.view === 'map' ? 'conceptual' : a.view)
      setNetworkChoice(a.net)
      if (a.view === 'map' && a.net) mapSession.showNetwork(a.net)
      if (a.sel) mapSession.select({ kind: 'equipment', id: a.sel })
      else if (mapSession.selection()?.kind === 'equipment') mapSession.clear()
      const at = addressLocation(a)
      const place = snap ? resolveLocation(indexSnapshot(snap), at) : at
      // The first load sets the place; a Back or Forward is a step of the app's history too.
      if (initial) physicalSession.replace(place)
      else physicalSession.restore(place)
      if (a.list) inventorySession.setList(a.list)
    },
  })
}
