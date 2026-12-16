import { useState } from 'react'
import type { Network } from '../../shared/types'
import { MANAGE_NETWORKS } from '../networks/model'
import Icon, { type IconName } from '../../shared/ui/Icon'

/** The header's views, and the full pages while they replace them. */
export type MapView =
  | 'conceptual'
  | 'physical'
  | 'inventory'
  | 'trace'
  | 'models'
  | 'review'
  | AccountPage

/** The pages of accounts and approval (M7), opened from the account and Plan menus; the address names them. */
export type AccountPage = 'requests' | 'users' | 'audit'
export const ACCOUNT_PAGES: readonly AccountPage[] = [
  'requests',
  'users',
  'audit',
]
export const isAccountPage = (view: unknown): view is AccountPage =>
  ACCOUNT_PAGES.includes(view as AccountPage)

/** The pages the address names over the view under them (reload and Back keep them): M7's pages and Device models. */
export type AddressPage = AccountPage | 'models'
export const ADDRESS_PAGES: readonly AddressPage[] = [
  ...ACCOUNT_PAGES,
  'models',
]
export const isAddressPage = (view: unknown): view is AddressPage =>
  ADDRESS_PAGES.includes(view as AddressPage)

/** The full pages that replace the views while open (D46 Trace, D51 Device models, 4c R9 Review, M7's pages): none of the three views is pressed. */
export type PageView = 'trace' | 'models' | 'review' | AccountPage
export const isPage = (view: MapView): view is PageView =>
  view === 'trace' ||
  view === 'models' ||
  view === 'review' ||
  isAccountPage(view)

const VIEW_LABEL: Record<Exclude<MapView, PageView>, string> = {
  conceptual: 'Conceptual',
  physical: 'Physical',
  inventory: 'Inventory',
}
/** Identity A (the demo's .seg.views): each view's icon before its words. */
const VIEW_ICON: Record<Exclude<MapView, PageView>, IconName> = {
  conceptual: 'conceptual',
  physical: 'rack',
  inventory: 'inventory',
}

export function ViewSwitch({
  view,
  onChange,
}: {
  view: MapView
  onChange: (view: MapView) => void
}) {
  return (
    <div className="seg view-switch" role="group" aria-label="View">
      {(['conceptual', 'physical', 'inventory'] as const).map((v) => (
        <button
          key={v}
          aria-pressed={view === v}
          className={view === v ? 'active' : ''}
          onClick={() => onChange(v)}
        >
          <Icon name={VIEW_ICON[v]} />
          {VIEW_LABEL[v]}
        </button>
      ))}
    </div>
  )
}

const MANY = '__many'

/** Presentation filter only; never changes what a trace finds. */
export function NetworkSelect({
  networks,
  value,
  onChange,
  onManage,
  many,
}: {
  networks: readonly Network[]
  value: string | undefined
  onChange: (networkId: string | undefined) => void
  /** The last entry opens the networks drawer; the choice above is left as it is. */
  onManage?: () => void
  /** The Inventory's Network pill holds this many networks: shown, disabled, until the user chooses again. */
  many?: number
}) {
  return (
    <label className="network-select">
      <span>Network</span>
      <select
        aria-label="Show network"
        value={many ? MANY : (value ?? '')}
        onChange={(e) => {
          if (e.target.value === MANAGE_NETWORKS) onManage?.()
          else onChange(e.target.value || undefined)
        }}
      >
        {many ? (
          <option value={MANY} disabled>
            {many} networks
          </option>
        ) : null}
        <option value="">All networks</option>
        {networks.map((n) => (
          <option key={n.id} value={n.id}>
            {n.name}
          </option>
        ))}
        {onManage && <option value={MANAGE_NETWORKS}>Manage networks…</option>}
      </select>
    </label>
  )
}

/** Reset with an inline confirm; it only drops card positions and refits. */
export function ResetLayout({
  onReset,
  label = 'Reset layout',
  why,
  onRefused,
}: {
  onReset: () => void
  label?: string
  /** M7 T6 (answer 5a): why this account cannot reset it; the button stays, off. */
  why?: string
  /** A click while off: say why. */
  onRefused?: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  if (!confirming)
    return (
      <button
        className="map-tool btn"
        aria-label={label}
        aria-disabled={why ? true : undefined}
        title={why}
        onClick={() => (why ? onRefused?.() : setConfirming(true))}
      >
        {label}
      </button>
    )
  return (
    <span className="map-tool confirm" role="group" aria-label="Confirm reset">
      <span>{label}?</span>
      <button
        className="btn primary"
        aria-label="Reset"
        onClick={() => {
          setConfirming(false)
          onReset()
        }}
      >
        Reset
      </button>
      <button
        className="btn quiet"
        aria-label="Cancel reset"
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </span>
  )
}
