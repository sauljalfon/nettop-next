import type { MapView } from '../features/map/MapControls'
import type { TitleView } from '../features/frame/pageTitle'

/**
 * A chosen network that no longer exists falls back to the first network (D54);
 * no choice at all is All networks.
 */
export function chosenNetwork(
  networks: readonly { id: string }[],
  choice: string | undefined,
): string | undefined {
  return networks.some((n) => n.id === choice)
    ? choice
    : choice
      ? networks[0]?.id
      : undefined
}

/** The view's word in the browser tab's title. */
export function tabTitleView(view: MapView): TitleView {
  return view === 'review'
    ? 'Review'
    : view === 'requests'
      ? 'Requested drafts'
      : view === 'users'
        ? 'Users'
        : view === 'audit'
          ? 'Audit'
          : view === 'trace'
            ? 'Trace'
            : view === 'models'
              ? 'Device models'
              : view === 'physical'
                ? 'Physical'
                : view === 'inventory'
                  ? 'Inventory'
                  : 'Map'
}
