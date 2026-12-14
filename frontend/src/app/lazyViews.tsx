import type { ComponentProps } from 'react'
import { fromSearch } from '../features/frame/address'
import { whenIdle } from '../shared/lazy'
import type PhysicalExplorer from '../features/physical/PhysicalExplorer'
import type InventoryPage from '../features/inventory/InventoryPage'
import type TracePage from '../features/trace/TracePage'
import type ModelsPage from '../features/models/ModelsPage'
import { LazyView, retryableLazy, retryOnce } from './lazyView'

const loads = {
  physical: retryOnce(() => import('../features/physical/PhysicalExplorer')),
  inventory: retryOnce(() => import('../features/inventory/InventoryPage')),
  trace: retryOnce(() => import('../features/trace/TracePage')),
  models: retryOnce(() => import('../features/models/ModelsPage')),
}
const physical = retryableLazy(loads.physical)
const inventory = retryableLazy(loads.inventory)
const trace = retryableLazy(loads.trace)
const models = retryableLazy(loads.models)

/**
 * The view the address names is asked for at once; all four when the browser is next
 * idle, so a first open does not wait and a tab left open across a redeploy has them.
 */
function prefetch() {
  const named = fromSearch(location.search).view
  if (named === 'physical' || named === 'inventory')
    void loads[named]().catch(noop)
  whenIdle(() => {
    for (const load of Object.values(loads)) void load().catch(noop)
  })
}
const noop = () => {}
if (typeof window !== 'undefined') prefetch()

export function PhysicalView(props: ComponentProps<typeof PhysicalExplorer>) {
  return <LazyView view={physical} shell="view-shell" props={props} />
}

export function InventoryView(props: ComponentProps<typeof InventoryPage>) {
  return <LazyView view={inventory} shell="view-shell" props={props} />
}

export function TraceView(props: ComponentProps<typeof TracePage>) {
  return <LazyView view={trace} shell="trace-page" props={props} />
}

export function ModelsView(props: ComponentProps<typeof ModelsPage>) {
  return <LazyView view={models} shell="models-page" props={props} />
}
