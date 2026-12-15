import Icon, { BrandMark } from '../shared/ui/Icon'
import type { Context, Network, Plan } from '../shared/types'
import Name from '../shared/ui/Name'
import EnvironmentBadge from '../features/environment/EnvironmentBadge'
import AccountMenu from '../features/account/AccountMenu'
import { findKeyLabel, findSession } from '../features/find/findSession'
import { dockSession } from '../features/frame/dock'
import { inventorySession } from '../features/inventory/inventorySession'
import { mapSession } from '../features/map/mapSession'
import {
  NetworkSelect,
  ViewSwitch,
  type MapView,
} from '../features/map/MapControls'

/** The frame's 44px header: brand, the view switch, the network, Find anything's box, Installed | Plan, the account. */
export default function StudioHeader({
  view,
  onView,
  networks,
  networkId,
  mapNetworkId,
  pillNetworks,
  onNetworkChoice,
  context,
  onMode,
  selectedPlan,
  inert,
  onSettings,
  onAccountPage,
  onModels,
}: {
  view: MapView
  onView: (view: MapView) => void
  networks: readonly Network[]
  networkId: string | undefined
  mapNetworkId: string | undefined
  /** How many networks the Inventory's pill holds (0 off the Inventory). */
  pillNetworks: number
  onNetworkChoice: (id: string | undefined) => void
  context: Context
  onMode: (next: Context) => void
  selectedPlan: Plan | undefined
  /** While a node's racks are arranged (C2): dimmed and out of reach. */
  inert?: boolean
  /** The account menu's Settings, pages and Device models. */
  onSettings: () => void
  onAccountPage: (page: 'users' | 'audit') => void
  onModels: () => void
}) {
  return (
    <header className="studio-header" inert={inert || undefined}>
      <div className="brand">
        <span className="brand-mark">
          <BrandMark />
        </span>
        net<span>top</span>
      </div>
      <ViewSwitch view={view} onChange={onView} />
      <NetworkSelect
        networks={networks}
        value={view === 'conceptual' ? mapNetworkId : networkId}
        many={pillNetworks > 1 ? pillNetworks : undefined}
        onChange={(id) => {
          // A network chosen on Conceptual is also the map's; All networks only changes the choice.
          if (view === 'conceptual' && id) mapSession.showNetwork(id)
          onNetworkChoice(id)
          // Choosing the network already chosen must still replace "N networks".
          if (view === 'inventory') inventorySession.setHeaderNetwork(id)
        }}
        onManage={() => dockSession.open('networks')}
      />
      <button
        type="button"
        className="find-box"
        aria-haspopup="dialog"
        onClick={() => findSession.open()}
      >
        <Icon name="explore" />
        <span>Find equipment, a port, a cable label</span>
        <kbd>{findKeyLabel()}</kbd>
      </button>
      <div className="seg context-switch">
        <button
          className={context === 'installed' ? 'active' : ''}
          aria-pressed={context === 'installed'}
          onClick={() => onMode('installed')}
        >
          Installed
        </button>
        <button
          className={context === 'planned' ? 'plan active' : 'plan'}
          aria-pressed={context === 'planned'}
          onClick={() => onMode('planned')}
        >
          <Icon name="plan" />
          Plan: {selectedPlan ? <Name text={selectedPlan.name} /> : 'New draft'}
        </button>
      </div>
      <EnvironmentBadge />
      <AccountMenu
        onSettings={onSettings}
        onPage={onAccountPage}
        onModels={onModels}
      />
    </header>
  )
}
